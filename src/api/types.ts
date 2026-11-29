/**
 * TypeScript interfaces matching Django REST Framework Serializers & JWT Authentication.
 */

export interface UserSummary {
  id: string;
  username: string;
  email: string;
  first_name?: string;
  last_name?: string;
  full_name: string;
  name?: string;
  title?: string;
  bio?: string;
  avatar: string | null;
  avatar_url?: string | null;
  location: string;
  province: string;
  country?: string;
  skills: string[];
  is_creator: boolean;
  role: 'youth' | 'mentor' | 'employer' | 'trainer';
  seta_verified?: boolean;
  verified?: boolean;
  is_verified?: boolean;
  badge?: string;
  badges?: string[];
  rating?: number;
  hourly_rate?: number | null;
  availability?: string;
  years_of_experience?: string;
  response_time?: string;
  jobs_completed?: number;
  reviews_count?: number;
  date_joined?: string;
  last_seen?: string;
}

export interface UpdateProfilePayload {
  full_name?: string;
  first_name?: string;
  last_name?: string;
  title?: string;
  hourly_rate?: number | null;
  bio?: string;
  skills?: string[];
  location?: string;
  province?: string;
  country?: string;
  availability?: string;
  years_of_experience?: string;
  response_time?: string;
  avatar?: string | null;
  avatar_url?: string | null;
}

export type MediaUploadFolder = 'avatars' | 'posts' | 'reels' | 'chat' | 'uploads';

export interface PresignedUploadRequest {
  filename: string;
  content_type: string;
  file_size: number;
  folder?: MediaUploadFolder;
}

export interface PresignedUploadResponse {
  upload_url: string;
  file_url: string;
  key: string;
  method: 'PUT' | 'POST';
  headers?: Record<string, string>;
  media_type: 'image' | 'video';
  mode?: 'r2_s3' | 'local_signed';
  expires_in?: number;
}

export interface CommentData {
  id: string;
  post: string;
  author: UserSummary | { username: string; full_name?: string; avatar?: string };
  content: string;
  created_at: string;
  updated_at?: string;
}

