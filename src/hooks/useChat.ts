import { useCallback } from 'react';
import { ChatMessage } from '../api/types';
import { useWebSocket, ConnectionStatus } from './useWebSocket';

export interface UseChatOptions {
  initialMessages?: ChatMessage[];
  currentUsername?: string;
  onMessageReceived?: (msg: ChatMessage) => void;
  onReadReceipt?: (messageIds: string[], readerUsername: string) => void;
  onOfferStatusChanged?: (messageId: string, status: string) => void;
}

export interface UseChatReturn {
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  sendMessage: (content: string) => void;
  sendTyping: (isTyping: boolean) => void;
  markAsRead: (messageIds: string[]) => void;
  connectionStatus: ConnectionStatus;
  isConnected: boolean;
  isTyping: boolean;
  typingUser: string | null;
  typingUsers: string[];
  onlineStatusMap: Record<string, { status: 'online' | 'offline'; last_seen?: string }>;
  error: string | null;
  reconnect: () => void;
}

/**
 * Real-time chat hook wrapping Django Channels WebSockets (/ws/chat/<targetId>/?token=...).
 * Supports both ChatRoom IDs and direct User IDs, automatic reconnection, and typing indicators.
 */
export const useChat = (
  targetId: string | null | undefined,
  token?: string | null,
  options?: UseChatOptions
): UseChatReturn => {
  const ws = useWebSocket(targetId, token, options);

  const sendMessage = useCallback(
    (content: string) => {
      ws.sendMessage(content);
    },
    [ws.sendMessage]
  );

  return {
    messages: ws.messages,
    setMessages: ws.setMessages,
    sendMessage,
    sendTyping: ws.sendTyping,
    markAsRead: ws.markAsRead,
    connectionStatus: ws.connectionStatus,
    isConnected: ws.connectionStatus === 'connected',
    isTyping: ws.isTyping,
    typingUser: ws.typingUser,
    typingUsers: ws.typingUsers,
    onlineStatusMap: ws.onlineStatusMap,
    error: ws.error,
    reconnect: ws.reconnect,
  };
};

export default useChat;
