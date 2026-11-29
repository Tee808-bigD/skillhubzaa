import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  X,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Image as ImageIcon,
  Film,
  Camera,
} from 'lucide-react';
import { MediaUploadFolder } from '../api/types';
import { uploadMediaFile } from '../api/media';

export interface FileUploadMeta {
  mediaType: 'image' | 'video';
  key: string;
  fileName: string;
}

export interface FileUploadProps {
  folder?: MediaUploadFolder;
  accept?: string;
  allowImages?: boolean;
  allowVideos?: boolean;
  maxSizeMB?: number;
  label?: string;
  helperText?: string;
  initialUrl?: string | null;
  fallbackInitial?: string;
  variant?: 'dark' | 'light' | 'avatar';
  onUploadComplete: (url: string, meta: FileUploadMeta) => void;
  onClear?: () => void;
  onUploadStateChange?: (isUploading: boolean) => void;
}

const isVideoUrl = (url: string): boolean =>
  /\.(mp4|webm|mov|mkv|avi)($|\?)/i.test(url);

export const FileUpload: React.FC<FileUploadProps> = ({
  folder = 'uploads',
  accept = 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime',
  allowImages = true,
  allowVideos = true,
  maxSizeMB,
  label = 'Upload Photo or Video',
  helperText,
  initialUrl = null,
  fallbackInitial = 'U',
  variant = 'dark',
  onUploadComplete,
  onClear,
  onUploadStateChange,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastFileRef = useRef<File | null>(null);
  const objectPreviewRef = useRef<string | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string>(initialUrl || '');
  const [previewUrl, setPreviewUrl] = useState<string>(initialUrl || '');
  const [mediaType, setMediaType] = useState<'image' | 'video'>(
    initialUrl && isVideoUrl(initialUrl) ? 'video' : 'image'
  );
  const [fileName, setFileName] = useState<string>('');

  useEffect(() => {
    const normalized = initialUrl || '';
    setUploadedUrl(normalized);
    if (!objectPreviewRef.current) {
      setPreviewUrl(normalized);
      setMediaType(normalized && isVideoUrl(normalized) ? 'video' : 'image');
    }
  }, [initialUrl]);

  useEffect(() => {
    return () => {
      if (objectPreviewRef.current) {
        URL.revokeObjectURL(objectPreviewRef.current);
        objectPreviewRef.current = null;
      }
    };
  }, []);

  const notifyUploading = (state: boolean) => {
    setIsUploading(state);
    if (onUploadStateChange) onUploadStateChange(state);
  };

  const revokeLocalPreview = () => {
    if (objectPreviewRef.current) {
      URL.revokeObjectURL(objectPreviewRef.current);
      objectPreviewRef.current = null;
    }
  };

  const processFile = async (file: File) => {
    lastFileRef.current = file;
    setError(null);
    setProgress(0);
    setFileName(file.name);

    const detectedVideo =
      file.type.startsWith('video/') || isVideoUrl(file.name);
    setMediaType(detectedVideo ? 'video' : 'image');

    revokeLocalPreview();
    const localPreview = URL.createObjectURL(file);
    objectPreviewRef.current = localPreview;
    setPreviewUrl(localPreview);

    notifyUploading(true);
    try {
      const result = await uploadMediaFile(file, {
        folder,
        allowImages,
        allowVideos,
        maxSizeMB,
        onProgress: (pct) => setProgress(pct),
      });

      setUploadedUrl(result.fileUrl);
      setMediaType(result.mediaType);
      onUploadComplete(result.fileUrl, {
        mediaType: result.mediaType,
        key: result.key,
        fileName: file.name,
      });
    } catch (err: any) {
      setError(err?.message || 'Upload failed. Please try again.');
      setProgress(0);
    } finally {
      notifyUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isUploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleClear = () => {
    revokeLocalPreview();
    lastFileRef.current = null;
    setUploadedUrl('');
    setPreviewUrl('');
    setFileName('');
    setProgress(0);
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
    if (onClear) onClear();
  };

  const handleRetry = () => {
    if (lastFileRef.current && !isUploading) {
      void processFile(lastFileRef.current);
    }
  };

  const defaultHelper =
    helperText ||
    (allowVideos
      ? 'JPEG, PNG, WEBP, GIF (up to 10 MB) or MP4, WEBM, MOV (up to 50 MB)'
      : `JPEG, PNG, WEBP, or GIF (up to ${maxSizeMB || 10} MB)`);

  if (variant === 'avatar') {
    const displayImg = previewUrl || uploadedUrl;
    return (
      <div className="space-y-2">
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          onChange={handleFileChange}
          className="hidden"
        />
        <div className="flex items-center gap-4 p-3 rounded-2xl bg-slate-50 border border-slate-200">
          <div className="relative w-16 h-16 rounded-2xl overflow-hidden shrink-0 bg-emerald-600 text-white flex items-center justify-center font-black text-xl shadow-xs">
            {displayImg ? (
              <img
                src={displayImg}
                alt="Profile avatar preview"
                className="w-full h-full object-cover"
              />
            ) : (
              <span>{fallbackInitial.charAt(0).toUpperCase()}</span>
            )}
            {isUploading && (
              <div className="absolute inset-0 bg-slate-950/70 flex flex-col items-center justify-center">
                <RefreshCw className="w-4 h-4 text-emerald-400 animate-spin" />
                <span className="text-[10px] font-bold text-white mt-0.5">
                  {progress}%
                </span>
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={isUploading}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-3.5 h-3.5 text-emerald-400" />
                <span>{displayImg ? 'Change Photo' : 'Upload Photo'}</span>
              </button>

              {displayImg && !isUploading && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-rose-300 hover:text-rose-600 text-slate-600 text-xs font-bold transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>

            {isUploading ? (
              <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            ) : uploadedUrl && !error ? (
              <p className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1 truncate">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {fileName ? `Uploaded: ${fileName}` : 'Profile photo ready'}
                </span>
              </p>
            ) : (
              <p className="text-[11px] text-slate-500">{defaultHelper}</p>
            )}
          </div>
        </div>

        {error && (
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
            <span className="flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </span>
            {lastFileRef.current && (
              <button
                type="button"
                onClick={handleRetry}
                className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold shrink-0 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  const isDark = variant === 'dark';
  const activeMediaPreview = previewUrl || uploadedUrl;

  return (
    <div className="space-y-2.5">
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={handleFileChange}
        className="hidden"
      />

      {!activeMediaPreview && !isUploading && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`flex flex-col items-center justify-center p-4 rounded-2xl border-2 border-dashed cursor-pointer transition-all text-center ${
            isDragging
              ? 'border-emerald-500 bg-emerald-500/10'
              : isDark
              ? 'border-neutral-700 hover:border-emerald-500 bg-[#141414] hover:bg-[#181818]'
              : 'border-slate-300 hover:border-emerald-500 bg-slate-50 hover:bg-slate-100'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center mb-2 ${
              isDark
                ? 'bg-neutral-800 text-emerald-400'
                : 'bg-white border border-slate-200 text-emerald-600'
            }`}
          >
            <Upload className="w-5 h-5" />
          </div>
          <span
            className={`text-xs font-extrabold ${
              isDark ? 'text-neutral-200' : 'text-slate-800'
            }`}
          >
            {label}
          </span>
          <span
            className={`text-[11px] mt-0.5 ${
              isDark ? 'text-neutral-400' : 'text-slate-500'
            }`}
          >
            {defaultHelper}
          </span>
        </div>
      )}

      {(isUploading || activeMediaPreview) && (
        <div
          className={`rounded-2xl border p-3 space-y-2.5 ${
            isDark
              ? 'bg-[#141414] border-neutral-800'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {isUploading ? (
                <RefreshCw className="w-4 h-4 text-emerald-400 animate-spin shrink-0" />
              ) : mediaType === 'video' ? (
                <Film className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <ImageIcon className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <span
                className={`text-xs font-bold truncate ${
                  isDark ? 'text-neutral-200' : 'text-slate-800'
                }`}
              >
                {isUploading
                  ? `Uploading ${fileName || 'file'} (${progress}%)...`
                  : error
                  ? `Failed: ${fileName || 'file'}`
                  : uploadedUrl
                  ? fileName || 'Media uploaded to cloud storage'
                  : fileName}
              </span>
            </div>

            {!isUploading && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Remove uploaded media"
                className={`p-1 rounded-lg transition cursor-pointer ${
                  isDark
                    ? 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                    : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {isUploading && (
            <div
              className={`w-full h-2 rounded-full overflow-hidden ${
                isDark ? 'bg-neutral-800' : 'bg-slate-200'
              }`}
            >
              <div
                className="h-full bg-emerald-500 transition-all duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}

          {activeMediaPreview && (
            <div className="relative rounded-xl overflow-hidden max-h-48 bg-black flex items-center justify-center">
              {mediaType === 'video' ? (
                <video
                  src={activeMediaPreview}
                  controls
                  className="max-h-48 w-full object-contain"
                />
              ) : (
                <img
                  src={activeMediaPreview}
                  alt="Uploaded media preview"
                  className="max-h-48 w-full object-cover"
                />
              )}
            </div>
          )}

          {!isUploading && uploadedUrl && !error && (
            <div className="flex items-center justify-between text-[11px] font-bold text-emerald-400">
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Ready to publish</span>
              </span>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="text-neutral-300 hover:text-white underline cursor-pointer"
              >
                Replace file
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <div
          className={`flex items-center justify-between gap-2 p-3 rounded-xl border text-xs font-semibold ${
            isDark
              ? 'bg-rose-500/10 border-rose-500/40 text-rose-300'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </span>
          {lastFileRef.current && (
            <button
              type="button"
              onClick={handleRetry}
              className="px-2.5 py-1 rounded-lg bg-rose-500 text-white font-bold shrink-0 cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default FileUpload;
