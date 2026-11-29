import apiClient from './client';
import { ChatRoom, ChatMessage, PaginatedResponse, UserSummary } from './types';

/**
 * Fetch all chat rooms for the authenticated user (GET /api/rooms/)
 */
export const getChatRooms = async (): Promise<ChatRoom[]> => {
  const response = await apiClient.get<PaginatedResponse<ChatRoom> | ChatRoom[]>('rooms/');
  const data = response.data;
  if (data && typeof data === 'object' && !Array.isArray(data) && 'results' in data && Array.isArray(data.results)) {
    return data.results;
  }
  return Array.isArray(data) ? data : [];
};

/**
 * Fetch all conversations for the authenticated user (GET /api/conversations/)
 * Falls back to /api/rooms/ if conversations endpoint is unavailable.
 */
export const getConversations = async (): Promise<ChatRoom[]> => {
  try {
    const response = await apiClient.get<PaginatedResponse<ChatRoom> | ChatRoom[]>('conversations/');
    const data = response.data;
    if (data && typeof data === 'object' && !Array.isArray(data) && 'results' in data && Array.isArray(data.results)) {
      return data.results;
    }
    return Array.isArray(data) ? data : [];
  } catch {
    return getChatRooms();
  }
};

/**
 * Fetch conversation details and message history (GET /api/conversations/{id}/)
 */
export const getConversationDetail = async (
  conversationId: string
): Promise<{ room?: ChatRoom; participant?: UserSummary; messages: ChatMessage[] }> => {
  try {
    const response = await apiClient.get<{ room?: ChatRoom; participant?: UserSummary; messages: ChatMessage[] }>(
      `conversations/${conversationId}/`
    );
    return {
      room: response.data?.room,
      participant: response.data?.participant,
      messages: Array.isArray(response.data?.messages) ? response.data.messages : [],
    };
  } catch {
    const messages = await getRoomMessages(conversationId);
    return { messages };
  }
};

/**
 * Get or create a private direct room between the current user and another user
 */
export const getOrCreateDirectRoom = async (participantIdOrUsername: string): Promise<ChatRoom> => {
  const payload = participantIdOrUsername.startsWith('usr_') || !isNaN(Number(participantIdOrUsername))
    ? { participant_id: participantIdOrUsername }
    : { participant_username: participantIdOrUsername.replace(/^@/, '') };

  const response = await apiClient.post<ChatRoom>('rooms/direct/', payload);
  return response.data;
};

/**
 * Fetch historical messages for a room (GET /api/rooms/{id}/messages/ or /api/messages/?room_id={id})
 */
export const getRoomMessages = async (roomId: string): Promise<ChatMessage[]> => {
  try {
    const response = await apiClient.get<ChatMessage[]>(`rooms/${roomId}/messages/`);
    return Array.isArray(response.data) ? response.data : [];
  } catch {
    // Fallback to query param filtering
    const response = await apiClient.get<ChatMessage[]>(`messages/?room_id=${roomId}`);
    return Array.isArray(response.data) ? response.data : [];
  }
};

/**
 * HTTP fallback to send a message to a room if WebSocket is disconnected (POST /api/messages/)
 */
export const sendChatMessage = async (
  roomId: string, 
  content: string,
  options?: { message_type?: string; metadata?: any }
): Promise<ChatMessage> => {
  const response = await apiClient.post<ChatMessage>('messages/', {
    room_id: roomId,
    content,
    text: content,
    message_type: options?.message_type || 'text',
    metadata: options?.metadata || {},
  });
  return response.data;
};

/**
 * Mark messages in a room as read (POST /api/rooms/{id}/read/)
 */
export const markRoomMessagesAsRead = async (roomId: string): Promise<void> => {
  try {
    await apiClient.post(`rooms/${roomId}/read/`);
  } catch (err) {
    console.warn('Could not mark room as read via HTTP:', err);
  }
};

/**
 * Update marketplace offer status (POST /api/messages/{id}/offer-status/)
 */
export const updateOfferStatus = async (
  messageId: string,
  status: 'accepted' | 'declined' | 'paid'
): Promise<void> => {
  try {
    await apiClient.post(`messages/${messageId}/offer-status/`, { status });
  } catch (err) {
    console.warn('Could not update offer status via HTTP:', err);
  }
};

