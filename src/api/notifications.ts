import { apiClient } from './client';
import {
  JobApplicationPayload,
  NotificationApiItem,
  NotificationsResponse,
} from './types';
import { Notification, NotificationType } from '../types';

const VALID_TYPES = new Set<NotificationType>([
  'message',
  'job_application',
  'job_completed',
  'learnership',
  'course',
  'service_booking',
  'mentor',
  'review',
  'system',
]);

export const formatNotificationTime = (isoDate?: string): string => {
  if (!isoDate) return 'Just now';
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) {
    const hrs = Math.floor(diffSec / 3600);
    return `${hrs} ${hrs === 1 ? 'hour' : 'hours'} ago`;
  }
  const days = Math.floor(diffSec / 86400);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(isoDate).toLocaleDateString();
};

export const mapApiNotification = (item: NotificationApiItem): Notification => {
  const rawType = (item.notification_type || item.type || 'system') as NotificationType;
  const type: NotificationType = VALID_TYPES.has(rawType) ? rawType : 'system';
  return {
    id: String(item.id),
    type,
    title: item.title,
    message: item.message,
    timestamp: formatNotificationTime(item.created_at),
    createdAt: item.created_at,
    read: Boolean(item.is_read ?? item.read),
    actionUrl: item.action_url || undefined,
    actorName: item.actor?.full_name || item.actor?.username,
    actorAvatar: item.actor?.avatar || null,
    metadata: item.metadata || {},
  };
};

export const fetchNotifications = async (unreadOnly = false): Promise<{
  notifications: Notification[];
  unreadCount: number;
}> => {
  const res = await apiClient.get<NotificationsResponse | NotificationApiItem[]>(
    'notifications/',
    { params: unreadOnly ? { unread_only: true } : undefined }
  );
  const data = res.data;
  if (Array.isArray(data)) {
    const mapped = data.map(mapApiNotification);
    return {
      notifications: mapped,
      unreadCount: mapped.filter((n) => !n.read).length,
    };
  }
  const results = Array.isArray(data.results) ? data.results.map(mapApiNotification) : [];
  const unreadCount =
    typeof data.unread_count === 'number'
      ? data.unread_count
      : results.filter((n) => !n.read).length;
  return { notifications: results, unreadCount };
};

export const markNotificationRead = async (
  notificationId: string
): Promise<{ unreadCount: number }> => {
  const res = await apiClient.post<{ unread_count?: number }>(
    `notifications/${encodeURIComponent(notificationId)}/read/`
  );
  return {
    unreadCount: typeof res.data?.unread_count === 'number' ? res.data.unread_count : 0,
  };
};

export const markAllNotificationsRead = async (): Promise<{ unreadCount: number }> => {
  await apiClient.post('notifications/mark-all-read/');
  return { unreadCount: 0 };
};

export const deleteNotification = async (notificationId: string): Promise<void> => {
  await apiClient.delete(`notifications/${encodeURIComponent(notificationId)}/`);
};

export const submitJobApplication = async (payload: JobApplicationPayload): Promise<any> => {
  const res = await apiClient.post('job-applications/', payload);
  return res.data;
};
