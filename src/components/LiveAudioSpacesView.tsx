import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { User, Mentor, LiveSession, SessionTab, SessionCategory } from '../types';
import { initialLiveSessions } from '../data/mockLiveSessions';
import { SessionCard } from './SessionCard';
import { ActiveSessionRoom } from './ActiveSessionRoom';
import { HostSessionModal } from './HostSessionModal';
import {
  fetchLiveSessions,
  createLiveSession,
  toggleLiveSessionNotify,
} from '../api/liveSessions';
import { extractDjangoErrorMessage } from '../api/client';
import {
  Radio,
  Plus,
  Search,
  DollarSign,
  Calendar,
  Play,
  Heart,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

interface LiveAudioSpacesViewProps {
  currentUser: User;
  mentors: Mentor[];
  isAuthenticated?: boolean;
  onRequireLogin?: () => void;
  onOpenProfile?: (user: Partial<User>) => void;
  onBookService?: (serviceId: string) => void;
}

export const LiveAudioSpacesView: React.FC<LiveAudioSpacesViewProps> = ({
  currentUser,
  isAuthenticated = false,
  onRequireLogin,
  onOpenProfile,
  onBookService,
}) => {
  const [sessions, setSessions] = useState<LiveSession[]>(initialLiveSessions);
  const [loading, setLoading] = useState<boolean>(true);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<SessionTab>('live');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<SessionCategory>('All');
  const [sortBy, setSortBy] = useState<'starting_soon' | 'most_listeners' | 'top_rated'>('starting_soon');
  const [activeRoom, setActiveRoom] = useState<LiveSession | null>(null);

  const [isHostModalOpen, setIsHostModalOpen] = useState(false);
  const [hostModalType, setHostModalType] = useState<'free' | 'paid'>('free');
  const [followedHostIds, setFollowedHostIds] = useState<string[]>([]);

  const showToast = useCallback((msg: string) => {
    setBannerMessage(msg);
    window.setTimeout(() => {
      setBannerMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    try {
      const serverSessions = await fetchLiveSessions();
      if (serverSessions.length > 0) {
        setSessions(serverSessions);
      }
      setErrorBanner(null);
    } catch (err: any) {
      setErrorBanner(extractDjangoErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions, isAuthenticated]);

  const handleToggleFollowHost = (hostId: string) => {
    setFollowedHostIds((prev) =>
      prev.includes(hostId) ? prev.filter((id) => id !== hostId) : [...prev, hostId]
    );
    setSessions((prev) =>
      prev.map((s) => (s.hostId === hostId ? { ...s, isFollowed: !s.isFollowed } : s))
    );
  };

  const handleToggleNotify = async (sessionId: string) => {
    if (!isAuthenticated) {
      onRequireLogin?.();
      return;
    }
    try {
      const res = await toggleLiveSessionNotify(sessionId);
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, isNotified: res.is_notified } : s))
      );
      showToast(
        res.is_notified
          ? 'Subscribed! You will receive a notification when this session starts.'
          : 'Unsubscribed from session alerts.'
      );
    } catch (err: any) {
      setErrorBanner(extractDjangoErrorMessage(err));
    }
  };

  const handleOpenHostModal = (type: 'free' | 'paid') => {
    if (!isAuthenticated) {
      onRequireLogin?.();
      return;
    }
    setHostModalType(type);
    setIsHostModalOpen(true);
  };

  const handleCreateSession = async (newSessionData: Partial<LiveSession>) => {
    if (!isAuthenticated) {
      onRequireLogin?.();
      return;
    }
    try {
      const created = await createLiveSession({
        title: newSessionData.title || 'Live Session',
        subtitle: newSessionData.subtitle || '',
        description: newSessionData.description || newSessionData.title || '',
        category: newSessionData.category || 'Tech',
        media_mode: newSessionData.mediaMode || 'video',
        agenda: newSessionData.agenda || ['Core insights and discussion'],
        status: newSessionData.status === 'upcoming' ? 'upcoming' : 'live',
        duration: newSessionData.duration || '60 mins',
        scheduled_for: newSessionData.scheduledFor || null,
        scheduled_date_formatted: newSessionData.scheduledDateFormatted || '',
        is_paid: Boolean(newSessionData.isPaid),
        price_amount: newSessionData.priceAmount || 0,
        price_currency: newSessionData.priceCurrency || '$',
      });
      setSessions((prev) => [created, ...prev]);
      setIsHostModalOpen(false);
      if (created.status === 'live') {
        setActiveRoom(created);
      } else {
        setActiveTab('upcoming');
        showToast('Upcoming session scheduled! Registration is now live on SkillHub.');
      }
    } catch (err: any) {
      setErrorBanner(extractDjangoErrorMessage(err));
    }
  };

  const filteredSessions = useMemo(() => {
    return sessions
      .filter((session) => {
        if (activeTab === 'live' && session.status !== 'live') return false;
        if (activeTab === 'upcoming' && session.status !== 'upcoming') return false;
        if (activeTab === 'replays' && session.status !== 'replay') return false;
        if (activeTab === 'my_spaces') {
          const isHosting = session.hostId === currentUser.id;
          const isAttending = session.isNotified || followedHostIds.includes(session.hostId);
          if (!isHosting && !isAttending) return false;
        }

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchesTitle = session.title.toLowerCase().includes(q);
          const matchesHost = session.hostName.toLowerCase().includes(q);
          const matchesTopic = (session.subtitle || '').toLowerCase().includes(q);
          const matchesAgenda = session.agenda.some((a) => a.toLowerCase().includes(q));
          if (!matchesTitle && !matchesHost && !matchesTopic && !matchesAgenda) return false;
        }

        if (selectedCategory === 'Free' && session.isPaid) return false;
        if (selectedCategory === 'Paid' && !session.isPaid) return false;
        if (
          selectedCategory !== 'All' &&
          selectedCategory !== 'Free' &&
          selectedCategory !== 'Paid' &&
          session.category !== selectedCategory
        ) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'most_listeners') {
          return b.listenersCount + (b.replayViewsCount || 0) - (a.listenersCount + (a.replayViewsCount || 0));
        }
        if (sortBy === 'top_rated') {
          return (b.hostRating || 0) - (a.hostRating || 0);
        }
        return 0;
      });
  }, [sessions, activeTab, searchQuery, selectedCategory, sortBy, currentUser.id, followedHostIds]);

  const liveCount = sessions.filter((s) => s.status === 'live').length;
  const upcomingCount = sessions.filter((s) => s.status === 'upcoming').length;
  const replaysCount = sessions.filter((s) => s.status === 'replay').length;
  const mySpacesCount = sessions.filter(
    (s) => s.hostId === currentUser.id || s.isNotified || followedHostIds.includes(s.hostId)
  ).length;

  return (
    <div className="space-y-6 text-white max-w-7xl mx-auto pb-12 animate-in fade-in duration-200">
      {/* Header Section */}
      <div className="bg-[#18181b] p-6 md:p-8 rounded-3xl border border-neutral-800 shadow-xl flex flex-wrap items-center justify-between gap-6 relative overflow-hidden">
        <div className="space-y-1.5 max-w-2xl relative z-10">
          <div className="flex items-center gap-2">
            <Radio className="w-5 h-5 text-rose-500 animate-pulse" />
            <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">
              Live Sessions &amp; Masterclasses
            </h1>
          </div>
          <p className="text-xs md:text-sm text-neutral-400 font-medium">
            Stream live WebRTC audio, HD video, and interactive screen-share workshops with verified professionals.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap relative z-10">
          <button
            type="button"
            onClick={() => handleOpenHostModal('free')}
            className="flex items-center gap-2 px-4 py-3 bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs rounded-2xl border border-neutral-700 shadow-lg transition hover:scale-105"
          >
            <Plus className="w-4 h-4 text-emerald-400" />
            <span>Start a Free Space</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenHostModal('paid')}
            className="flex items-center gap-2 px-5 py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-2xl shadow-xl shadow-emerald-500/20 transition hover:scale-105"
          >
            <DollarSign className="w-4 h-4 -mr-1" />
            <span>Host a Paid Masterclass</span>
          </button>
        </div>
      </div>

      {bannerMessage && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{bannerMessage}</span>
        </div>
      )}

      {errorBanner && (
        <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorBanner}</span>
        </div>
      )}

      {/* Active WebRTC / LiveKit Stage */}
      {activeRoom && (
        <ActiveSessionRoom
          session={activeRoom}
          currentUser={currentUser}
          isAuthenticated={isAuthenticated}
          onRequireLogin={onRequireLogin}
          onLeave={() => {
            setActiveRoom(null);
            loadSessions();
          }}
          onSessionEnded={(updated) => {
            setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
            setActiveTab('replays');
            showToast('Live broadcast ended and archived to Replays.');
          }}
          onOpenProfile={onOpenProfile}
          onBookService={onBookService}
        />
      )}

      {/* Discovery Tabs */}
      <div className="flex items-center gap-2 border-b border-neutral-800 pb-3 overflow-x-auto scrollbar-none">
        <button
          type="button"
          onClick={() => setActiveTab('live')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl font-black text-xs transition shrink-0 ${
            activeTab === 'live'
              ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
          <span>Live Now</span>
          <span className="px-1.5 py-0.2 bg-rose-500/20 text-rose-300 rounded text-[10px]">{liveCount}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('upcoming')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl font-bold text-xs transition shrink-0 ${
            activeTab === 'upcoming'
              ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/40'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Upcoming</span>
          <span className="px-1.5 py-0.2 bg-indigo-500/20 text-indigo-300 rounded text-[10px]">{upcomingCount}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('replays')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl font-bold text-xs transition shrink-0 ${
            activeTab === 'replays'
              ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/40'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
          }`}
        >
          <Play className="w-4 h-4" />
          <span>Replays</span>
          <span className="px-1.5 py-0.2 bg-cyan-500/20 text-cyan-300 rounded text-[10px]">{replaysCount}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('my_spaces')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl font-bold text-xs transition shrink-0 ${
            activeTab === 'my_spaces'
              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
          }`}
        >
          <Heart className="w-4 h-4" />
          <span>My Spaces</span>
          <span className="px-1.5 py-0.2 bg-emerald-500/20 text-emerald-300 rounded text-[10px]">{mySpacesCount}</span>
        </button>
      </div>

      {/* Search & Filters */}
      <div className="bg-[#18181b] p-4 rounded-3xl border border-neutral-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search sessions, hosts, or topics (e.g. solar inverter, figma, next.js)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-neutral-900 border border-neutral-700 rounded-xl text-white text-xs placeholder:text-neutral-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-neutral-400 text-xs font-semibold">Sort by:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-xl text-white text-xs focus:outline-none focus:border-emerald-500"
            >
              <option value="starting_soon">Starting Soon</option>
              <option value="most_listeners">Most Listeners</option>
              <option value="top_rated">Top Rated Hosts</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-neutral-800/80">
          {(['All', 'Tech', 'Design', 'Trades', 'Business', 'Career', 'Free', 'Paid'] as SessionCategory[]).map(
            (cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  selectedCategory === cat
                    ? 'bg-emerald-500 text-slate-950 font-black shadow-md'
                    : 'bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800'
                }`}
              >
                {cat === 'Paid' ? '💰 Paid Masterclasses' : cat === 'Free' ? '🎁 Free Sessions' : cat}
              </button>
            )
          )}
        </div>
      </div>

      {/* Sessions Grid */}
      {loading && sessions.length === 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[1, 2].map((i) => (
            <div key={i} className="h-72 bg-[#18181b] rounded-3xl border border-neutral-800 animate-pulse" />
          ))}
        </div>
      ) : filteredSessions.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filteredSessions.map((session) => (
            <SessionCard
              key={session.id}
              session={session}
              currentUser={currentUser}
              onJoinSession={(s) => setActiveRoom(s)}
              onToggleNotify={handleToggleNotify}
              onToggleFollowHost={handleToggleFollowHost}
              onOpenProfile={onOpenProfile}
              onBookService={onBookService}
            />
          ))}
        </div>
      ) : (
        <div className="bg-[#18181b] border border-neutral-800 rounded-3xl p-10 text-center space-y-4 max-w-lg mx-auto">
          <div className="w-14 h-14 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center mx-auto text-neutral-400">
            <Radio className="w-7 h-7 text-neutral-500" />
          </div>
          <div>
            <h3 className="text-base font-black text-white">No sessions found</h3>
            <p className="text-xs text-neutral-400 mt-1">
              {searchQuery
                ? `No sessions match "${searchQuery}". Try a different keyword or category.`
                : activeTab === 'my_spaces'
                  ? "You haven't hosted or bookmarked any sessions yet."
                  : 'No active sessions currently scheduled in this category.'}
            </p>
          </div>

          <div className="pt-2 flex items-center justify-center gap-3">
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-bold rounded-xl"
              >
                Clear Search
              </button>
            )}
            <button
              type="button"
              onClick={() => handleOpenHostModal('free')}
              className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black rounded-xl shadow-md"
            >
              Host the First Session
            </button>
          </div>
        </div>
      )}

      {isHostModalOpen && (
        <HostSessionModal
          currentUser={currentUser}
          initialType={hostModalType}
          onClose={() => setIsHostModalOpen(false)}
          onSubmit={handleCreateSession}
        />
      )}
    </div>
  );
};
