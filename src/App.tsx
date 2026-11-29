import React, { useState, useEffect, useMemo } from 'react';
import { 
  MainView, 
  SouthAfricanProvince, 
  Course, 
  Learnership, 
  YouthService, 
  Mentor, 
  User, 
  Notification,
  LearningResource,
  SocialPost,
  Story,
  StorySlide,
  StorySlideReaction,
  Reel,
  CommunityEvent,
  ChatConversation,
  ExternalCourse
} from './types';
import { 
  initialCourses, 
  initialLearnerships, 
  initialYouthServices, 
  initialMentors, 
  initialLearningResources,
  initialSocialPosts,
  initialStories,
  initialReels,
  initialEvents,
  initialChatConversations
} from './data/mockData';
import { initialExternalCourses } from './data/mockExternalCourses';

import { Sidebar, SocialSidebar } from './components/Sidebar';
import { MyJobsOrdersView } from './components/MyJobsOrdersView';
import { FeedView } from './components/FeedView';
import { ReelsView } from './components/ReelsView';
import { MessagesView } from './components/MessagesView';
import { CreatePostModal } from './components/CreatePostModal';
import { PostJobModal } from './components/PostJobModal';
import { EventMapView } from './components/EventMapView';
import { LiveAudioSpacesView } from './components/LiveAudioSpacesView';
import { EscrowPaymentModal } from './components/EscrowPaymentModal';
import { EventDetailModal } from './components/EventDetailModal';
import { OfflineIndicator } from './components/OfflineIndicator';

import { Header } from './components/Header';
import { HeroBanner } from './components/HeroBanner';
import { CoursesView } from './components/CoursesView';
import { SavedCoursesView } from './components/SavedCoursesView';
import { CourseCard } from './components/CourseCard';
import { CourseDetailModal } from './components/CourseDetailModal';
import { LearnershipCard } from './components/LearnershipCard';
import { ApplyLearnershipModal } from './components/ApplyLearnershipModal';
import { YouthServiceCard } from './components/YouthServiceCard';
import { CreateServiceModal } from './components/CreateServiceModal';
import { MentorCard } from './components/MentorCard';
import { BookMentorModal } from './components/BookMentorModal';
import { AICareerAdvisor } from './components/AICareerAdvisor';
import { ProfileView } from './components/ProfileView';
import { NotificationsView } from './components/NotificationsView';
import { LearningResourcesView } from './components/LearningResourcesView';
import { AddResourceModal } from './components/AddResourceModal';
import { DjangoBackendModal } from './components/DjangoBackendModal';
import { SearchResultsPage } from './pages/SearchResultsPage';
import { Login } from './components/Login';
import { SignUp } from './components/SignUp';
import { DMCAForm } from './components/DMCAForm';
import { CookieConsent } from './components/CookieConsent';
import { LegalModal } from './components/LegalModal';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { apiClient, isUserLoggedIn, clearTokens } from './api/client';
import { logout as apiLogout, mapUserSummaryToUser } from './api/auth';
import { UserSummary } from './api/types';
import {
  fetchNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  submitJobApplication,
} from './api/notifications';
import { useNotificationSocket } from './hooks/useNotificationSocket';

import { 
  GraduationCap, 
  Briefcase, 
  ShoppingBag, 
  Users, 
  Sparkles, 
  Plus, 
  Bookmark, 
  Filter, 
  Search,
  CheckCircle2,
  BookOpen,
  ThumbsUp,
  ExternalLink
} from 'lucide-react';

const normalizeStoriesList = (list: Story[], userName: string, userAvatar: string): Story[] => {
  const map = new Map<string, Story>();

  for (const s of list) {
    const isMe = s.authorName === 'Your Story' || s.authorName.toLowerCase() === userName.toLowerCase();
    const key = isMe ? '__CURRENT_USER__' : s.authorName.trim().toLowerCase();

    const incomingSlides: StorySlide[] = (s.slides && s.slides.length > 0)
      ? s.slides
      : [{ id: s.id || `slide_${Date.now()}`, mediaUrl: s.mediaUrl, createdAt: s.createdAt || 'Just now', caption: '' }];

    if (map.has(key)) {
      const existing = map.get(key)!;
      const existingSlides: StorySlide[] = (existing.slides && existing.slides.length > 0)
        ? existing.slides
        : [{ id: existing.id, mediaUrl: existing.mediaUrl, createdAt: existing.createdAt, caption: '' }];

      const combined: StorySlide[] = [...existingSlides];
      for (const slide of incomingSlides) {
        const existingIdx = combined.findIndex(cs => (cs.id && cs.id === slide.id) || (cs.mediaUrl && cs.mediaUrl === slide.mediaUrl));
        if (existingIdx === -1) {
          combined.push(slide);
        } else {
          // If incoming slide has reactions and existing doesn't, copy over reactions
          if (slide.reactions && (!combined[existingIdx].reactions || combined[existingIdx].reactions?.length === 0)) {
            combined[existingIdx].reactions = slide.reactions;
          }
        }
      }

      map.set(key, {
        ...existing,
        hasUnseen: existing.hasUnseen || s.hasUnseen,
        mediaUrl: incomingSlides[incomingSlides.length - 1]?.mediaUrl || existing.mediaUrl,
        slides: combined
      });
    } else {
      map.set(key, {
        ...s,
        authorName: isMe ? userName : s.authorName,
        authorAvatar: isMe ? userAvatar : s.authorAvatar,
        slides: incomingSlides
      });
    }
  }

  const result: Story[] = [];
  if (map.has('__CURRENT_USER__')) {
    result.push(map.get('__CURRENT_USER__')!);
    map.delete('__CURRENT_USER__');
  }
  for (const story of map.values()) {
    result.push(story);
  }
  return result;
};

const EMPTY_USER: User = {
  id: 'guest',
  username: '',
  name: 'Guest User',
  handle: '',
  email: '',
  avatar: '',
  bio: '',
  location: '',
  country: '',
  province: 'Gauteng',
  verified: false,
  setaVerified: false,
  rating: 0,
  reviewsCount: 0,
  isTopRated: false,
  primarySkill: '',
  title: '',
  hourlyRate: '',
  jobsCompleted: 0,
  yearsOfExperience: '',
  responseTime: '',
  availability: 'Available Now',
  role: 'youth',
  skills: [],
  educationLevel: '',
  badge: '',
  enrolledCourseIds: [],
  savedExternalCourseIds: [],
  savedLearnershipIds: [],
  savedServiceIds: [],
  savedResourceIds: [],
  certificatesCount: 0
};

