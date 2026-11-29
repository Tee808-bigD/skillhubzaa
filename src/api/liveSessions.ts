import apiClient, { buildWebSocketUrl } from './client';
import {
  CreateLiveSessionPayload,
  LiveSessionApiItem,
  LiveSessionJoinTokenResponse,
  LiveSessionMessageApi,
  LiveSessionParticipantApi,
} from './types';
import { LiveSession } from '../types';

const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80';

export const mapLiveSessionApiToUi = (item: LiveSessionApiItem): LiveSession => {
  const hostName = item.host?.full_name || item.host?.name || item.host?.username || 'Verified Host';
  return {
    id: String(item.id),
    title: item.title,
    subtitle: item.subtitle || '',
    description: item.description || item.title,
    category: item.category || 'Tech',
    mediaMode: item.media_mode || 'video',
    agenda: Array.isArray(item.agenda) ? item.agenda : [],
    hostId: String(item.host?.id || ''),
    hostName,
    hostUsername: item.host?.username || 'host',
    hostAvatar: item.host?.avatar || item.host?.avatar_url || DEFAULT_AVATAR,
    hostRole: item.host_role || item.host?.title || 'Verified Host',
    hostRating: typeof item.host?.rating === 'number' ? item.host.rating : 4.9,
    hostVerified: Boolean(item.host?.verified ?? item.host?.is_verified ?? true),
    isTopRated: true,
    status: item.status || 'live',
    speakersCount: item.speakers_count ?? (item.speakers?.length || 1),
    listenersCount: item.listeners_count ?? (item.listeners?.length || 0),
    duration: item.duration || '60 mins',
    scheduledFor: item.scheduled_for || undefined,
    scheduledDateFormatted: item.scheduled_date_formatted || '',
    startsInText: item.starts_in_text || (item.status === 'live' ? 'Live Now' : 'Upcoming'),
    isPaid: Boolean(item.is_paid),
    priceAmount: Number(item.price_amount || 0),
    priceCurrency: item.price_currency || '$',
    hasTicket: Boolean(item.has_ticket),
    livekitRoomName: item.livekit_room_name,
    speakers: (item.speakers || []).map((s) => ({
      id: String(s.user_id || s.id),
      name: s.name || s.username,
      username: s.username,
      avatar: s.avatar || DEFAULT_AVATAR,
      role: s.role === 'host' ? 'Host' : 'Speaker',
      isSpeaking: Boolean(s.is_speaking || (!s.is_muted && s.role === 'host')),
      isMuted: Boolean(s.is_muted),
      isCameraOn: Boolean(s.is_camera_on),
      isScreenSharing: Boolean(s.is_screen_sharing),
      handRaised: Boolean(s.hand_raised),
    })),
    listeners: (item.listeners || []).map((l) => ({
      id: String(l.user_id || l.id),
      name: l.name || l.username,
      username: l.username,
      avatar: l.avatar || DEFAULT_AVATAR,
      handRaised: Boolean(l.hand_raised),
    })),
    isFollowed: Boolean(item.is_followed),
    isNotified: Boolean(item.is_notified),
    recordingUrl: item.recording_url || undefined,
    recordingAudioPreview: item.recording_url || undefined,
    replayViewsCount: item.replay_views_count || 0,
    linkedServiceId: item.linked_service_id || undefined,
    linkedServiceTitle: item.linked_service_title || undefined,
  };
};

export const fetchLiveSessions = async (params?: {
  status?: string;
  category?: string;
  search?: string;
}): Promise<LiveSession[]> => {
  const res = await apiClient.get<{ results?: LiveSessionApiItem[] } | LiveSessionApiItem[]>('live-sessions/', {
    params,
  });
  const list = Array.isArray(res.data) ? res.data : res.data?.results || [];
  return list.map(mapLiveSessionApiToUi);
};

export const createLiveSession = async (payload: CreateLiveSessionPayload): Promise<LiveSession> => {
  const res = await apiClient.post<LiveSessionApiItem>('live-sessions/', payload);
  return mapLiveSessionApiToUi(res.data);
};

export const requestLiveSessionToken = async (sessionId: string): Promise<LiveSessionJoinTokenResponse> => {
  const res = await apiClient.post<LiveSessionJoinTokenResponse>(`live-sessions/${sessionId}/token/`, {});
  return res.data;
};

export const unlockLiveSessionTicket = async (sessionId: string): Promise<{ status: string; has_ticket: boolean }> => {
  const res = await apiClient.post<{ status: string; has_ticket: boolean }>(`live-sessions/${sessionId}/unlock/`, {});
  return res.data;
};

export const toggleLiveSessionNotify = async (sessionId: string): Promise<{ is_notified: boolean }> => {
  const res = await apiClient.post<{ is_notified: boolean }>(`live-sessions/${sessionId}/notify/`, {});
  return res.data;
};

export const toggleLiveSessionHandRaise = async (
  sessionId: string
): Promise<{ hand_raised: boolean; participant: LiveSessionParticipantApi }> => {
  const res = await apiClient.post<{ hand_raised: boolean; participant: LiveSessionParticipantApi }>(
    `live-sessions/${sessionId}/hand-raise/`,
    {}
  );
  return res.data;
};

export const updateLiveSessionStageRole = async (
  sessionId: string,
  userId: string,
  role: 'speaker' | 'listener'
): Promise<{ participant: LiveSessionParticipantApi }> => {
  const res = await apiClient.post<{ participant: LiveSessionParticipantApi }>(
    `live-sessions/${sessionId}/stage-role/`,
    { user_id: userId, role }
  );
  return res.data;
};

export const endLiveSessionBroadcast = async (sessionId: string): Promise<LiveSession> => {
  const res = await apiClient.post<LiveSessionApiItem>(`live-sessions/${sessionId}/end/`, {});
  return mapLiveSessionApiToUi(res.data);
};

export const postLiveSessionMessage = async (
  sessionId: string,
  content: string
): Promise<LiveSessionMessageApi> => {
  const res = await apiClient.post<LiveSessionMessageApi>(`live-sessions/${sessionId}/messages/`, { content });
  return res.data;
};

export const getLiveSessionWsUrl = (sessionId: string, accessToken: string): string => {
  return buildWebSocketUrl(`/ws/sessions/${encodeURIComponent(sessionId)}/?token=${encodeURIComponent(accessToken)}`);
};