export interface PostData {
  id: string;
  author: UserSummary;
  content: string;
  media_type: 'text' | 'image' | 'video';
  media_file?: string | null;
  video_file?: string | null;
  media_url?: string | null;
  video_url?: string | null;
  category: string;
  hashtags: string[];
  created_at: string;
  updated_at?: string;
  likes_count: number;
  comments_count: number;
  is_liked: boolean;
  comments?: CommentData[];
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface CreatePostPayload {
  content: string;
  media_type?: 'text' | 'image' | 'video';
  media_file?: File | Blob | null;
  video_file?: File | Blob | null;
  media_url?: string;
  video_url?: string;
  category?: string;
  hashtags?: string[];
}

export interface TokenResponse {
  access: string;
  refresh: string;
  user?: UserSummary;
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
  confirm_password?: string;
  password2?: string;
  full_name?: string;
  first_name?: string;
  last_name?: string;
  date_of_birth?: string | null;
  role?: 'youth' | 'mentor' | 'employer' | 'trainer';
  terms_accepted?: boolean;
  marketing_consent?: boolean;
}

export interface RefreshTokenResponse {
  access: string;
}

export interface MarketplaceOffer {
  id?: string;
  serviceTitle: string;
  price: number;
  currency: string;
  deliveryTime: string;
  deliverables: string[];
  status: 'pending' | 'accepted' | 'declined' | 'paid';
  expiresAt?: string;
}

export interface SharedService {
  id: string;
  title: string;
  providerName: string;
  price: number;
  currency?: string;
  priceUnit: string;
  imageUrl?: string;
  rating?: number;
  category?: string;
}

export interface ScheduledCallInvite {
  id?: string;
  topic: string;
  date: string;
  time: string;
  durationMinutes: number;
  status: 'pending' | 'accepted' | 'declined';
  meetingLink?: string;
}

export interface FileAttachmentMetadata {
  name: string;
  sizeBytes?: number;
  sizeFormatted?: string;
  fileType: 'image' | 'pdf' | 'doc' | 'archive' | 'file';
  url: string;
}

export interface ChatMessage {
  id: string;
  room_id?: string;
  sender: UserSummary | {
    id: string;
    username: string;
    full_name?: string;
    avatar?: string;
  };
  content: string;
  text?: string;
  message_type?: 'text' | 'offer' | 'service_share' | 'call_invite' | 'file';
  delivery_status?: 'sent' | 'delivered' | 'read';
  metadata?: {
    offer?: MarketplaceOffer;
    service?: SharedService;
    callInvite?: ScheduledCallInvite;
    file?: FileAttachmentMetadata;
    [key: string]: any;
  };
  timestamp: string;
  is_read?: boolean;
}

export interface ChatRoom {
  id: string;
  name: string;
  participants: UserSummary[];
  last_message?: {
    id: string;
    content: string;
    sender: string | { id?: string; username?: string; full_name?: string; avatar?: string };
    sender_name?: string;
    timestamp: string;
  } | null;
  unread_count?: number;
  created_at: string;
  updated_at: string;
}

export interface WebSocketPayload {
  type: 'chat_message' | 'send_offer' | 'share_service' | 'schedule_call' | 'typing' | 'connection_established' | 'message_read' | 'offer_status_updated' | 'user_status';
  id?: string;
  room_id?: string;
  message?: string;
  content?: string;
  message_type?: 'text' | 'offer' | 'service_share' | 'call_invite' | 'file';
  delivery_status?: 'sent' | 'delivered' | 'read';
  metadata?: any;
  sender?: {
    id: string;
    username: string;
    full_name?: string;
    avatar?: string;
  };
  username?: string;
  is_typing?: boolean;
  message_ids?: string[];
  reader_username?: string;
  status?: string;
  last_seen?: string;
  timestamp?: string;
}

export interface NotificationApiItem {
  id: string;
  recipient: string;
  actor?: UserSummary | null;
  notification_type: string;
  type?: string;
  title: string;
  message: string;
  action_url?: string;
  metadata?: Record<string, any>;
  is_read: boolean;
  read?: boolean;
  created_at: string;
}

export interface NotificationsResponse {
  count: number;
  unread_count: number;
  next: string | null;
  previous: string | null;
  results: NotificationApiItem[];
}

export interface NotificationWebSocketPayload {
  type: 'connection_established' | 'notification_created' | 'notifications_read_sync';
  user_id?: string;
  unread_count?: number;
  notification?: NotificationApiItem;
  notification_id?: string | null;
  mark_all?: boolean;
  message?: string;
}

export interface JobApplicationPayload {
  job_id?: string;
  opportunity_id?: string;
  opportunity_title?: string;
  employer_id?: string;
  cover_note?: string;
  proposed_rate?: number | null;
  delivery_timeline?: string;
}

export interface JobApiItem {
  id: string;
  client: UserSummary;
  freelancer?: UserSummary | null;
  title: string;
  description: string;
  category?: string;
  location?: string;
  deadline?: string;
  skills_required?: string[];
  verified_pros_only?: boolean;
  amount: string | number;
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  applications_count: number;
  created_at: string;
  completed_at?: string | null;
}

export interface JobApplicationApiItem {
  id: string;
  job?: string | null;
  opportunity_id?: string;
  opportunity_title?: string;
  employer?: UserSummary | null;
  applicant: UserSummary;
  cover_note: string;
  proposed_rate?: string | number | null;
  delivery_timeline?: string;
  status: 'pending' | 'shortlisted' | 'accepted' | 'rejected';
  created_at: string;
}

export interface CreateJobPayload {
  title: string;
  description: string;
  category?: string;
  location?: string;
  deadline?: string;
  skills_required?: string[];
  verified_pros_only?: boolean;
  amount: number;
  freelancer_id?: string | null;
}

export interface ApplyToJobPayload {
  cover_note: string;
  proposed_rate?: number | null;
  delivery_timeline?: string;
}

export type ReviewProposalAction = 'accept' | 'shortlist' | 'reject';

export interface LiveSessionParticipantApi {
  id: string;
  user_id: string;
  username: string;
  name: string;
  avatar: string;
  role: 'host' | 'speaker' | 'listener';
  hand_raised: boolean;
  is_muted: boolean;
  is_camera_on: boolean;
  is_screen_sharing: boolean;
  is_speaking?: boolean;
  joined_at?: string;
}

export interface LiveSessionMessageApi {
  id: string;
  session_id: string;
  sender_id: string;
  sender_name: string;
  sender_username?: string;
  sender_avatar: string;
  content: string;
  is_host: boolean;
  created_at: string;
}

export interface LiveSessionApiItem {
  id: string;
  title: string;
  subtitle?: string;
  description: string;
  category: 'Tech' | 'Design' | 'Trades' | 'Business' | 'Career';
  media_mode: 'audio' | 'video';
  agenda: string[];
  host: UserSummary;
  host_role?: string;
  status: 'live' | 'upcoming' | 'replay';
  speakers_count: number;
  listeners_count: number;
  duration: string;
  scheduled_for?: string | null;
  scheduled_date_formatted?: string;
  starts_in_text?: string;
  is_paid: boolean;
  price_amount: number;
  price_currency: string;
  has_ticket?: boolean;
  is_followed?: boolean;
  is_notified?: boolean;
  livekit_room_name: string;
  speakers: LiveSessionParticipantApi[];
  listeners: LiveSessionParticipantApi[];
  replay_duration?: string;
  recording_url?: string;
  replay_views_count?: number;
  linked_service_id?: string | null;
  linked_service_title?: string | null;
  created_at?: string;
}

export interface CreateLiveSessionPayload {
  title: string;
  subtitle?: string;
  description?: string;
  category: 'Tech' | 'Design' | 'Trades' | 'Business' | 'Career';
  media_mode: 'audio' | 'video';
  agenda: string[];
  status: 'live' | 'upcoming';
  duration: string;
  scheduled_for?: string | null;
  scheduled_date_formatted?: string;
  is_paid: boolean;
  price_amount?: number;
  price_currency?: string;
}

export interface LiveSessionJoinTokenResponse {
  provider: 'livekit' | 'webrtc_mesh';
  session_id: string;
  room_name: string;
  media_mode: 'audio' | 'video';
  role: 'host' | 'speaker' | 'listener';
  can_publish: boolean;
  livekit_url?: string;
  token?: string;
  signaling_ws_url?: string;
  ice_servers?: Array<{ urls: string | string[]; username?: string; credential?: string }>;
  participants: LiveSessionParticipantApi[];
  messages: LiveSessionMessageApi[];
}


