import apiClient, { extractDjangoErrorMessage } from './client';
import {
  MediaUploadFolder,
  PresignedUploadRequest,
  PresignedUploadResponse,
} from './types';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export const ALLOWED_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export interface ValidateMediaOptions {
  allowImages?: boolean;
  allowVideos?: boolean;
  maxSizeMB?: number;
}

export interface ValidatedMediaInfo {
  mediaType: 'image' | 'video';
  contentType: string;
}

/**
 * Resolve normalized MIME type from File.type or filename extension fallback.
 */
export const resolveMediaContentType = (file: File): string => {
  const rawType = (file.type || '').toLowerCase().split(';')[0].trim();
  if (rawType) return rawType;

  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  if (lowerName.endsWith('.gif')) return 'image/gif';
  if (lowerName.endsWith('.mp4')) return 'video/mp4';
  if (lowerName.endsWith('.webm')) return 'video/webm';
  if (lowerName.endsWith('.mov')) return 'video/quicktime';
  return '';
};

/**
 * Validate MIME type and file size before requesting a pre-signed upload URL.
 */
export const validateMediaFile = (
  file: File,
  options: ValidateMediaOptions = {}
): ValidatedMediaInfo => {
  const { allowImages = true, allowVideos = true, maxSizeMB } = options;
  const contentType = resolveMediaContentType(file);

  const isImage = ALLOWED_IMAGE_MIME_TYPES.has(contentType);
  const isVideo = ALLOWED_VIDEO_MIME_TYPES.has(contentType);

  if (!isImage && !isVideo) {
    throw new Error(
      'Unsupported file format. Please upload JPEG, PNG, WEBP, GIF, MP4, WEBM, or MOV.'
    );
  }
  if (isImage && !allowImages) {
    throw new Error('Image files are not allowed for this upload.');
  }
  if (isVideo && !allowVideos) {
    throw new Error('Video files are not allowed for this upload.');
  }
  if (file.size <= 0) {
    throw new Error('Selected file is empty.');
  }

  const defaultMaxBytes = isVideo ? MAX_VIDEO_SIZE_BYTES : MAX_IMAGE_SIZE_BYTES;
  const maxBytes =
    typeof maxSizeMB === 'number' && maxSizeMB > 0
      ? maxSizeMB * 1024 * 1024
      : defaultMaxBytes;

  if (file.size > maxBytes) {
    const limitMB = Math.round(maxBytes / (1024 * 1024));
    throw new Error(`File is too large. Maximum allowed size is ${limitMB} MB.`);
  }

  return {
    mediaType: isVideo ? 'video' : 'image',
    contentType,
  };
};

/**
 * Step 1: Request a pre-signed upload URL from Django / Express backend.
 */
export const requestPresignedUpload = async (
  payload: PresignedUploadRequest
): Promise<PresignedUploadResponse> => {
  try {
    const response = await apiClient.post<PresignedUploadResponse>('media/presign/', payload);
    return response.data;
  } catch (err) {
    throw new Error(extractDjangoErrorMessage(err));
  }
};

/**
 * Step 2: Upload raw binary file directly to the pre-signed URL (R2 / S3 / local signed endpoint).
 * Uses XMLHttpRequest so progress events stream smoothly and no Authorization header leaks to R2/S3.
 */
export const uploadFileToPresignedUrl = (
  uploadUrl: string,
  file: File,
  headers: Record<string, string> = {},
  onProgress?: (percent: number) => void
): Promise<void> => {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);

    Object.entries(headers).forEach(([key, value]) => {
      if (key.toLowerCase() !== 'authorization') {
        xhr.setRequestHeader(key, value);
      }
    });

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0 && onProgress) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        if (onProgress) onProgress(100);
        resolve();
      } else {
        let message = `Upload failed with status ${xhr.status}`;
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (parsed?.detail) message = parsed.detail;
        } catch {
          // XML error body from S3/R2 or empty PUT response
        }
        reject(new Error(message));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading file to cloud storage.'));
    };

    xhr.onabort = () => {
      reject(new Error('File upload was cancelled.'));
    };

    xhr.send(file);
  });
};

export interface UploadMediaOptions extends ValidateMediaOptions {
  folder?: MediaUploadFolder;
  onProgress?: (percent: number) => void;
}

export interface UploadedMediaResult {
  fileUrl: string;
  key: string;
  mediaType: 'image' | 'video';
  mode: 'r2_s3' | 'local_signed';
}

/**
 * Full direct-upload workflow:
 * 1) Validate file type & size client-side
 * 2) Request pre-signed PUT URL from POST /api/media/presign/
 * 3) PUT file directly to R2 / S3 (or signed local fallback)
 * 4) Return final public fileUrl to persist on User / Post / Reel
 */
export const uploadMediaFile = async (
  file: File,
  options: UploadMediaOptions = {}
): Promise<UploadedMediaResult> => {
  const { folder = 'uploads', onProgress, ...validateOpts } = options;
  const { mediaType, contentType } = validateMediaFile(file, validateOpts);

  if (onProgress) onProgress(5);

  const presigned = await requestPresignedUpload({
    filename: file.name,
    content_type: contentType,
    file_size: file.size,
    folder,
  });

  await uploadFileToPresignedUrl(
    presigned.upload_url,
    file,
    presigned.headers || { 'Content-Type': contentType },
    (pct) => {
      if (onProgress) {
        // Map PUT upload 0-100% into 10-100% range cleanly
        onProgress(Math.max(10, pct));
      }
    }
  );

  return {
    fileUrl: presigned.file_url,
    key: presigned.key,
    mediaType: presigned.media_type || mediaType,
    mode: presigned.mode || 'local_signed',
  };
};
