import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { ChatRoom, UserSummary } from '../api/types';
import { getConversations } from '../api/chat';
import { ChatWindow } from './ChatWindow';
import { Search, RefreshCw, MessageSquare, Clock, CheckCircle2, ArrowLeft } from 'lucide-react';

interface ChatListProps {
  currentUser: {
    id: string;
    username?: string;
    name?: string;
    avatar?: string;
  };
  onOpenProfile?: (user: UserSummary) => void;
  initialRoomId?: string | null;
}

const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80';

const isRecentlyOnline = (lastSeen?: string): boolean => {
  if (!lastSeen) return false;
  const diffMs = Date.now() - new Date(lastSeen).getTime();
  return diffMs >= 0 && diffMs < 5 * 60 * 1000;
};

const formatRelativeTime = (timestamp?: string): string => {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';

  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (diffSec < 604800) return date.toLocaleDateString([], { weekday: 'short' });
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

export const ChatList: React.FC<ChatListProps> = ({
  currentUser,
  onOpenProfile,
  initialRoomId = null,
}) => {
  const [conversations, setConversations] = useState<ChatRoom[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<ChatRoom | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadConversations = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const data = await getConversations();
        setConversations(data);
        if (initialRoomId && !selectedRoom) {
          const match = data.find((c) => c.id === initialRoomId);
          if (match) setSelectedRoom(match);
        }
      } catch (err: any) {
        setError(err?.message || 'Unable to load conversations.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [initialRoomId, selectedRoom]
  );

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const getOtherParticipant = useCallback(
    (room: ChatRoom): UserSummary | undefined => {
      const myUsername = (currentUser.username || currentUser.name || '').toLowerCase();
      return room.participants?.find(
        (p) => p.id !== currentUser.id && p.username.toLowerCase() !== myUsername
      ) || room.participants?.[0];
    },
    [currentUser]
  );

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((room) => {
      const other = getOtherParticipant(room);
      const name = (other?.full_name || room.name || '').toLowerCase();
      const username = (other?.username || '').toLowerCase();
      const preview = (room.last_message?.content || '').toLowerCase();
      return name.includes(q) || username.includes(q) || preview.includes(q);
    });
  }, [conversations, searchQuery, getOtherParticipant]);

  const handleSelectRoom = (room: ChatRoom) => {
    setSelectedRoom(room);
    setConversations((prev) =>
      prev.map((c) => (c.id === room.id ? { ...c, unread_count: 0 } : c))
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[calc(100vh-8rem)] min-h-[540px]">
      {/* Conversations List Pane */}
      <div
        className={`lg:col-span-5 xl:col-span-4 flex flex-col bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden ${
          selectedRoom ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="px-4 py-3.5 border-b border-slate-800 bg-slate-900/70 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white leading-tight">Conversations</h2>
              <p className="text-[11px] text-slate-400">
                {conversations.length} active {conversations.length === 1 ? 'thread' : 'threads'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => loadConversations(true)}
            disabled={refreshing}
            title="Refresh conversations"
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-emerald-400' : ''}`} />
          </button>
        </div>

        {/* Search Filter */}
        <div className="p-3 border-b border-slate-800/80">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search people or messages..."
              className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        {/* Conversation Items */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-900">
          {loading && (
            <div className="flex flex-col items-center justify-center h-48 text-slate-400 text-xs gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-emerald-400" />
              <span>Loading conversations...</span>
            </div>
          )}

          {!loading && error && (
            <div className="p-4 text-center space-y-2">
              <p className="text-xs text-rose-400">{error}</p>
              <button
                type="button"
                onClick={() => loadConversations(true)}
                className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                Try again
              </button>
            </div>
          )}

          {!loading && !error && filteredConversations.length === 0 && (
            <div className="flex flex-col items-center justify-center h-56 px-6 text-center space-y-2">
              <MessageSquare className="w-8 h-8 text-slate-700" />
              <p className="text-xs font-semibold text-slate-300">No conversations found</p>
              <p className="text-[11px] text-slate-500">
                Start chatting with a verified specialist or client to see your threads here.
              </p>
            </div>
          )}

          {!loading &&
            filteredConversations.map((room) => {
              const other = getOtherParticipant(room);
              const isSelected = selectedRoom?.id === room.id;
              const online = isRecentlyOnline(other?.last_seen);
              const unread = room.unread_count || 0;
              const displayName = other?.full_name || room.name || other?.username || 'Conversation';
              const lastContent = room.last_message?.content || 'No messages yet — say hello';
              const lastTime = formatRelativeTime(room.last_message?.timestamp || room.updated_at);

              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => handleSelectRoom(room)}
                  className={`w-full text-left px-4 py-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-500/10 border-l-2 border-l-emerald-500'
                      : 'hover:bg-slate-900/70'
                  }`}
                >
                  <div className="relative shrink-0">
                    <img
                      src={other?.avatar || DEFAULT_AVATAR}
                      alt={displayName}
                      className="w-11 h-11 rounded-full object-cover border border-slate-700"
                    />
                    {online && (
                      <span
                        title="Online recently"
                        className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-slate-950"
                      />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="text-xs font-bold text-white truncate">{displayName}</span>
                        {other?.verified && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500 shrink-0 flex items-center gap-1">
                        {lastTime && <Clock className="w-2.5 h-2.5" />}
                        {lastTime}
                      </span>
                    </div>

                    {other?.username && (
                      <p className="text-[10px] text-slate-500 truncate">@{other.username}</p>
                    )}

                    <div className="flex items-center justify-between gap-2 mt-1">
                      <p
                        className={`text-xs truncate ${
                          unread > 0 ? 'text-slate-100 font-semibold' : 'text-slate-400'
                        }`}
                      >
                        {lastContent}
                      </p>
                      {unread > 0 && (
                        <span className="min-w-5 h-5 px-1.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-bold flex items-center justify-center shrink-0">
                          {unread}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
        </div>
      </div>

      {/* Active Chat Window Pane */}
      <div
        className={`lg:col-span-7 xl:col-span-8 flex flex-col h-full ${
          selectedRoom ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {selectedRoom ? (
          <div className="flex flex-col h-full">
            <button
              type="button"
              onClick={() => setSelectedRoom(null)}
              className="lg:hidden mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to conversations
            </button>
            <div className="flex-1 min-h-0">
              <ChatWindow
                key={selectedRoom.id}
                room={selectedRoom}
                currentUser={currentUser}
                onClose={() => setSelectedRoom(null)}
                onOpenProfile={onOpenProfile}
              />
            </div>
          </div>
        ) : (
          <div className="h-full bg-slate-950 border border-slate-800 rounded-2xl flex flex-col items-center justify-center text-center p-8 space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-emerald-400">
              <MessageSquare className="w-7 h-7" />
            </div>
            <h3 className="text-sm font-bold text-white">Select a conversation</h3>
            <p className="text-xs text-slate-400 max-w-sm">
              Choose a thread on the left to open real-time messaging powered by Django Channels WebSockets.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatList;
