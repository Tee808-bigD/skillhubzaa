import apiClient, { 
  setTokens, 
  clearTokens, 
  getRefreshToken, 
  extractDjangoErrorMessage
} from './client';
import { TokenResponse, UserSummary, RegisterPayload, UpdateProfilePayload } from './types';
import { User, SouthAfricanProvince } from '../types';

export { extractDjangoErrorMessage };

const persistUserSummary = (user: UserSummary): void => {
  if (typeof window === 'undefined') return;
  const rememberMe = localStorage.getItem('skillhub_remember_me') === 'true';
  const storage = rememberMe ? localStorage : sessionStorage;
  storage.setItem('skillhub_user', JSON.stringify(user));
};

export const formatHourlyRateDisplay = (rate: number | string | null | undefined): string => {
  if (rate === null || rate === undefined || rate === '') return '';
  if (typeof rate === 'number') {
    return Number.isFinite(rate) && rate > 0 ? `$${rate}/hr` : '';
  }
  const trimmed = String(rate).trim();
  if (!trimmed) return '';
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    return num > 0 ? `$${num}/hr` : '';
  }
  return trimmed;
};

export const mapUserSummaryToUser = (userSummary: UserSummary, previousUser?: Partial<User>): User => {
  const displayName = (userSummary.full_name || userSummary.name || userSummary.username || '').trim();
  const numericRating = typeof userSummary.rating === 'number'
    ? userSummary.rating
    : Number(userSummary.rating || 0);

  return {
    id: String(userSummary.id || ''),
    username: userSummary.username || '',
    name: displayName || 'SkillHub Member',
    handle: userSummary.username ? `@${userSummary.username}` : '',
    email: userSummary.email || '',
    avatar: userSummary.avatar || userSummary.avatar_url || '',
    bio: userSummary.bio || '',
    location: userSummary.location || '',
    country: userSummary.country || '',
    province: (userSummary.province as SouthAfricanProvince) || 'Gauteng',
    verified: Boolean(userSummary.is_verified ?? userSummary.verified ?? false),
    setaVerified: Boolean(userSummary.seta_verified ?? false),
    rating: Number.isFinite(numericRating) ? numericRating : 0,
    reviewsCount: typeof userSummary.reviews_count === 'number' ? userSummary.reviews_count : 0,
    isTopRated: Boolean(userSummary.reviews_count && numericRating >= 4.8),
    primarySkill: userSummary.title || '',
    title: userSummary.title || '',
    hourlyRate: formatHourlyRateDisplay(userSummary.hourly_rate),
    role: userSummary.role || 'youth',
    skills: Array.isArray(userSummary.skills) ? userSummary.skills : [],
    educationLevel: previousUser?.educationLevel || '',
    matricYear: previousUser?.matricYear,
    badge: userSummary.badge || '',
    enrolledCourseIds: previousUser?.enrolledCourseIds || [],
    savedExternalCourseIds: previousUser?.savedExternalCourseIds || [],
    savedLearnershipIds: previousUser?.savedLearnershipIds || [],
    savedServiceIds: previousUser?.savedServiceIds || [],
    savedResourceIds: previousUser?.savedResourceIds || [],
    certificatesCount: previousUser?.certificatesCount || 0,
    jobsCompleted: typeof userSummary.jobs_completed === 'number' ? userSummary.jobs_completed : 0,
    yearsOfExperience: userSummary.years_of_experience || '',
    responseTime: userSummary.response_time || '',
    availability: userSummary.availability || 'Available Now',
  };
};

/**
 * Login via Django SimpleJWT (/api/token/)
 * Accepts username & password, stores access and refresh tokens, and returns user info.
 */
export const login = async (
  username: string,
  password: string,
  rememberMe = true
): Promise<{ access: string; refresh: string; user?: UserSummary }> => {
  const response = await apiClient.post<TokenResponse>('token/', {
    username: username.trim(),
    password: password.trim(),
  });

  const { access, refresh, user } = response.data;
  setTokens(access, refresh, rememberMe);

  if (user) {
    const storage = rememberMe ? localStorage : sessionStorage;
    storage.setItem('skillhub_user', JSON.stringify(user));
  }

  return { access, refresh, user };
};

/**
 * User Registration (/api/auth/register/)
 */
export const register = async (
  payload: RegisterPayload,
  rememberMe = true
): Promise<{ access: string; refresh: string; user?: UserSummary }> => {
  const response = await apiClient.post<{
    user: UserSummary;
    access: string;
    refresh: string;
    detail?: string;
  }>('auth/register/', payload);

  const { access, refresh, user } = response.data;
  setTokens(access, refresh, rememberMe);

  if (user) {
    const storage = rememberMe ? localStorage : sessionStorage;
    storage.setItem('skillhub_user', JSON.stringify(user));
  }

  return { access, refresh, user };
};

/**
 * Silent Refresh of JWT Token
 */
export const refreshToken = async (): Promise<string | null> => {
  const currentRefresh = getRefreshToken();
  try {
    const res = await apiClient.post<{ access: string; refresh?: string }>('token/refresh/', {
      refresh: currentRefresh || undefined,
    });
    if (res.data?.access) {
      const rememberMe = typeof localStorage !== 'undefined' && localStorage.getItem('skillhub_remember_me') === 'true';
      setTokens(res.data.access, res.data.refresh, rememberMe);
      return res.data.access;
    }
  } catch (err) {
    console.warn('Silent refresh failed:', err);
  }
  return null;
};

/**
 * Fetch authenticated user profile (/api/users/me/)
 */
export const getCurrentUser = async (): Promise<UserSummary> => {
  const response = await apiClient.get<UserSummary>('users/me/');
  if (response.data) {
    persistUserSummary(response.data);
  }
  return response.data;
};

/**
 * Update current authenticated user profile via PATCH /api/users/me/
 */
export const updateCurrentUserProfile = async (
  payload: UpdateProfilePayload
): Promise<UserSummary> => {
  const response = await apiClient.patch<UserSummary>('users/me/', payload);
  if (response.data) {
    persistUserSummary(response.data);
  }
  return response.data;
};

/**
 * Upload and update current user avatar via pre-signed cloud storage URL
 * followed by PATCH /api/users/me/ persistence.
 */
export const uploadAvatar = async (file: File): Promise<UserSummary> => {
  const { uploadMediaFile } = await import('./media');
  const uploaded = await uploadMediaFile(file, {
    folder: 'avatars',
    allowImages: true,
    allowVideos: false,
    maxSizeMB: 10,
  });
  return updateCurrentUserProfile({
    avatar_url: uploaded.fileUrl,
    avatar: uploaded.fileUrl,
  });
};

/**
 * Logout: Blacklists the refresh token on the Django server, clears cookies,
 * and purges tokens from in-memory and local storage.
 */
export const logout = async (): Promise<void> => {
  const currentRefresh = getRefreshToken();
  try {
    // Notify Django backend to blacklist the token and erase HttpOnly cookie
    await apiClient.post('token/logout/', { refresh: currentRefresh || '' });
  } catch (err) {
    console.warn('Backend token blacklist request skipped or timed out:', err);
  } finally {
    clearTokens();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('auth:logout'));
    }
  }
};
