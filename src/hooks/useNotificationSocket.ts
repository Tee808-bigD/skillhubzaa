import { useCallback, useEffect, useRef, useState } from 'react';
import { getAccessToken, isTokenExpired, refreshAccessToken } from '../api/client';
import { NotificationWebSocketPayload } from '../api/types';
import { mapApiNotification } from '../api/notifications';
import { Notification } from '../types';

export type NotificationSocketStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

interface UseNotificationSocketOptions {
  enabled: boolean;
  onNotificationReceived?: (notification: Notification, unreadCount?: number) => void;
  onReadSync?: (notificationId: string | null, markAll: boolean, unreadCount: number) => void;
  onSyncRequired?: () => void;
}

const buildNotificationWsUrl = (token: string): string => {
  const tokenQuery = `?token=${encodeURIComponent(token)}`;
  const customBase =
    typeof window !== 'undefined' ? localStorage.getItem('skillhub_custom_api_url') : null;
  const configuredBase =
    customBase || import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '';

  if (configuredBase && /^https?:\/\//i.test(configuredBase)) {
    try {
      const parsed = new URL(configuredBase);
      const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProtocol}//${parsed.host}/ws/notifications/${tokenQuery}`;
    } catch {
      // Fallback to window location
    }
  }

  if (typeof window !== 'undefined') {
    if (window.location.hostname === '127.0.0.1') {
      return `ws://127.0.0.1:8000/ws/notifications/${tokenQuery}`;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws/notifications/${tokenQuery}`;
  }

  return `ws://127.0.0.1:8000/ws/notifications/${tokenQuery}`;
};

export const useNotificationSocket = ({
  enabled,
  onNotificationReceived,
  onReadSync,
  onSyncRequired,
}: UseNotificationSocketOptions) => {
  const [status, setStatus] = useState<NotificationSocketStatus>('disconnected');
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shouldReconnectRef = useRef<boolean>(false);
  const reconnectAttemptsRef = useRef<number>(0);
  const authRefreshAttemptsRef = useRef<number>(0);
  const seenIdsRef = useRef<Set<string>>(new Set());

  const callbacksRef = useRef({
    onNotificationReceived,
    onReadSync,
    onSyncRequired,
  });

  useEffect(() => {
    callbacksRef.current = {
      onNotificationReceived,
      onReadSync,
      onSyncRequired,
    };
  }, [onNotificationReceived, onReadSync, onSyncRequired]);

  const connect = useCallback(async () => {
    if (!enabled) {
      setStatus('disconnected');
      return;
    }

    let authToken = getAccessToken() || '';
    if (!authToken || isTokenExpired(authToken, 30)) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        authToken = refreshed;
      }
    }

    if (!authToken || !shouldReconnectRef.current) {
      setStatus('disconnected');
      return;
    }

    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }

    setStatus('connecting');
    try {
      const ws = new WebSocket(buildNotificationWsUrl(authToken));
      socketRef.current = ws;

      ws.onopen = () => {
        setStatus('connected');
        reconnectAttemptsRef.current = 0;
        authRefreshAttemptsRef.current = 0;
        // Resync state with server after connecting / reconnecting
        callbacksRef.current.onSyncRequired?.();
      };

      ws.onmessage = (event) => {
        try {
          const payload: NotificationWebSocketPayload = JSON.parse(event.data);
          if (payload.type === 'notification_created' && payload.notification) {
            const mapped = mapApiNotification(payload.notification);
            if (seenIdsRef.current.has(mapped.id)) {
              return;
            }
            seenIdsRef.current.add(mapped.id);
            callbacksRef.current.onNotificationReceived?.(mapped, payload.unread_count);
          } else if (payload.type === 'notifications_read_sync') {
            callbacksRef.current.onReadSync?.(
              payload.notification_id ?? null,
              Boolean(payload.mark_all),
              typeof payload.unread_count === 'number' ? payload.unread_count : 0
            );
          }
        } catch (err) {
          console.error('Failed to parse notification WebSocket payload:', err);
        }
      };

      ws.onerror = () => {
        setStatus('error');
      };

      ws.onclose = async (event) => {
        setStatus('disconnected');
        socketRef.current = null;
        if (!shouldReconnectRef.current) return;

        if (event.code === 4001) {
          if (authRefreshAttemptsRef.current >= 2) {
            setStatus('error');
            return;
          }
          authRefreshAttemptsRef.current += 1;
          const refreshed = await refreshAccessToken();
          if (refreshed && shouldReconnectRef.current) {
            connect();
          } else {
            setStatus('error');
          }
          return;
        }

        const delay = Math.min(1000 * Math.pow(1.5, reconnectAttemptsRef.current), 10000);
        reconnectAttemptsRef.current += 1;
        reconnectTimerRef.current = setTimeout(() => {
          connect();
        }, delay);
      };
    } catch {
      setStatus('error');
    }
  }, [enabled]);

  useEffect(() => {
    shouldReconnectRef.current = enabled;
    if (enabled) {
      seenIdsRef.current.clear();
      connect();
    } else {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
      setStatus('disconnected');
    }

    return () => {
      shouldReconnectRef.current = false;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [enabled, connect]);

  return { status, reconnect: connect };
};
