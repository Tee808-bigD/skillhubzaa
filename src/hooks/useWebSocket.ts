import { useState, useEffect, useRef, useCallback } from 'react';
import { 
  ChatMessage, 
  WebSocketPayload, 
  MarketplaceOffer, 
  ScheduledCallInvite, 
  SharedService 
} from '../api/types';
import { getAccessToken, isTokenExpired, refreshAccessToken } from '../api/client';

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

interface UseWebSocketOptions {
  onMessageReceived?: (msg: ChatMessage) => void;
  onReadReceipt?: (messageIds: string[], readerUsername: string) => void;
  onOfferStatusChanged?: (messageId: string, status: string) => void;
  initialMessages?: ChatMessage[];
  currentUsername?: string;
}

export const mergeAndSortMessages = (existing: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] => {
  const byId = new Map<string, ChatMessage>();
  for (const msg of existing) {
    byId.set(String(msg.id), msg);
  }
  for (const msg of incoming) {
    const key = String(msg.id);
    const prev = byId.get(key);
    byId.set(key, prev ? { ...prev, ...msg } : msg);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const timeDiff = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
    if (timeDiff !== 0 && !Number.isNaN(timeDiff)) return timeDiff;
    return String(a.id).localeCompare(String(b.id));
  });
};

export const useWebSocket = (
  roomId: string | null | undefined,
  token?: string | null,
  options?: UseWebSocketOptions
) => {
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    mergeAndSortMessages([], options?.initialMessages || [])
  );
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [onlineStatusMap, setOnlineStatusMap] = useState<Record<string, { status: 'online' | 'offline'; last_seen?: string }>>({});
  const [error, setError] = useState<string | null>(null);

  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const typingDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const typingAutoClearRef = useRef<NodeJS.Timeout | null>(null);
  const shouldReconnectRef = useRef<boolean>(true);
  const reconnectAttemptsRef = useRef<number>(0);
  const authRefreshAttemptsRef = useRef<number>(0);

  // Sync initial messages if provided (deduplicated & chronologically ordered)
  useEffect(() => {
    if (options?.initialMessages && options.initialMessages.length > 0) {
      setMessages(prev => mergeAndSortMessages(prev, options.initialMessages!));
    }
  }, [options?.initialMessages]);

  // Determine WebSocket URL (remote Django Channels host, local port 8000, or current host)
  const buildWebSocketUrl = useCallback((resolvedToken: string): string => {
    if (!roomId) return '';
    const tokenQuery = resolvedToken ? `?token=${encodeURIComponent(resolvedToken)}` : '';

    const customBase = typeof window !== 'undefined' ? localStorage.getItem('skillhub_custom_api_url') : null;
    const configuredBase = customBase || import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '';

    if (configuredBase && /^https?:\/\//i.test(configuredBase)) {
      try {
        const parsed = new URL(configuredBase);
        const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
        return `${wsProtocol}//${parsed.host}/ws/chat/${roomId}/${tokenQuery}`;
      } catch {
        // Fall through to window.location detection
      }
    }

    if (typeof window !== 'undefined') {
      if (window.location.hostname === '127.0.0.1') {
        return `ws://127.0.0.1:8000/ws/chat/${roomId}/${tokenQuery}`;
      }
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${protocol}//${window.location.host}/ws/chat/${roomId}/${tokenQuery}`;
    }

    return `ws://127.0.0.1:8000/ws/chat/${roomId}/${tokenQuery}`;
  }, [roomId]);

  const connect = useCallback(async () => {
    if (!roomId) {
      setConnectionStatus('disconnected');
      return;
    }

    // Ensure token is fresh before opening or reconnecting the WebSocket
    let authToken = getAccessToken() || token || '';
    if (authToken && isTokenExpired(authToken, 30)) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        authToken = refreshed;
      }
    }

    if (!shouldReconnectRef.current) return;

    const wsUrl = buildWebSocketUrl(authToken);
    if (!wsUrl) return;

    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }

    setConnectionStatus('connecting');
    setError(null);

    try {
      const socket = new WebSocket(wsUrl);
      socketRef.current = socket;

      socket.onopen = () => {
        setConnectionStatus('connected');
        reconnectAttemptsRef.current = 0;
        authRefreshAttemptsRef.current = 0;
        setError(null);
      };

      socket.onmessage = (event) => {
        try {
          const data: WebSocketPayload = JSON.parse(event.data);

          if (data.type === 'chat_message') {
            const newMsg: ChatMessage = {
              id: data.id || `ws_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
              room_id: data.room_id || roomId,
              content: data.content || data.message || '',
              text: data.content || data.message || '',
              message_type: data.message_type || 'text',
              delivery_status: data.delivery_status || 'delivered',
              metadata: data.metadata || {},
              sender: data.sender || {
                id: 'unknown',
                username: data.username || 'Member',
                avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
              },
              timestamp: data.timestamp || new Date().toISOString(),
              is_read: data.delivery_status === 'read',
            };

            setMessages((prev) => mergeAndSortMessages(prev, [newMsg]));

            if (options?.onMessageReceived) {
              options.onMessageReceived(newMsg);
            }
          } else if (data.type === 'typing') {
            const user = data.username;
            if (user && user !== options?.currentUsername) {
              if (data.is_typing) {
                setTypingUsers((prev) => (prev.includes(user) ? prev : [...prev, user]));
              } else {
                setTypingUsers((prev) => prev.filter((u) => u !== user));
              }
            }
          } else if (data.type === 'message_read') {
            const ids = data.message_ids || [];
            setMessages((prev) =>
              prev.map((m) => {
                if (ids.length === 0 || ids.includes(m.id)) {
                  return { ...m, delivery_status: 'read', is_read: true };
                }
                return m;
              })
            );
            if (options?.onReadReceipt) {
              options.onReadReceipt(ids, data.reader_username || 'Member');
            }
          } else if (data.type === 'offer_status_updated') {
            const msgId = data.id;
            const newStatus = data.status;
            if (msgId && newStatus) {
              setMessages((prev) =>
                prev.map((m) => {
                  if (m.id === msgId) {
                    const currentMeta = { ...m.metadata };
                    if (currentMeta.offer) {
                      currentMeta.offer.status = newStatus as any;
                    }
                    currentMeta.status = newStatus;
                    return { ...m, metadata: currentMeta };
                  }
                  return m;
                })
              );
              if (options?.onOfferStatusChanged) {
                options.onOfferStatusChanged(msgId, newStatus);
              }
            }
          } else if (data.type === 'user_status') {
            const usr = data.username;
            if (usr) {
              setOnlineStatusMap(prev => ({
                ...prev,
                [usr]: {
                  status: (data.status as any) || 'offline',
                  last_seen: data.last_seen || new Date().toISOString()
                }
              }));
            }
          }
        } catch (parseErr) {
          console.error('Error parsing WebSocket message payload:', parseErr);
        }
      };

      socket.onerror = (err) => {
        console.warn('WebSocket encountered an error:', err);
        setConnectionStatus('error');
        setError('WebSocket error connecting to Django Channels');
      };

      socket.onclose = async (event) => {
        setConnectionStatus('disconnected');
        socketRef.current = null;

        if (!shouldReconnectRef.current) return;

        // 4001: Missing/expired/invalid JWT -> refresh token once before reconnecting
        if (event.code === 4001) {
          if (authRefreshAttemptsRef.current >= 2) {
            setConnectionStatus('error');
            setError('Session expired. Please sign in again.');
            return;
          }
          authRefreshAttemptsRef.current += 1;
          const refreshed = await refreshAccessToken();
          if (refreshed && shouldReconnectRef.current) {
            connect();
          } else {
            setConnectionStatus('error');
            setError('Authentication expired. Please sign in again.');
          }
          return;
        }

        // 4003: Forbidden room membership -> do not reconnect endlessly
        if (event.code === 4003) {
          setConnectionStatus('error');
          setError('You do not have permission to access this chat room.');
          return;
        }

        const maxDelay = 10000;
        const delay = Math.min(1000 * Math.pow(1.5, reconnectAttemptsRef.current), maxDelay);
        reconnectAttemptsRef.current += 1;

        reconnectTimeoutRef.current = setTimeout(() => {
          connect();
        }, delay);
      };
    } catch (connectionErr: any) {
      setConnectionStatus('error');
      setError(connectionErr.message || 'Failed to establish WebSocket connection');
    }
  }, [roomId, token, buildWebSocketUrl, options]);

  // Connect on mount / roomId change
  useEffect(() => {
    shouldReconnectRef.current = true;
    connect();

    return () => {
      shouldReconnectRef.current = false;
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (typingDebounceRef.current) {
        clearTimeout(typingDebounceRef.current);
      }
      if (typingAutoClearRef.current) {
        clearTimeout(typingAutoClearRef.current);
      }
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [connect]);

  // Send raw WebSocket payload safely
  const sendPayload = useCallback((payload: any) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  // Send regular text message
  const sendMessage = useCallback((content: string) => {
    if (!content.trim()) return;
    sendPayload({
      type: 'chat_message',
      message: content.trim(),
      content: content.trim(),
      message_type: 'text',
    });
  }, [sendPayload]);

  // Send Custom Marketplace Offer
  const sendOffer = useCallback((offer: MarketplaceOffer) => {
    const textDesc = `💼 Custom Offer: ${offer.serviceTitle} (${offer.currency}${offer.price})`;
    sendPayload({
      type: 'send_offer',
      message: textDesc,
      content: textDesc,
      message_type: 'offer',
      metadata: { offer },
    });
  }, [sendPayload]);

  // Schedule Call
  const scheduleCall = useCallback((call: ScheduledCallInvite) => {
    const textDesc = `📅 Call Scheduled: ${call.topic} on ${call.date} at ${call.time} (${call.durationMinutes}m)`;
    sendPayload({
      type: 'schedule_call',
      message: textDesc,
      content: textDesc,
      message_type: 'call_invite',
      metadata: { callInvite: call },
    });
  }, [sendPayload]);

  // Share Service Listing
  const shareService = useCallback((service: SharedService) => {
    const textDesc = `🛍️ Service Listing: ${service.title} (${service.currency || 'R'}${service.price} / ${service.priceUnit})`;
    sendPayload({
      type: 'share_service',
      message: textDesc,
      content: textDesc,
      message_type: 'service_share',
      metadata: { service },
    });
  }, [sendPayload]);

  // Update Offer Status (accept / decline / pay)
  const updateOfferStatus = useCallback((messageId: string, status: 'accepted' | 'declined' | 'paid') => {
    sendPayload({
      type: 'update_offer_status',
      message_id: messageId,
      status,
    });
    // Optimistic local state update
    setMessages(prev => prev.map(m => {
      if (m.id === messageId) {
        const currentMeta = { ...m.metadata };
        if (currentMeta.offer) {
          currentMeta.offer.status = status;
        }
        currentMeta.status = status;
        return { ...m, metadata: currentMeta };
      }
      return m;
    }));
  }, [sendPayload]);

  // Mark Messages as Read
  const markAsRead = useCallback((messageIds: string[]) => {
    if (!roomId) return;
    sendPayload({
      type: 'message_read',
      room_id: roomId,
      message_ids: messageIds,
      reader_username: options?.currentUsername || 'Member',
    });
  }, [roomId, sendPayload, options?.currentUsername]);

  // Debounced typing indicator (500ms)
  const sendTyping = useCallback((isTyping: boolean) => {
    if (typingDebounceRef.current) {
      clearTimeout(typingDebounceRef.current);
    }

    if (isTyping) {
      sendPayload({
        type: 'typing',
        is_typing: true,
        username: options?.currentUsername || 'Member',
      });

      // Auto clear after 3 seconds of silence
      if (typingAutoClearRef.current) clearTimeout(typingAutoClearRef.current);
      typingAutoClearRef.current = setTimeout(() => {
        sendPayload({
          type: 'typing',
          is_typing: false,
          username: options?.currentUsername || 'Member',
        });
      }, 3000);
    } else {
      // Debounce sending false by 500ms
      typingDebounceRef.current = setTimeout(() => {
        sendPayload({
          type: 'typing',
          is_typing: false,
          username: options?.currentUsername || 'Member',
        });
      }, 500);
    }
  }, [sendPayload, options?.currentUsername]);

  return {
    messages,
    setMessages,
    sendMessage,
    sendOffer,
    scheduleCall,
    shareService,
    updateOfferStatus,
    markAsRead,
    sendTyping,
    connectionStatus,
    typingUsers,
    isTyping: typingUsers.length > 0,
    typingUser: typingUsers[0] || null,
    onlineStatusMap,
    error,
    reconnect: connect,
  };
};