function AppContent() {
  const { user: authUser, isAuthenticated: authIsAuthenticated } = useAuth();

  // Navigation State (default to social media feed or search based on URL)
  const [currentView, setCurrentView] = useState<MainView>(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      const search = window.location.search;
      if (path.includes('/search') || search.includes('q=') || search.includes('category=')) {
        return 'search';
      }
      if (path.includes('/reels')) {
        return 'reels';
      }
    }
    return 'feed';
  });

  const [viewedProfileUser, setViewedProfileUser] = useState<User | null>(null);
  const [selectedProvince, setSelectedProvince] = useState<SouthAfricanProvince>('All South Africa');

  // Persistence State
  const [user, setUser] = useState<User>(() => {
    if (typeof window === 'undefined' || !isUserLoggedIn()) return EMPTY_USER;
    const saved = sessionStorage.getItem('skillhub_user') || localStorage.getItem('skillhub_user');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          if ('full_name' in parsed || 'hourly_rate' in parsed || 'jobs_completed' in parsed) {
            return mapUserSummaryToUser(parsed as UserSummary);
          }
          return { ...EMPTY_USER, ...parsed };
        }
      } catch (e) { console.error(e); }
    }
    return EMPTY_USER;
  });

  const handleOpenUserProfile = (targetUser?: Partial<User> | null) => {
    if (!targetUser || targetUser.id === user.id || targetUser.name === user.name) {
      setViewedProfileUser(null);
    } else {
      const fullUser: User = {
        id: targetUser.id || `user_${Date.now()}`,
        name: targetUser.name || 'SkillHub Member',
        handle: targetUser.handle || `@${(targetUser.name || 'member').toLowerCase().replace(/\s+/g, '_')}`,
        avatar: targetUser.avatar || '',
        bio: targetUser.bio || '',
        location: targetUser.location || '',
        country: targetUser.country || '',
        city: targetUser.city,
        province: targetUser.province || 'Gauteng',
        verified: Boolean(targetUser.verified ?? false),
        setaVerified: Boolean(targetUser.setaVerified ?? false),
        rating: typeof targetUser.rating === 'number' ? targetUser.rating : 0,
        reviewsCount: typeof targetUser.reviewsCount === 'number' ? targetUser.reviewsCount : 0,
        isTopRated: Boolean(targetUser.isTopRated ?? false),
        primarySkill: targetUser.primarySkill || targetUser.title || '',
        title: targetUser.title || '',
        hourlyRate: targetUser.hourlyRate || '',
        jobsCompleted: typeof targetUser.jobsCompleted === 'number' ? targetUser.jobsCompleted : 0,
        yearsOfExperience: targetUser.yearsOfExperience || '',
        responseTime: targetUser.responseTime || '',
        availability: targetUser.availability || 'Available Now',
        role: targetUser.role || 'youth',
        skills: Array.isArray(targetUser.skills) ? targetUser.skills : [],
        educationLevel: targetUser.educationLevel || '',
        enrolledCourseIds: [],
        savedLearnershipIds: [],
        savedServiceIds: [],
        savedResourceIds: [],
        certificatesCount: typeof targetUser.certificatesCount === 'number' ? targetUser.certificatesCount : 0,
        badge: targetUser.badge || ''
      };
      setViewedProfileUser(fullUser);
    }
    setCurrentView('profile');
  };
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const [socialPosts, setSocialPosts] = useState<SocialPost[]>(() => {
    const saved = localStorage.getItem('skillhub_posts');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return initialSocialPosts;
  });

  const [stories, setStories] = useState<Story[]>(() => {
    const saved = localStorage.getItem('skillhub_stories');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return normalizeStoriesList(parsed, user.name, user.avatar);
        }
      } catch (e) { console.error(e); }
    }
    return normalizeStoriesList(initialStories, user.name, user.avatar);
  });

  const [reels, setReels] = useState<Reel[]>(() => {
    const saved = localStorage.getItem('skillhub_reels');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      } catch (e) {
        console.error(e);
      }
    }
    return initialReels;
  });

  const [events, setEvents] = useState<CommunityEvent[]>(() => {
    const saved = localStorage.getItem('skillhub_events');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return initialEvents;
  });

  const [chatConversations, setChatConversations] = useState<ChatConversation[]>(() => {
    const saved = localStorage.getItem('skillhub_chats');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return initialChatConversations;
  });

  const [courses, setCourses] = useState<Course[]>(() => {
    const saved = localStorage.getItem('skillhub_courses');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return initialCourses;
  });

  const [externalCourses, setExternalCourses] = useState<ExternalCourse[]>(() => {
    const saved = localStorage.getItem('skillhub_external_courses');
    if (saved) {
      try { 
        const parsed: ExternalCourse[] = JSON.parse(saved);
        const existingIds = new Set(parsed.map(c => c.id));
        const missing = initialExternalCourses.filter(c => !existingIds.has(c.id));
        return [...missing, ...parsed];
      } catch (e) { 
        console.error(e); 
      }
    }
    return initialExternalCourses;
  });

  const [savedCourseIds, setSavedCourseIds] = useState<string[]>(() => {
    const saved = localStorage.getItem('skillhub_saved_course_ids');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return ['ext_crs_1', 'ext_crs_2'];
  });

  const [learnerships, setLearnerships] = useState<Learnership[]>(() => {
    const saved = localStorage.getItem('skillhub_learnerships');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return initialLearnerships;
  });

  const [services, setServices] = useState<YouthService[]>(() => {
    const saved = localStorage.getItem('skillhub_services');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return initialYouthServices;
  });

  const [mentors, setMentors] = useState<Mentor[]>(() => {
    const saved = localStorage.getItem('skillhub_mentors');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return initialMentors;
  });

  const [resources, setResources] = useState<LearningResource[]>(() => {
    const saved = localStorage.getItem('skillhub_resources');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return initialLearningResources;
  });

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [liveNotificationToast, setLiveNotificationToast] = useState<Notification | null>(null);

  const [savedPostIds, setSavedPostIds] = useState<string[]>(() => {
    const saved = localStorage.getItem('skillhub_saved_post_ids');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return ['post_1'];
  });

  useEffect(() => {
    localStorage.setItem('skillhub_saved_post_ids', JSON.stringify(savedPostIds));
  }, [savedPostIds]);

  // Modal Control States
  const [selectedCourseModal, setSelectedCourseModal] = useState<Course | null>(null);
  const [applyLearnershipModal, setApplyLearnershipModal] = useState<Learnership | null>(null);
  const [isCreateServiceOpen, setIsCreateServiceOpen] = useState<boolean>(false);
  const [bookMentorModal, setBookMentorModal] = useState<Mentor | null>(null);
  const [isAddResourceOpen, setIsAddResourceOpen] = useState<boolean>(false);
  const [isCreatePostModalOpen, setIsCreatePostModalOpen] = useState<boolean>(false);
  const [isPostJobModalOpen, setIsPostJobModalOpen] = useState<boolean>(false);
  const [postJobTargetPro, setPostJobTargetPro] = useState<{ id: string; name: string; title?: string } | null>(null);
  const [jobsRefreshTick, setJobsRefreshTick] = useState<number>(0);
  const [escrowServiceModal, setEscrowServiceModal] = useState<YouthService | null>(null);
  const [selectedEventModal, setSelectedEventModal] = useState<CommunityEvent | null>(null);
  const [activeChatParticipantName, setActiveChatParticipantName] = useState<string>('');
  const [isDjangoBackendOpen, setIsDjangoBackendOpen] = useState<boolean>(false);

  // Authentication & SimpleJWT Session State
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => isUserLoggedIn() || authIsAuthenticated);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [isSignUpModalOpen, setIsSignUpModalOpen] = useState<boolean>(false);
  const [isDMCAOpen, setIsDMCAOpen] = useState<boolean>(false);
  const [activeLegalModal, setActiveLegalModal] = useState<'terms' | 'privacy' | 'community-guidelines' | null>(null);

  useEffect(() => {
    setIsAuthenticated(authIsAuthenticated || isUserLoggedIn());
  }, [authIsAuthenticated]);

  useEffect(() => {
    if (authUser) {
      setUser(prev => {
        const sameUser = String(prev.id) === String(authUser.id);
        return mapUserSummaryToUser(authUser, sameUser ? prev : undefined);
      });
    } else if (!authIsAuthenticated && !isUserLoggedIn()) {
      setUser(EMPTY_USER);
    }
  }, [authUser, authIsAuthenticated]);

  const syncNotificationsFromServer = React.useCallback(async () => {
    if (!isUserLoggedIn()) {
      setNotifications([]);
      return;
    }
    try {
      const { notifications: serverList } = await fetchNotifications();
      setNotifications(serverList);
    } catch (err) {
      console.warn('Unable to sync notifications:', err);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      syncNotificationsFromServer();
    } else {
      setNotifications([]);
      setLiveNotificationToast(null);
    }
  }, [isAuthenticated, authUser?.id, syncNotificationsFromServer]);

  useNotificationSocket({
    enabled: isAuthenticated,
    onSyncRequired: syncNotificationsFromServer,
    onNotificationReceived: (incoming) => {
      setNotifications(prev => {
        if (prev.some(n => n.id === incoming.id)) {
          return prev;
        }
        return [incoming, ...prev];
      });
      setLiveNotificationToast(incoming);
    },
    onReadSync: (notificationId, markAll) => {
      setNotifications(prev =>
        prev.map(n => {
          if (markAll || (notificationId && n.id === notificationId)) {
            return { ...n, read: true };
          }
          return n;
        })
      );
    },
  });

  useEffect(() => {
    if (!liveNotificationToast) return;
    const timer = setTimeout(() => {
      setLiveNotificationToast(null);
    }, 5500);
    return () => clearTimeout(timer);
  }, [liveNotificationToast]);

  useEffect(() => {
    const handleAuthLogout = () => {
      setIsAuthenticated(false);
      setUser(EMPTY_USER);
      setNotifications([]);
      setLiveNotificationToast(null);
    };
    window.addEventListener('auth:logout', handleAuthLogout);
    return () => window.removeEventListener('auth:logout', handleAuthLogout);
  }, []);

  const handleLoginSuccess = (userSummary?: UserSummary) => {
    setIsAuthenticated(true);
    setIsLoginModalOpen(false);
    setIsSignUpModalOpen(false);
    if (userSummary) {
      setUser(mapUserSummaryToUser(userSummary));
    }
  };

  const handleLogout = async () => {
    try {
      await apiLogout();
    } catch (err) {
      console.warn('API logout notice:', err);
    }
    clearTokens();
    setIsAuthenticated(false);
    setUser(EMPTY_USER);
    setNotifications([]);
    setLiveNotificationToast(null);
  };

  // Auto-filtering of concluded events
  const activeEvents = useMemo(() => {
    const now = Date.now();
    return events.filter(evt => {
      if (evt.isConcluded) return false;
      if (evt.concludedDateISO) {
        const concludedTime = new Date(evt.concludedDateISO).getTime();
        if (!isNaN(concludedTime) && concludedTime < now) return false;
      }
      return true;
    });
  }, [events]);

  // Social Handlers
  const handleToggleBookmarkPost = (postId: string) => {
    setSavedPostIds(prev =>
      prev.includes(postId) ? prev.filter(id => id !== postId) : [...prev, postId]
    );
    setSocialPosts(prev => prev.map(p => {
      if (p.id === postId) {
        return { ...p, isBookmarked: !p.isBookmarked };
      }
      return p;
    }));
  };

  const handleDeletePost = (postId: string) => {
    setSocialPosts(prev => prev.filter(p => p.id !== postId));
    setSavedPostIds(prev => prev.filter(id => id !== postId));
  };

  const handleDeleteService = (serviceId: string) => {
    setServices(prev => prev.filter(s => s.id !== serviceId));
  };

  const handleRSVPEvent = (eventId: string) => {
    setEvents(prev => prev.map(evt => {
      if (evt.id === eventId) {
        const isAttending = !evt.isAttending;
        return {
          ...evt,
          isAttending,
          attendeesCount: isAttending ? evt.attendeesCount + 1 : Math.max(0, evt.attendeesCount - 1)
        };
      }
      return evt;
    }));
  };

  // Safe LocalStorage Helper to prevent QuotaExceededError crashes with video/media files
  const safeSetLocalStorageItem = (key: string, value: any) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.warn(`[LocalStorage] Quota warning when saving ${key}:`, err);
      try {
        if (Array.isArray(value)) {
          const sanitized = value.map(item => {
            if (item && typeof item === 'object') {
              const newItem = { ...item };
              if (typeof newItem.mediaUrl === 'string' && newItem.mediaUrl.length > 100000) {
                newItem.mediaUrl = newItem.mediaUrl.startsWith('data:video')
                  ? 'https://assets.mixkit.co/videos/preview/mixkit-software-developer-working-on-code-41315-large.mp4'
                  : 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&auto=format&fit=crop&q=80';
              }
              if (typeof newItem.videoUrl === 'string' && newItem.videoUrl.length > 100000) {
                newItem.videoUrl = '';
              }
              if (Array.isArray(newItem.slides)) {
                newItem.slides = newItem.slides.map((sl: any) => {
                  if (sl && typeof sl === 'object' && typeof sl.mediaUrl === 'string' && sl.mediaUrl.length > 100000) {
                    return {
                      ...sl,
                      mediaUrl: sl.mediaUrl.startsWith('data:video')
                        ? 'https://assets.mixkit.co/videos/preview/mixkit-software-developer-working-on-code-41315-large.mp4'
                        : 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800&auto=format&fit=crop&q=80'
                    };
                  }
                  return sl;
                });
              }
              return newItem;
            }
            return item;
          });
          localStorage.setItem(key, JSON.stringify(sanitized));
        }
      } catch (fallbackErr) {
        console.error(`[LocalStorage] Fallback save failed for ${key}:`, fallbackErr);
      }
    }
  };

  // Persist client-only preferences without clobbering AuthContext's UserSummary in skillhub_user
  useEffect(() => {
    if (user && user.id && user.id !== 'guest') {
      safeSetLocalStorageItem(`skillhub_user_prefs_${user.id}`, {
        enrolledCourseIds: user.enrolledCourseIds,
        savedExternalCourseIds: user.savedExternalCourseIds,
        savedLearnershipIds: user.savedLearnershipIds,
        savedServiceIds: user.savedServiceIds,
        savedResourceIds: user.savedResourceIds,
        certificatesCount: user.certificatesCount,
      });
    }
  }, [user]);

  useEffect(() => {
    safeSetLocalStorageItem('skillhub_posts', socialPosts);
  }, [socialPosts]);

  useEffect(() => {
    safeSetLocalStorageItem('skillhub_stories', stories);
  }, [stories]);

  useEffect(() => {
    safeSetLocalStorageItem('skillhub_chats', chatConversations);
  }, [chatConversations]);

  useEffect(() => {
    safeSetLocalStorageItem('skillhub_events', events);
  }, [events]);

  useEffect(() => {
    safeSetLocalStorageItem('skillhub_services', services);
  }, [services]);

  useEffect(() => {
    safeSetLocalStorageItem('skillhub_resources', resources);
  }, [resources]);

  useEffect(() => {
    safeSetLocalStorageItem('skillhub_reels', reels);
  }, [reels]);

  useEffect(() => {
    safeSetLocalStorageItem('skillhub_external_courses', externalCourses);
  }, [externalCourses]);

  useEffect(() => {
    safeSetLocalStorageItem('skillhub_saved_course_ids', savedCourseIds);
  }, [savedCourseIds]);

  // Social Handlers
  const handleAddReel = (newReel: Reel) => {
    setReels(prev => [newReel, ...prev]);
  };

  const handleDeleteReel = (reelId: string) => {
    setReels(prev => prev.filter(r => r.id !== reelId));
  };

  const handleLikePost = (postId: string) => {
    setSocialPosts(prev => prev.map(post => {
      if (post.id === postId) {
        const isLiked = !post.isLiked;
        return {
          ...post,
          isLiked,
          likesCount: isLiked ? post.likesCount + 1 : post.likesCount - 1
        };
      }
      return post;
    }));
  };

  const handleAddSocialPost = (newPost: SocialPost) => {
    setSocialPosts(prev => [newPost, ...prev]);
  };

  const handleAddStory = (newStory: Story) => {
    setStories(prev => {
      const isCurrentUser = newStory.authorName === 'Your Story' || newStory.authorName.toLowerCase() === user.name.toLowerCase();
      const targetKey = isCurrentUser ? user.name.toLowerCase() : newStory.authorName.trim().toLowerCase();

      const incomingSlide: StorySlide = (newStory.slides && newStory.slides.length > 0)
        ? newStory.slides[0]
        : {
            id: `slide_${Date.now()}`,
            mediaUrl: newStory.mediaUrl,
            createdAt: 'Just now',
            caption: ''
          };

      const existingIndex = prev.findIndex(s => {
        if (isCurrentUser) {
          return s.authorName === 'Your Story' || s.authorName.toLowerCase() === user.name.toLowerCase();
        }
        return s.authorName.trim().toLowerCase() === targetKey;
      });

      if (existingIndex >= 0) {
        const existing = prev[existingIndex];
        const existingSlides: StorySlide[] = (existing.slides && existing.slides.length > 0)
          ? existing.slides
          : [{ id: existing.id, mediaUrl: existing.mediaUrl, createdAt: existing.createdAt }];

        const updatedStory: Story = {
          ...existing,
          authorName: isCurrentUser ? user.name : existing.authorName,
          authorAvatar: isCurrentUser ? user.avatar : existing.authorAvatar,
          mediaUrl: incomingSlide.mediaUrl,
          createdAt: 'Just now',
          hasUnseen: true,
          slides: [...existingSlides, incomingSlide]
        };

        const copy = [...prev];
        copy[existingIndex] = updatedStory;
        return copy;
      } else {
        const createdStory: Story = {
          ...newStory,
          id: `story_${Date.now()}`,
          authorName: isCurrentUser ? user.name : newStory.authorName,
          authorAvatar: isCurrentUser ? user.avatar : newStory.authorAvatar,
          mediaUrl: incomingSlide.mediaUrl,
          createdAt: 'Just now',
          hasUnseen: true,
          slides: [incomingSlide]
        };
        return isCurrentUser ? [createdStory, ...prev] : [...prev, createdStory];
      }
    });
  };

  const handleDeleteStorySlide = (storyId: string, slideId: string) => {
    setStories(prev => {
      const updated = prev.map(story => {
        if (story.id === storyId || story.authorName === user.name || story.authorName === 'Your Story') {
          const currentSlides = story.slides || [{ id: story.id, mediaUrl: story.mediaUrl, createdAt: story.createdAt }];
          const filteredSlides = currentSlides.filter(s => s.id !== slideId);
          if (filteredSlides.length === 0) {
            return null;
          }
          return {
            ...story,
            mediaUrl: filteredSlides[filteredSlides.length - 1].mediaUrl,
            slides: filteredSlides
          };
        }
        return story;
      }).filter((s): s is Story => s !== null);
      return updated;
    });
  };

  const handleReactToStorySlide = (storyId: string, slideId: string, emoji: string) => {
    setStories(prev => {
      return prev.map(story => {
        const isTarget = story.id === storyId ||
          (storyId === 'story_me' && (story.authorName === 'Your Story' || story.authorName.toLowerCase() === user.name.toLowerCase()));

        if (isTarget) {
          const currentSlides = story.slides && story.slides.length > 0
            ? story.slides
            : [{ id: story.id, mediaUrl: story.mediaUrl, createdAt: story.createdAt }];

          const updatedSlides = currentSlides.map(slide => {
            if (slide.id === slideId || (!slide.id && slide.mediaUrl === story.mediaUrl)) {
              const currentReactions = slide.reactions || [];
              const newReaction: StorySlideReaction = {
                id: `react_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                emoji,
                userId: user.id,
                userName: user.name,
                userAvatar: user.avatar,
                createdAt: 'Just now'
              };
              return {
                ...slide,
                reactions: [...currentReactions, newReaction]
              };
            }
            return slide;
          });

          return {
            ...story,
            slides: updatedSlides
          };
        }
        return story;
      });
    });
  };

  const handleAddEvent = (newEvent: CommunityEvent) => {
    setEvents(prev => [newEvent, ...prev]);
  };

  const handleOpenDirectChat = (participantName: string) => {
    setActiveChatParticipantName(participantName);
    setChatConversations(prev => {
      const exists = prev.some(c => c.participantName.toLowerCase() === participantName.toLowerCase());
      if (!exists) {
        const id = `chat_${participantName.toLowerCase().replace(/\s+/g, '_')}`;
        const newChat: ChatConversation = {
          id,
          participantId: id,
          participantName,
          participantHandle: `@${participantName.toLowerCase().replace(/\s+/g, '_')}`,
          participantAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
          online: true,
          lastMessage: 'Conversation started',
          lastMessageTime: 'Just now',
          unreadCount: 0,
          messages: []
        };
        return [newChat, ...prev];
      }
      return prev;
    });
    setCurrentView('messages');
  };

  const handleSendMessage = (conversationId: string, text: string) => {
    const userMsg = {
      id: `msg_${Date.now()}`,
      senderId: user.id,
      senderName: user.name,
      senderAvatar: user.avatar,
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isMe: true
    };

    setChatConversations(prev => {
      const exists = prev.some(chat => chat.id === conversationId);
      if (!exists) {
        const newChat: ChatConversation = {
          id: conversationId,
          participantId: conversationId,
          participantName: conversationId.replace('chat_', '').replace(/_/g, ' '),
          participantHandle: `@${conversationId.replace('chat_', '').toLowerCase()}`,
          participantAvatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80',
          online: true,
          lastMessage: text,
          lastMessageTime: 'Just now',
          unreadCount: 0,
          messages: [userMsg]
        };
        return [newChat, ...prev];
      }
      return prev.map(chat => {
        if (chat.id === conversationId) {
          return {
            ...chat,
            lastMessage: text,
            lastMessageTime: 'Just now',
            messages: [...chat.messages, userMsg]
          };
        }
        return chat;
      });
    });

    // Auto-reply simulation
    setTimeout(() => {
      const replies = [
        "Thanks for reaching out! I'm reviewing the details right now.",
        "That sounds like a fantastic opportunity. Let's schedule a call!",
        "Got it! I'll send over the project specifications in a bit."
      ];
      const randomReply = replies[Math.floor(Math.random() * replies.length)];

      const replyMsg = {
        id: `reply_${Date.now()}`,
        senderId: conversationId,
        senderName: conversationId.replace('chat_', '').replace(/_/g, ' '),
        senderAvatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80',
        text: randomReply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isMe: false
      };

      setChatConversations(prev => prev.map(chat => {
        if (chat.id === conversationId) {
          return {
            ...chat,
            lastMessage: randomReply,
            lastMessageTime: 'Just now',
            messages: [...chat.messages, replyMsg]
          };
        }
        return chat;
      }));
    }, 1200);
  };

  // Other Platform Handlers
  const handleEnrollCourse = (courseId: string) => {
    if (user.enrolledCourseIds.includes(courseId)) return;
    setUser(prev => ({ ...prev, enrolledCourseIds: [...prev.enrolledCourseIds, courseId] }));
    const newNotif: Notification = {
      id: `notif_${Date.now()}`,
      type: 'course',
      title: 'Course Enrolled Successfully',
      message: 'You have enrolled in the SETA accredited bootcamp. Check your profile to start lessons.',
      timestamp: 'Just now',
      read: false
    };
    setNotifications(prev => [newNotif, ...prev]);
  };

  const handleToggleSaveCourse = (courseId: string) => {
    setSavedCourseIds(prev => 
      prev.includes(courseId) ? prev.filter(id => id !== courseId) : [...prev, courseId]
    );
  };

  const handleAddExternalCourse = (newCourseData: Partial<ExternalCourse>) => {
    const newCourse: ExternalCourse = {
      id: `ext_crs_${Date.now()}`,
      title: newCourseData.title || 'Untitled Course',
      provider_name: newCourseData.provider_name || 'Independent Provider',
      provider_logo_url: newCourseData.provider_logo_url || '',
      external_url: newCourseData.external_url || '#',
      description: newCourseData.description || '',
      category: newCourseData.category || 'Coding',
      skill_tags: newCourseData.skill_tags || ['General'],
      course_type: newCourseData.course_type || 'course',
      price_type: newCourseData.price_type || 'free',
      price_amount: newCourseData.price_amount,
      duration: newCourseData.duration || 'Flexible',
      level: newCourseData.level || 'beginner',
      language: newCourseData.language || 'English',
      region: newCourseData.region || 'Global',
      rating: 5.0,
      reviews_count: 1,
      enrolled_count: 1,
      submitted_by: user.id,
      submitted_by_name: user.name,
      is_approved: false,
      banner_image_url: newCourseData.banner_image_url || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=80',
      created_at: new Date().toISOString(),
    };
    setExternalCourses(prev => [newCourse, ...prev]);

    const notif: Notification = {
      id: `notif_${Date.now()}`,
      type: 'course',
      title: 'Course Submitted for Review',
      message: `"${newCourse.title}" was submitted to the discovery catalog and is awaiting moderator verification.`,
      timestamp: 'Just now',
      read: false
    };
    setNotifications(prev => [notif, ...prev]);
  };

  const handleToggleBookmarkLearnership = (learnershipId: string) => {
    setUser(prev => {
      const exists = prev.savedLearnershipIds.includes(learnershipId);
      return {
        ...prev,
        savedLearnershipIds: exists
          ? prev.savedLearnershipIds.filter(id => id !== learnershipId)
          : [...prev.savedLearnershipIds, learnershipId]
      };
    });
  };

  const handleToggleUpvoteResource = (resourceId: string) => {
    setResources(prev => prev.map(res => {
      if (res.id === resourceId) {
        const isUpvoted = !res.isUpvoted;
        return {
          ...res,
          isUpvoted,
          upvotes: isUpvoted ? res.upvotes + 1 : res.upvotes - 1
        };
      }
      return res;
    }));
  };

  const handleToggleBookmarkResource = (resourceId: string) => {
    setResources(prev => prev.map(res => {
      if (res.id === resourceId) {
        return { ...res, isBookmarked: !res.isBookmarked };
      }
      return res;
    }));
  };

  const handleAddResource = (newResource: LearningResource) => {
    setResources(prev => [newResource, ...prev]);
  };

  const handleSubmitLearnershipApp = async (learnershipId: string) => {
    const matched = learnerships.find(l => l.id === learnershipId);
    const titleLabel = matched ? `${matched.title} (${matched.company})` : 'SETA Learnership';

    if (isAuthenticated) {
      try {
        await submitJobApplication({
          opportunity_id: learnershipId,
          opportunity_title: titleLabel,
          cover_note: `Applied via SkillHub ZA for ${titleLabel}`,
        });
        await syncNotificationsFromServer();
      } catch (err) {
        console.warn('Learnership application API notice:', err);
      }
    } else {
      const notif: Notification = {
        id: `notif_${Date.now()}`,
        type: 'learnership',
        title: 'Learnership Application Submitted',
        message: 'Your CV & Matric certificate have been transmitted to the SETA employer desk.',
        timestamp: 'Just now',
        read: false,
        actionUrl: 'learnerships',
      };
      setNotifications(prev => [notif, ...prev]);
    }
    setApplyLearnershipModal(null);
  };

  const handleCreateService = (newService: YouthService) => {
    setServices(prev => [newService, ...prev]);
    setIsCreateServiceOpen(false);
    if (isUserLoggedIn()) {
      apiClient
        .post('/services/', {
          title: newService.title,
          description: newService.description,
          price: newService.priceZar,
          price_unit: newService.priceUnit,
          category: newService.category,
          phone: newService.phone,
          deliverables: newService.deliverables,
          location_name: newService.locationName || newService.providerLocation,
          latitude: newService.latitude,
          longitude: newService.longitude,
        })
        .catch(() => {});
    }
  };

  const handleContactWhatsApp = (service: YouthService) => {
    handleOpenDirectChat(service.providerName);
  };

  const handleConfirmMentorBooking = (mentorId: string, slot: string) => {
    const matchedMentor = mentors.find(m => m.id === mentorId);
    const notif: Notification = {
      id: `notif_${Date.now()}`,
      type: 'mentor',
      title: 'Mentor Session Confirmed',
      message: `Your session with ${matchedMentor?.name || 'your mentor'} is booked for ${slot}.`,
      timestamp: 'Just now',
      read: false,
      actionUrl: 'mentors',
    };
    setNotifications(prev => [notif, ...prev]);
    setLiveNotificationToast(notif);
    setBookMentorModal(null);
  };

  const handleMarkNotificationRead = async (notificationId: string) => {
    setNotifications(prev =>
      prev.map(n => (n.id === notificationId ? { ...n, read: true } : n))
    );
    if (isAuthenticated) {
      try {
        await markNotificationRead(notificationId);
      } catch (err) {
        console.warn('Failed to mark notification read:', err);
      }
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    if (isAuthenticated) {
      try {
        await markAllNotificationsRead();
      } catch (err) {
        console.warn('Failed to mark all notifications read:', err);
      }
    }
  };

  const handleDeleteNotification = async (notificationId: string) => {
    setNotifications(prev => prev.filter(n => n.id !== notificationId));
    if (isAuthenticated) {
      try {
        await deleteNotification(notificationId);
      } catch (err) {
        console.warn('Failed to delete notification:', err);
      }
    }
  };

  // Filtered views
  const filteredCourses = useMemo(() => {
    return courses.filter(c => {
      const matchSearch = !searchQuery.trim() || 
        c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchCat = selectedCategory === 'all' || c.category === selectedCategory;
      return matchSearch && matchCat;
    });
  }, [courses, searchQuery, selectedCategory]);

  const filteredLearnerships = useMemo(() => {
    return learnerships.filter(l => {
      const matchSearch = !searchQuery.trim() ||
        l.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.company.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.skillsGained.some(s => s.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchProvince = selectedProvince === 'All South Africa' || l.province === selectedProvince;
      return matchSearch && matchProvince;
    });
  }, [learnerships, searchQuery, selectedProvince]);

  const filteredServices = useMemo(() => {
    return services.filter(s => {
      const matchSearch = !searchQuery.trim() ||
        s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.providerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.description.toLowerCase().includes(searchQuery.toLowerCase());

      const matchProvince = selectedProvince === 'All South Africa' || s.providerProvince === selectedProvince;
      return matchSearch && matchProvince;
    });
  }, [services, searchQuery, selectedProvince]);

  const unreadNotifCount = notifications.filter(n => !n.read).length;
  const unreadMessagesCount = useMemo(
    () => chatConversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0),
    [chatConversations]
  );

  return (
    <div className="min-h-screen bg-[#121212] text-slate-100 flex">
      
      {/* Left Social Navigation Sidebar */}
      <Sidebar
        currentView={currentView}
        onSelectView={(v) => {
          if (v === 'profile') setViewedProfileUser(null);
          setCurrentView(v);
        }}
        currentUser={user}
        userRole={user.role}
        unreadMessagesCount={unreadMessagesCount}
        unreadNotifsCount={unreadNotifCount}
        onOpenCreate={() => setIsCreatePostModalOpen(true)}
        isAuthenticated={isAuthenticated}
        onOpenLogin={() => setIsLoginModalOpen(true)}
        onOpenSignUp={() => setIsSignUpModalOpen(true)}
        onPostJob={() => {
          setPostJobTargetPro(null);
          setIsPostJobModalOpen(true);
        }}
        onLogout={handleLogout}
        onOpenLegalDoc={(type) => setActiveLegalModal(type)}
      />

      {/* Main View Area offset by slim sidebar rail */}
      <div className={`flex-1 ml-[72px] min-h-screen ${currentView === 'messages' ? 'pb-2' : 'pb-16'}`}>
        
        {/* Main Content View Switch */}
        <main className={`max-w-7xl mx-auto px-2 sm:px-4 lg:px-8 ${currentView === 'messages' ? 'pt-1.5 sm:pt-2' : 'pt-3 sm:pt-4'}`}>
          
          {/* Feed View */}
          {(currentView === 'feed' || currentView === 'home') && (
            <FeedView
              posts={socialPosts.map(p => ({ ...p, isBookmarked: savedPostIds.includes(p.id) }))}
              stories={stories}
              events={activeEvents}
              currentUser={user}
              onLikePost={handleLikePost}
              onAddPost={handleAddSocialPost}
              onAddStory={handleAddStory}
              onDeleteStorySlide={handleDeleteStorySlide}
              onReactToStorySlide={handleReactToStorySlide}
              onToggleBookmarkPost={handleToggleBookmarkPost}
              onDeletePost={handleDeletePost}
              onOpenDirectChat={handleOpenDirectChat}
              onSelectView={setCurrentView}
              onOpenCreateEvent={() => setIsCreatePostModalOpen(true)}
              onSelectEvent={setSelectedEventModal}
              onOpenProfile={handleOpenUserProfile}
              onOpenDjangoBackend={() => setIsDjangoBackendOpen(true)}
              isAuthenticated={isAuthenticated}
              onOpenLogin={() => setIsLoginModalOpen(true)}
              onOpenSignUp={() => setIsSignUpModalOpen(true)}
              onPostJob={(target) => {
                setPostJobTargetPro(target || null);
                setIsPostJobModalOpen(true);
              }}
            />
          )}

          {/* Search & Discovery Results Page */}
          {currentView === 'search' && (
            <SearchResultsPage
              initialQuery={searchQuery}
              initialCategory={selectedCategory === 'all' ? '' : selectedCategory}
              initialLocation={selectedProvince === 'All South Africa' ? 'all' : selectedProvince}
              onOpenProfile={handleOpenUserProfile}
              onOpenDirectChat={handleOpenDirectChat}
              onHirePro={(item) => {
                if (item && item.price) {
                  const numeric = parseInt(String(item.price).replace(/[^0-9]/g, ''), 10) || 500;
                  setEscrowServiceModal({
                    id: item.id || `serv_${Date.now()}`,
                    title: item.title,
                    providerName: 'SkillHub Verified Pro',
                    providerId: item.userId || 'usr_pro',
                    providerProvince: 'Gauteng',
                    category: 'digital',
                    priceZar: numeric,
                    priceUnit: 'project milestone',
                    description: item.description || ''
                  } as any);
                } else if (item && item.name) {
                  handleOpenDirectChat(item.name);
                }
              }}
              onNavigateHome={() => {
                if (typeof window !== 'undefined') {
                  window.history.pushState({}, '', '/');
                }
                setCurrentView('feed');
              }}
            />
          )}

          {/* Reels / Short-form Video Showcase */}
          {currentView === 'reels' && (
            <ReelsView
              reels={reels}
              currentUser={user}
              conversations={chatConversations}
              onOpenDirectChat={handleOpenDirectChat}
              onAddReel={handleAddReel}
              onAddSocialPost={handleAddSocialPost}
              onSendMessage={handleSendMessage}
              onNavigateView={setCurrentView}
              onOpenProfile={(u) => {
                if (u && u.name) {
                  handleOpenUserProfile(u);
                }
              }}
              onHirePro={(creator) => {
                if (creator && creator.name) {
                  handleOpenDirectChat(creator.name);
                }
              }}
              onDeleteReel={handleDeleteReel}
            />
          )}

          {/* Interactive Map View */}
          {currentView === 'map' && (
            <EventMapView
              events={activeEvents}
              services={services}
              currentUser={isAuthenticated ? user : undefined}
              onUpdateUser={(updatedUser) => setUser(updatedUser)}
              onSelectEvent={setSelectedEventModal}
              onSelectService={(svc) => setEscrowServiceModal(svc)}
              onOpenProfile={(username) => handleOpenUserProfile({ name: username, username })}
            />
          )}

          {/* Live Audio Spaces View */}
          {currentView === 'audio_spaces' && (
            <LiveAudioSpacesView
              currentUser={user}
              mentors={mentors}
              isAuthenticated={isAuthenticated}
              onRequireLogin={() => setIsLoginModalOpen(true)}
              onOpenProfile={handleOpenUserProfile}
              onBookService={(serviceId) => {
                const svc = services.find(s => s.id === serviceId);
                if (svc) {
                  setEscrowServiceModal(svc);
                } else {
                  setCurrentView('services');
                }
              }}
            />
          )}

          {/* Messages View */}
          {currentView === 'messages' && (
            <MessagesView
              conversations={chatConversations}
              currentUser={user}
              onSendMessage={handleSendMessage}
              activeChatParticipantName={activeChatParticipantName}
              onOpenProfile={handleOpenUserProfile}
              services={services}
              onBookService={(serviceId) => {
                const svc = services.find(s => s.id === serviceId);
                if (svc) {
                  setEscrowServiceModal(svc);
                } else {
                  setCurrentView('services');
                }
              }}
            />
          )}

          {/* Discover Courses & Bootcamps Worldwide */}
          {currentView === 'courses' && (
            <CoursesView
              courses={externalCourses}
              savedCourseIds={savedCourseIds}
              onToggleSaveCourse={handleToggleSaveCourse}
              onAddCourse={handleAddExternalCourse}
              onViewSavedCourses={() => setCurrentView('saved_courses')}
              currentUserName={user.name}
            />
          )}

          {/* Dedicated Saved Courses Wishlist View */}
          {currentView === 'saved_courses' && (
            <SavedCoursesView
              savedCourses={externalCourses.filter(c => savedCourseIds.includes(c.id))}
              onRemoveFromSaved={handleToggleSaveCourse}
              onNavigateToDiscovery={() => setCurrentView('courses')}
            />
          )}

          {/* Learnerships */}
          {currentView === 'learnerships' && (
            <div className="space-y-6">
              <div className="bg-[#1e1e1e] p-5 rounded-2xl border border-neutral-800 shadow-xl flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-black text-white">South African SETA Learnerships & Internships</h1>
                  <p className="text-xs text-neutral-400 font-medium">Monthly stipends ranging from R4,200 to R7,000 across Gauteng, Cape Town, KZN, & EC</p>
                </div>

                <div className="bg-emerald-500/20 text-emerald-400 font-extrabold text-xs px-3 py-1.5 rounded-xl border border-emerald-500/30">
                  Active Region: {selectedProvince}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {filteredLearnerships.map(learn => (
                  <LearnershipCard
                    key={learn.id}
                    learnership={learn}
                    isBookmarked={user.savedLearnershipIds.includes(learn.id)}
                    onBookmark={handleToggleBookmarkLearnership}
                    onApply={setApplyLearnershipModal}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Youth Service Marketplace */}
          {currentView === 'services' && (
            <div className="space-y-6">
              <div className="bg-[#1e1e1e] p-5 rounded-2xl border border-neutral-800 shadow-xl flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-black text-white">Youth Freelance & Service Marketplace</h1>
                  <p className="text-xs text-neutral-400 font-medium">Support South African youth entrepreneurs or list your own service to start earning</p>
                </div>

                <button
                  onClick={() => setIsCreateServiceOpen(true)}
                  className="flex items-center gap-1.5 px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow-md transition-all hover:scale-105"
                >
                  <Plus className="w-4 h-4" />
                  <span>List Your Service</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredServices.map(service => (
                  <YouthServiceCard
                    key={service.id}
                    service={service}
                    onContact={handleContactWhatsApp}
                    onEscrowPay={setEscrowServiceModal}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Mentors Network */}
          {currentView === 'mentors' && (
            <div className="space-y-6">
              <div className="bg-[#1e1e1e] p-5 rounded-2xl border border-neutral-800 shadow-xl">
                <h1 className="text-xl font-black text-white">1-on-1 Industry Mentors</h1>
                <p className="text-xs text-neutral-400 font-medium">Connect directly with cloud architects, engineering directors, and venture founders</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {mentors.map(mentor => (
                  <MentorCard
                    key={mentor.id}
                    mentor={mentor}
                    onBook={setBookMentorModal}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Community Learning Resources Hub */}
          {currentView === 'resources' && (
            <LearningResourcesView
              resources={resources}
              currentUser={user}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onToggleUpvote={handleToggleUpvoteResource}
              onToggleBookmark={handleToggleBookmarkResource}
              onOpenAddResource={() => setIsAddResourceOpen(true)}
            />
          )}

          {/* AI Career & CV Advisor */}
          {currentView === 'ai_advisor' && (
            <AICareerAdvisor
              currentUser={user}
              isAuthenticated={isAuthenticated}
              onRequireLogin={() => setIsLoginModalOpen(true)}
              onNavigateView={setCurrentView}
            />
          )}

          {/* User Profile */}
          {currentView === 'profile' && (
            <ProfileView
              currentUser={user}
              viewedUser={viewedProfileUser}
              onUpdateUser={setUser}
              enrolledCourses={courses.filter(c => (viewedProfileUser || user).enrolledCourseIds?.includes(c.id))}
              savedExternalCourses={externalCourses.filter(c => savedCourseIds.includes(c.id))}
              onRemoveFromSavedCourses={handleToggleSaveCourse}
              savedLearnerships={learnerships.filter(l => (viewedProfileUser || user).savedLearnershipIds?.includes(l.id))}
              userServices={services.filter(s => s.providerName === (viewedProfileUser || user).name || s.providerId === (viewedProfileUser || user).id)}
              userPosts={socialPosts.filter(p => p.authorName === (viewedProfileUser || user).name || p.authorHandle === (viewedProfileUser || user).handle || p.authorId === (viewedProfileUser || user).id)}
              savedPosts={!viewedProfileUser ? socialPosts.filter(p => savedPostIds.includes(p.id)) : []}
              onDeletePost={handleDeletePost}
              onDeleteService={handleDeleteService}
              onToggleBookmarkPost={handleToggleBookmarkPost}
              onNavigateView={setCurrentView}
              onOpenDirectChat={handleOpenDirectChat}
              onBackToOwnProfile={() => setViewedProfileUser(null)}
            />
          )}

          {/* Notifications */}
          {currentView === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              onMarkAsRead={handleMarkNotificationRead}
              onMarkAllAsRead={handleMarkAllNotificationsRead}
              onDeleteNotification={handleDeleteNotification}
              onNavigateView={setCurrentView}
              isAuthenticated={isAuthenticated}
              onOpenLogin={() => setIsLoginModalOpen(true)}
            />
          )}

          {/* My Jobs / Orders */}
          {currentView === 'jobs_orders' && (
            <MyJobsOrdersView
              currentUser={user}
              isAuthenticated={isAuthenticated}
              refreshTrigger={jobsRefreshTick}
              onOpenChat={handleOpenDirectChat}
              onNavigateView={setCurrentView}
              onPostJob={() => {
                setPostJobTargetPro(null);
                setIsPostJobModalOpen(true);
              }}
              onRequireLogin={() => setIsLoginModalOpen(true)}
            />
          )}

        </main>
      </div>

      {/* Real-Time Notification Toast */}
      {liveNotificationToast && (
        <div
          onClick={() => {
            handleMarkNotificationRead(liveNotificationToast.id);
            setCurrentView((liveNotificationToast.actionUrl as MainView) || 'notifications');
            setLiveNotificationToast(null);
          }}
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-[#1b1b1b] border border-emerald-500/40 rounded-2xl p-4 shadow-2xl shadow-black/70 cursor-pointer flex items-start gap-3 animate-in fade-in slide-in-from-bottom-4 duration-200"
        >
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
          <div className="flex-1 min-w-0 text-xs space-y-0.5">
            <p className="font-extrabold text-white truncate">{liveNotificationToast.title}</p>
            <p className="text-neutral-300 line-clamp-2">{liveNotificationToast.message}</p>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLiveNotificationToast(null);
            }}
            className="text-neutral-400 hover:text-white text-xs font-bold px-1"
            aria-label="Close notification"
          >
            ✕
          </button>
        </div>
      )}

      {/* Modals */}
      {isCreatePostModalOpen && (
        <CreatePostModal
          currentUser={user}
          onClose={() => setIsCreatePostModalOpen(false)}
          onAddPost={handleAddSocialPost}
          onAddStory={handleAddStory}
          onAddEvent={handleAddEvent}
        />
      )}

      {isPostJobModalOpen && (
        <PostJobModal
          currentUser={user}
          isAuthenticated={isAuthenticated}
          targetPro={postJobTargetPro}
          onRequireLogin={() => setIsLoginModalOpen(true)}
          onClose={() => {
            setIsPostJobModalOpen(false);
            setPostJobTargetPro(null);
          }}
          onJobCreated={() => {
            setJobsRefreshTick(t => t + 1);
            setCurrentView('jobs_orders');
          }}
        />
      )}

      {selectedCourseModal && (
        <CourseDetailModal
          course={selectedCourseModal}
          isEnrolled={user.enrolledCourseIds.includes(selectedCourseModal.id)}
          onClose={() => setSelectedCourseModal(null)}
          onEnroll={handleEnrollCourse}
        />
      )}

      {applyLearnershipModal && (
        <ApplyLearnershipModal
          learnership={applyLearnershipModal}
          currentUser={user}
          onClose={() => setApplyLearnershipModal(null)}
          onSubmitApplication={handleSubmitLearnershipApp}
        />
      )}

      {isCreateServiceOpen && (
        <CreateServiceModal
          currentUser={user}
          onClose={() => setIsCreateServiceOpen(false)}
          onCreateService={handleCreateService}
        />
      )}

      {bookMentorModal && (
        <BookMentorModal
          mentor={bookMentorModal}
          currentUser={user}
          onClose={() => setBookMentorModal(null)}
          onConfirmBooking={handleConfirmMentorBooking}
        />
      )}

      {isAddResourceOpen && (
        <AddResourceModal
          currentUser={user}
          onClose={() => setIsAddResourceOpen(false)}
          onAddResource={handleAddResource}
        />
      )}

      {escrowServiceModal && (
        <EscrowPaymentModal
          service={escrowServiceModal}
          currentUser={user}
          onClose={() => setEscrowServiceModal(null)}
          onConfirmEscrow={(details) => {
            alert(`Escrow Deposit Confirmed! Transaction ID: ${details.transactionId}. Funds held securely until work approval.`);
            setEscrowServiceModal(null);
          }}
        />
      )}

      {selectedEventModal && (
        <EventDetailModal
          event={selectedEventModal}
          onClose={() => setSelectedEventModal(null)}
          onRSVP={handleRSVPEvent}
        />
      )}

      {/* Django REST Framework Backend Architecture & Explorer Modal */}
      <DjangoBackendModal
        isOpen={isDjangoBackendOpen}
        onClose={() => setIsDjangoBackendOpen(false)}
      />

      {/* JWT Authentication Modal */}
      {isLoginModalOpen && (
        <Login
          isModal
          onSuccess={handleLoginSuccess}
          onCancel={() => setIsLoginModalOpen(false)}
          onSwitchToSignUp={() => {
            setIsLoginModalOpen(false);
            setIsSignUpModalOpen(true);
          }}
        />
      )}

      {/* User Registration Modal */}
      {isSignUpModalOpen && (
        <SignUp
          isModal
          onSuccess={handleLoginSuccess}
          onCancel={() => setIsSignUpModalOpen(false)}
          onSwitchToLogin={() => {
            setIsSignUpModalOpen(false);
            setIsLoginModalOpen(true);
          }}
        />
      )}

      {/* DMCA / ECTA Takedown Form Modal */}
      {isDMCAOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
          <div className="w-full max-w-3xl my-auto">
            <DMCAForm onBack={() => setIsDMCAOpen(false)} />
          </div>
        </div>
      )}

      {/* Legal Documents Modal (Terms, Privacy, Guidelines) */}
      {activeLegalModal && (
        <LegalModal
          type={activeLegalModal}
          isOpen={true}
          onClose={() => setActiveLegalModal(null)}
        />
      )}

      <CookieConsent />

      <OfflineIndicator />

    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
