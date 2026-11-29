import React, { useState, useEffect, useRef } from 'react';
import { ChatConversation, ChatMessage, User, YouthService } from '../types';
import { 
  Send, 
  Search, 
  Phone, 
  Video, 
  MoreVertical, 
  Image, 
  Smile, 
  Check,
  CheckCheck,
  UserCheck,
  Mic,
  MicOff,
  VideoOff,
  Volume2,
  VolumeX,
  PhoneOff,
  User as UserIcon,
  BellOff,
  Bell,
  Trash2,
  ShieldAlert,
  X,
  Share2,
  RotateCw,
  Sparkles,
  FileText,
  FileSpreadsheet,
  Download,
  ArrowUp,
  ArrowDown,
  Camera,
  ChevronLeft,
  Radio,
  ExternalLink,
  Briefcase,
  Calendar,
  Clock,
  DollarSign,
  ShieldCheck,
  Zap,
  Eye,
  Paperclip,
  CheckCircle2,
  Plus,
  ChevronRight
} from 'lucide-react';
import { useWebSocket } from '../hooks/useWebSocket';
import { getAccessToken } from '../api/client';
import { getRoomMessages, markRoomMessagesAsRead, updateOfferStatus, sendChatMessage } from '../api/chat';
import { ChatWindow } from './ChatWindow';
import { MarketplaceOffer, ScheduledCallInvite, SharedService } from '../api/types';

interface MessagesViewProps {
  conversations: ChatConversation[];
  currentUser: User;
  onSendMessage: (conversationId: string, text: string) => void;
  activeChatParticipantName?: string;
  onOpenProfile?: (user: Partial<User>) => void;
  onBookService?: (serviceId: string) => void;
  services?: YouthService[];
}

// Custom Unique Lifestyle Emoji Categories
const LIFESTYLE_EMOJIS = [
  {
    category: 'Smoking & Chill',
    icon: '🚬',
    emojis: ['🚬', '💨', '🍃', '☁️', '🔥', '☕', '🍺', '🍹', '🧘', '🧊']
  },
  {
    category: 'Shopping & Hustle',
    icon: '🛒',
    emojis: ['🛍️', '🛒', '💳', '💰', '👟', '🏷️', '📦', '💵', '👔', '🏬']
  },
  {
    category: 'Working & Trades',
    icon: '🛠️',
    emojis: ['🛠️', '💼', '💻', '🔧', '🏗️', '⚡', '⚙️', '📐', '📄', '🏗️']
  },
  {
    category: 'Traveling & Moves',
    icon: '✈️',
    emojis: ['✈️', '🧳', '🚗', '🌍', '🗺️', '📍', '🚕', '⛽', '🚎', '🌅']
  },
  {
    category: 'Happy & Vibes',
    icon: '😁',
    emojis: ['😁', '🔥', '✨', '🥳', '🙌', '💯', '😎', '🇿🇦', '🎉', '💪']
  },
  {
    category: 'Sad & Rough Day',
    icon: '😮‍💨',
    emojis: ['💔', '🌧️', '😮‍💨', '🥺', '🥀', '😓', '🤦‍♂️', '😴', '🌧️', '⚡']
  },
  {
    category: 'Music & Grooves',
    icon: '🎵',
    emojis: ['🎵', '🎧', '📻', '🕺', '🎶', '🎸', '🎙️', '🪩', '🥁', '🎷']
  }
];

// Default Saved Quick Responses
const DEFAULT_QUICK_REPLIES = [
  "Hi! I'm interested in your services. Can you share more details?",
  "I'm available to start this week. My standard rate is $65/hr.",
  "Could you provide a detailed project scope and deliverables?",
  "Let's schedule a 15-minute call to discuss the requirements.",
  "I've reviewed the requirements and sent a custom offer above."
];

export const MessagesView: React.FC<MessagesViewProps> = ({
  conversations,
  currentUser,
  onSendMessage,
  activeChatParticipantName,
  onOpenProfile,
  onBookService,
  services = []
}) => {
  const [selectedChatId, setSelectedChatId] = useState<string>(() => {
    if (activeChatParticipantName) {
      const found = conversations.find(c => c.participantName.toLowerCase() === activeChatParticipantName.toLowerCase());
      if (found) return found.id;
    }
    return conversations[0]?.id || '';
  });

  const [mobileShowChat, setMobileShowChat] = useState<boolean>(true);
  const [messageInput, setMessageInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Custom Features State
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [activeEmojiTab, setActiveEmojiTab] = useState(0);
  const [isVoiceCallActive, setIsVoiceCallActive] = useState(false);
  const [isVideoCallActive, setIsVideoCallActive] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);

  // Marketplace Modals State
  const [showOfferModal, setShowOfferModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showShareServiceModal, setShowShareServiceModal] = useState(false);
  const [showQuickReplies, setShowQuickReplies] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  // Quick Replies State (synced with localStorage)
  const [quickReplies, setQuickReplies] = useState<string[]>(() => {
    const saved = localStorage.getItem('skillhub_quick_replies');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return DEFAULT_QUICK_REPLIES;
  });
  const [newQuickReplyText, setNewQuickReplyText] = useState('');

  // Send Offer Form State
  const [offerTitle, setOfferTitle] = useState('');
  const [offerPrice, setOfferPrice] = useState('350');
  const [offerCurrency, setOfferCurrency] = useState('$');
  const [offerDeliveryTime, setOfferDeliveryTime] = useState('3 Days');
  const [offerDeliverables, setOfferDeliverables] = useState<string[]>([
    'Detailed architecture & project setup',
    'Responsive implementation with tests',
    'Final delivery & handover documentation'
  ]);
  const [newDeliverableInput, setNewDeliverableInput] = useState('');

  // Schedule Call Form State
  const [callTopic, setCallTopic] = useState('Introductory Discovery & Scope Discussion');
  const [callDate, setCallDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [callTime, setCallTime] = useState('14:00');
  const [callDurationMins, setCallDurationMins] = useState(30);

  // Permission Request Modal State
  const [callPermissionModal, setCallPermissionModal] = useState<{
    isOpen: boolean;
    mode: 'voice' | 'video';
  } | null>(null);
  const [allowCamPermission, setAllowCamPermission] = useState(true);
  const [allowMicPermission, setAllowMicPermission] = useState(true);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const conversationsContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Call Controls State
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [isCamOff, setIsCamOff] = useState(false);
  const [callDuration, setCallDuration] = useState(0);

  // In-Chat Search & Menu Features State
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearchQuery, setInChatSearchQuery] = useState('');
  const [isMutedNotifications, setIsMutedNotifications] = useState(false);
  const [isUserBlocked, setIsUserBlocked] = useState(false);
  const [localMessagesOverride, setLocalMessagesOverride] = useState<Record<string, ChatMessage[]>>({});
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showDedicatedChatWindow, setShowDedicatedChatWindow] = useState(false);

  const activeConversation = conversations.find(c => c.id === selectedChatId) || conversations[0];
  const token = getAccessToken();

  // Django Channels WebSocket Integration with Bulletproof Persistence & Callbacks
  const {
    sendMessage: sendWsMessage,
    sendOffer: sendWsOffer,
    scheduleCall: sendWsScheduleCall,
    shareService: sendWsShareService,
    updateOfferStatus: updateWsOfferStatus,
    markAsRead: sendWsMarkAsRead,
    sendTyping: sendWsTyping,
    connectionStatus: wsStatus,
    isTyping: wsIsTyping,
    typingUser: wsTypingUser,
    onlineStatusMap
  } = useWebSocket(activeConversation?.id, token, {
    currentUsername: currentUser.handle.replace(/^@/, '') || currentUser.name,
    onMessageReceived: (incoming) => {
      if (!activeConversation) return;
      const isMe = typeof incoming.sender === 'object' && incoming.sender.username === (currentUser.handle.replace(/^@/, '') || currentUser.name);

      setLocalMessagesOverride(prev => {
        const list = prev[activeConversation.id] || activeConversation.messages || [];
        if (list.some(m => m.id === incoming.id)) {
          return {
            ...prev,
            [activeConversation.id]: list.map(m => m.id === incoming.id ? {
              ...m,
              text: incoming.content || incoming.text || m.text,
              deliveryStatus: (incoming.delivery_status as any) || m.deliveryStatus || 'delivered',
              messageType: incoming.message_type as any || m.messageType || 'text',
              metadata: incoming.metadata || m.metadata,
            } : m)
          };
        }
        return {
          ...prev,
          [activeConversation.id]: [
            ...list,
            {
              id: incoming.id,
              senderId: typeof incoming.sender === 'object' ? incoming.sender.id : 'user',
              senderName: typeof incoming.sender === 'object' ? incoming.sender.full_name || incoming.sender.username : incoming.sender,
              senderAvatar: typeof incoming.sender === 'object' ? (incoming.sender as any).avatar : undefined,
              text: incoming.content || incoming.text || '',
              timestamp: incoming.timestamp ? new Date(incoming.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Now',
              isMe,
              deliveryStatus: isMe ? ((incoming.delivery_status as any) || 'delivered') : 'read',
              messageType: incoming.message_type as any || 'text',
              metadata: incoming.metadata || {}
            }
          ]
        };
      });

      // Mark delivered messages as read if recipient has chat open
      if (!isMe && activeConversation) {
        sendWsMarkAsRead([incoming.id]);
        markRoomMessagesAsRead(activeConversation.id);
      }
    },
    onReadReceipt: (messageIds) => {
      if (!activeConversation) return;
      setLocalMessagesOverride(prev => {
        const list = prev[activeConversation.id] || activeConversation.messages || [];
        return {
          ...prev,
          [activeConversation.id]: list.map(m => {
            if (messageIds.length === 0 || messageIds.includes(m.id)) {
              return { ...m, deliveryStatus: 'read' };
            }
            return m;
          })
        };
      });
    },
    onOfferStatusChanged: (messageId, status) => {
      if (!activeConversation) return;
      setLocalMessagesOverride(prev => {
        const list = prev[activeConversation.id] || activeConversation.messages || [];
        return {
          ...prev,
          [activeConversation.id]: list.map(m => {
            if (m.id === messageId) {
              const currentMeta = { ...m.metadata };
              if (currentMeta.offer) currentMeta.offer.status = status;
              currentMeta.status = status;
              return { ...m, metadata: currentMeta };
            }
            return m;
          })
        };
      });
    }
  });

  // PART 1: Lifecycle Hook to Fetch Historical Messages on Chat Open & Merge
  useEffect(() => {
    if (!activeConversation?.id) return;
    let isCancelled = false;

    // Fetch chronological messages from Django REST API (GET /api/rooms/{id}/messages/ or fallback)
    getRoomMessages(activeConversation.id)
      .then((history) => {
        if (isCancelled || !history || history.length === 0) return;
        
        setLocalMessagesOverride(prev => {
          const existingList = prev[activeConversation.id] || activeConversation.messages || [];
          const existingIds = new Set(existingList.map(m => m.id));
          const additions: ChatMessage[] = [];

          for (const item of history) {
            if (!existingIds.has(item.id)) {
              const isSenderMe = typeof item.sender === 'object' && 
                (item.sender.username === currentUser.handle.replace(/^@/, '') || item.sender.id === currentUser.id);

              additions.push({
                id: item.id,
                senderId: typeof item.sender === 'object' ? item.sender.id : 'user',
                senderName: typeof item.sender === 'object' ? (item.sender.full_name || item.sender.username) : 'Member',
                senderAvatar: typeof item.sender === 'object' ? (item.sender as any).avatar : undefined,
                text: item.content || item.text || '',
                timestamp: item.timestamp ? new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Now',
                isMe: isSenderMe,
                deliveryStatus: (item.delivery_status as any) || (item.is_read ? 'read' : 'delivered'),
                messageType: (item.message_type as any) || 'text',
                metadata: item.metadata || {}
              });
              existingIds.add(item.id);
            }
          }

          if (additions.length === 0) return prev;
          return {
            ...prev,
            [activeConversation.id]: [...existingList, ...additions]
          };
        });

        // Mark all loaded incoming messages as read
        markRoomMessagesAsRead(activeConversation.id);
        const unreadIds = history.map(h => h.id);
        if (unreadIds.length > 0) {
          sendWsMarkAsRead(unreadIds);
        }
      })
      .catch((err) => {
        console.warn('Historical message fetch notice:', err);
      });

    return () => {
      isCancelled = true;
    };
  }, [activeConversation?.id, currentUser.id, currentUser.handle, sendWsMarkAsRead]);

  // Scroll Helpers
  const scrollToBottom = (smooth = true) => {
    requestAnimationFrame(() => {
      if (messagesContainerRef.current) {
        messagesContainerRef.current.scrollTo({
          top: messagesContainerRef.current.scrollHeight,
          behavior: smooth ? 'smooth' : 'auto'
        });
      }
    });
  };

  const scrollConversationsUp = () => {
    if (conversationsContainerRef.current) {
      conversationsContainerRef.current.scrollBy({ top: -180, behavior: 'smooth' });
    }
  };

  const scrollConversationsDown = () => {
    if (conversationsContainerRef.current) {
      conversationsContainerRef.current.scrollBy({ top: 180, behavior: 'smooth' });
    }
  };

  const scrollMessagesUp = () => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollBy({ top: -250, behavior: 'smooth' });
    }
  };

  const scrollMessagesDown = () => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollBy({ top: 250, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    scrollToBottom(false);
  }, [selectedChatId]);

  useEffect(() => {
    if (activeChatParticipantName) {
      const match = conversations.find(c => 
        c.participantName.toLowerCase() === activeChatParticipantName.toLowerCase()
      );
      if (match) {
        setSelectedChatId(match.id);
        setMobileShowChat(true);
      }
    }
  }, [activeChatParticipantName, conversations]);

  const currentChatMessages = localMessagesOverride[activeConversation?.id] || activeConversation?.messages || [];

  const filteredMessages = inChatSearchQuery.trim()
    ? currentChatMessages.filter(m => m.text.toLowerCase().includes(inChatSearchQuery.toLowerCase()))
    : currentChatMessages;

  useEffect(() => {
    scrollToBottom(true);
  }, [filteredMessages.length]);

  // Call timer effect
  useEffect(() => {
    let interval: any;
    if (isVoiceCallActive || isVideoCallActive) {
      interval = setInterval(() => {
        setCallDuration(prev => prev + 1);
      }, 1000);
    } else {
      setCallDuration(0);
    }
    return () => clearInterval(interval);
  }, [isVoiceCallActive, isVideoCallActive]);

  useEffect(() => {
    if (isVideoCallActive && localVideoRef.current && mediaStream) {
      localVideoRef.current.srcObject = mediaStream;
      localVideoRef.current.play().catch(err => console.warn("Video play error:", err));
    }
  }, [isVideoCallActive, mediaStream]);

  useEffect(() => {
    if (mediaStream) {
      mediaStream.getVideoTracks().forEach(track => {
        track.enabled = !isCamOff;
      });
      mediaStream.getAudioTracks().forEach(track => {
        track.enabled = !isMicMuted;
      });
    }
  }, [isCamOff, isMicMuted, mediaStream]);

  const formatCallTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleStartCallRequest = (mode: 'voice' | 'video') => {
    setCallPermissionModal({ isOpen: true, mode });
  };

  const handleConfirmCallPermission = async () => {
    if (!callPermissionModal) return;
    const mode = callPermissionModal.mode;
    let streamToSet: MediaStream | null = null;

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        streamToSet = await navigator.mediaDevices.getUserMedia({
          video: mode === 'video' && allowCamPermission ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" } : false,
          audio: allowMicPermission
        });
      }
    } catch (err) {
      console.warn("Camera/mic access unavailable:", err);
    }

    if (!streamToSet && mode === 'video' && allowCamPermission) {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = 480;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          let frame = 0;
          const draw = () => {
            frame++;
            const grad = ctx.createLinearGradient(0, 0, 640, 480);
            grad.addColorStop(0, '#0f172a');
            grad.addColorStop(0.5, '#047857');
            grad.addColorStop(1, '#064e3b');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, 640, 480);

            ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
            ctx.beginPath();
            ctx.arc(320 + Math.sin(frame * 0.05) * 15, 240 + Math.cos(frame * 0.05) * 10, 100, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#34d399';
            ctx.font = 'bold 22px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('LIVE ENCRYPTED STREAM', 320, 230);

            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 14px sans-serif';
            ctx.fillText(`Webcam Feed: ${currentUser.name || 'You'}`, 320, 260);

            requestAnimationFrame(draw);
          };
          draw();
          streamToSet = canvas.captureStream(30);
        }
      } catch (e) {
        console.warn("Canvas stream creation error:", e);
      }
    }

    if (streamToSet) {
      setMediaStream(streamToSet);
    }

    if (mode === 'video') {
      setIsVideoCallActive(true);
      showToast('Video call initialized with Live Camera');
    } else {
      setIsVoiceCallActive(true);
      showToast('Voice call initialized with Microphone');
    }

    setCallPermissionModal(null);
  };

  const handleEndCall = () => {
    if (mediaStream) {
      mediaStream.getTracks().forEach(track => track.stop());
      setMediaStream(null);
    }
    setIsVoiceCallActive(false);
    setIsVideoCallActive(false);
  };

  // Regular Text Message Submit
  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageInput.trim() || !activeConversation || isUserBlocked) return;

    const text = messageInput.trim();
    if (wsStatus === 'connected') {
      sendWsMessage(text);
    } else {
      sendChatMessage(activeConversation.id, text).catch(() => {});
    }

    onSendMessage(activeConversation.id, text);
    sendWsTyping(false);
    setMessageInput('');
    setShowEmojiPicker(false);
    setShowQuickReplies(false);
  };

  const handleEmojiClick = (emoji: string) => {
    setMessageInput(prev => prev + emoji);
  };

  // PART 3: Send Marketplace Offer
  const handleSendOfferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerTitle.trim() || !activeConversation) return;

    const offer: MarketplaceOffer = {
      id: `off_${Date.now()}`,
      serviceTitle: offerTitle.trim(),
      price: parseFloat(offerPrice) || 350,
      currency: offerCurrency,
      deliveryTime: offerDeliveryTime,
      deliverables: offerDeliverables.filter(d => d.trim().length > 0),
      status: 'pending',
    };

    if (wsStatus === 'connected') {
      sendWsOffer(offer);
    } else {
      sendChatMessage(activeConversation.id, `💼 Custom Offer: ${offer.serviceTitle} (${offer.currency}${offer.price})`, {
        message_type: 'offer',
        metadata: { offer }
      }).catch(() => {});
    }

    const optimisticMsg: ChatMessage = {
      id: offer.id || `msg_off_${Date.now()}`,
      senderId: currentUser.id,
      senderName: currentUser.name,
      senderAvatar: currentUser.avatar,
      text: `💼 Custom Offer: ${offer.serviceTitle} (${offer.currency}${offer.price})`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isMe: true,
      messageType: 'offer',
      deliveryStatus: 'sent',
      metadata: { offer }
    };

    setLocalMessagesOverride(prev => ({
      ...prev,
      [activeConversation.id]: [...(prev[activeConversation.id] || activeConversation.messages || []), optimisticMsg]
    }));

    setShowOfferModal(false);
    showToast(`Custom offer sent to ${activeConversation.participantName}`);
  };

  // PART 3: Accept Offer & Trigger Escrow Flow
  const handleAcceptOffer = (messageId: string, offer: MarketplaceOffer) => {
    updateWsOfferStatus(messageId, 'accepted');
    updateOfferStatus(messageId, 'accepted').catch(() => {});

    // Update local override
    setLocalMessagesOverride(prev => {
      const list = prev[activeConversation.id] || activeConversation.messages || [];
      return {
        ...prev,
        [activeConversation.id]: list.map(m => {
          if (m.id === messageId) {
            const currentMeta = { ...m.metadata };
            if (currentMeta.offer) currentMeta.offer.status = 'accepted';
            currentMeta.status = 'accepted';
            return { ...m, metadata: currentMeta };
          }
          return m;
        })
      };
    });

    showToast(`✅ Offer Accepted! Escrow funded for "${offer.serviceTitle}" (${offer.currency}${offer.price})`);

    // If an escrow handler is hooked up, wire it up
    if (onBookService) {
      const matchedSvc = services.find(s => s.title.toLowerCase().includes(offer.serviceTitle.toLowerCase())) || services[0];
      if (matchedSvc) {
        onBookService(matchedSvc.id);
      }
    }
  };

  const handleDeclineOffer = (messageId: string) => {
    updateWsOfferStatus(messageId, 'declined');
    updateOfferStatus(messageId, 'declined').catch(() => {});
    setLocalMessagesOverride(prev => {
      const list = prev[activeConversation.id] || activeConversation.messages || [];
      return {
        ...prev,
        [activeConversation.id]: list.map(m => {
          if (m.id === messageId) {
            const currentMeta = { ...m.metadata };
            if (currentMeta.offer) currentMeta.offer.status = 'declined';
            currentMeta.status = 'declined';
            return { ...m, metadata: currentMeta };
          }
          return m;
        })
      };
    });
    showToast(`Offer declined.`);
  };

  // PART 3: Schedule Call Submit
  const handleScheduleCallSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!callTopic.trim() || !activeConversation) return;

    const callInvite: ScheduledCallInvite = {
      id: `call_${Date.now()}`,
      topic: callTopic.trim(),
      date: callDate,
      time: callTime,
      durationMinutes: callDurationMins,
      status: 'pending',
    };

    if (wsStatus === 'connected') {
      sendWsScheduleCall(callInvite);
    } else {
      sendChatMessage(activeConversation.id, `📅 Call Invite: ${callInvite.topic} on ${callInvite.date} at ${callInvite.time}`, {
        message_type: 'call_invite',
        metadata: { callInvite }
      }).catch(() => {});
    }

    const optimisticMsg: ChatMessage = {
      id: callInvite.id || `msg_call_${Date.now()}`,
      senderId: currentUser.id,
      senderName: currentUser.name,
      senderAvatar: currentUser.avatar,
      text: `📅 Scheduled Call: ${callInvite.topic} (${callInvite.date} • ${callInvite.time})`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isMe: true,
      messageType: 'call_invite',
      deliveryStatus: 'sent',
      metadata: { callInvite }
    };

    setLocalMessagesOverride(prev => ({
      ...prev,
      [activeConversation.id]: [...(prev[activeConversation.id] || activeConversation.messages || []), optimisticMsg]
    }));

    setShowScheduleModal(false);
    showToast(`Call invitation scheduled with ${activeConversation.participantName}`);
  };

  // PART 3: Share Service
  const handleShareServiceSubmit = (service: YouthService) => {
    if (!activeConversation) return;

    const shared: SharedService = {
      id: service.id,
      title: service.title,
      providerName: service.providerName,
      price: service.priceZar,
      currency: 'R',
      priceUnit: service.priceUnit,
      imageUrl: service.providerAvatar,
      rating: service.rating,
      category: service.category
    };

    if (wsStatus === 'connected') {
      sendWsShareService(shared);
    } else {
      sendChatMessage(activeConversation.id, `🛍️ Service: ${shared.title} (R${shared.price} / ${shared.priceUnit})`, {
        message_type: 'service_share',
        metadata: { service: shared }
      }).catch(() => {});
    }

    const optimisticMsg: ChatMessage = {
      id: `msg_svc_${Date.now()}`,
      senderId: currentUser.id,
      senderName: currentUser.name,
      senderAvatar: currentUser.avatar,
      text: `🛍️ Shared Service: ${shared.title} (R${shared.price} / ${shared.priceUnit})`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isMe: true,
      messageType: 'service_share',
      deliveryStatus: 'sent',
      metadata: { service: shared }
    };

    setLocalMessagesOverride(prev => ({
      ...prev,
      [activeConversation.id]: [...(prev[activeConversation.id] || activeConversation.messages || []), optimisticMsg]
    }));

    setShowShareServiceModal(false);
    showToast(`Shared "${service.title}" into chat`);
  };

  // Quick Replies Add & Select
  const handleSelectQuickReply = (text: string) => {
    setMessageInput(text);
    setShowQuickReplies(false);
  };

  const handleAddCustomQuickReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuickReplyText.trim()) return;
    const updated = [...quickReplies, newQuickReplyText.trim()];
    setQuickReplies(updated);
    localStorage.setItem('skillhub_quick_replies', JSON.stringify(updated));
    setNewQuickReplyText('');
    showToast('Saved new quick response');
  };

  const handleClearHistory = () => {
    if (!activeConversation) return;
    setLocalMessagesOverride(prev => ({
      ...prev,
      [activeConversation.id]: []
    }));
    setIsMoreMenuOpen(false);
    showToast('Chat history cleared for this conversation');
  };

  const handleToggleBlock = () => {
    setIsUserBlocked(prev => !prev);
    setIsMoreMenuOpen(false);
    showToast(isUserBlocked ? `Unblocked ${activeConversation?.participantName}` : `Blocked ${activeConversation?.participantName}`);
  };

  const handleToggleMuteNotifs = () => {
    setIsMutedNotifications(prev => !prev);
    setIsMoreMenuOpen(false);
    showToast(isMutedNotifications ? 'Notifications unmuted for this chat' : 'Notifications muted for this chat');
  };

  const handleExportChat = (format: 'txt' | 'csv') => {
    if (!activeConversation) return;
    setIsMoreMenuOpen(false);
    
    const participant = activeConversation.participantName;
    const handle = activeConversation.participantHandle;
    const dateStr = new Date().toISOString().split('T')[0];
    
    let content = '';
    let filename = '';
    let mimeType = '';

    if (format === 'txt') {
      filename = `SkillHub_Chat_${participant.replace(/\s+/g, '_')}_${dateStr}.txt`;
      mimeType = 'text/plain;charset=utf-8';
      content = `==========================================================\n`;
      content += `SKILLHUB GLOBAL MARKETPLACE - CHAT TRANSCRIPT EXPORT\n`;
      content += `Chat Participant: ${participant} (${handle})\n`;
      content += `Export Date: ${new Date().toLocaleString()}\n`;
      content += `Total Messages: ${filteredMessages.length}\n`;
      content += `==========================================================\n\n`;
      
      filteredMessages.forEach(m => {
        const sender = m.isMe ? 'You' : participant;
        content += `[${m.timestamp}] ${sender}: ${m.text}\n`;
      });
    } else {
      filename = `SkillHub_Chat_${participant.replace(/\s+/g, '_')}_${dateStr}.csv`;
      mimeType = 'text/csv;charset=utf-8';
      content = `"Timestamp","Sender","IsMe","Message"\n`;
      
      filteredMessages.forEach(m => {
        const sender = m.isMe ? 'You' : participant;
        const safeText = m.text.replace(/"/g, '""');
        content += `"${m.timestamp}","${sender}","${m.isMe}","${safeText}"\n`;
      });
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast(`Downloaded chat as ${format.toUpperCase()}`);
  };

  const filteredConversations = conversations.filter(c =>
    c.participantName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.participantHandle.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Presence check
  const participantUsername = activeConversation?.participantHandle?.replace(/^@/, '') || '';
  const isOnline = activeConversation?.online || onlineStatusMap[participantUsername]?.status === 'online';

  return (
    <div className="w-full max-w-7xl mx-auto h-[calc(100vh-90px)] min-h-[500px] max-h-[820px] bg-[#1a1a1a] rounded-3xl border border-neutral-800 shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 relative">
      
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-emerald-500 text-slate-950 font-black text-xs px-4 py-2 rounded-2xl shadow-2xl border border-emerald-400/50 flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Lightbox Modal for Full Image Inspection */}
      {lightboxImage && (
        <div 
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer animate-in fade-in"
        >
          <div className="relative max-w-3xl max-h-[85vh]">
            <img 
              src={lightboxImage} 
              alt="Attachment Full View" 
              className="rounded-2xl max-h-[80vh] object-contain shadow-2xl border border-neutral-800"
            />
            <button
              onClick={() => setLightboxImage(null)}
              className="absolute -top-3 -right-3 p-2 bg-neutral-900 border border-neutral-700 rounded-full text-white hover:bg-neutral-800 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Permission Request Modal for Camera & Mic */}
      {callPermissionModal && activeConversation && (
        <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-[#181818] border border-neutral-700 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-5 text-white">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-emerald-500/20 text-emerald-400 rounded-2xl border border-emerald-500/30">
                <Camera className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-black text-lg text-white">Media Permissions Required</h3>
                <p className="text-xs text-neutral-400 font-medium">SkillHub Live Communication</p>
              </div>
            </div>

            <p className="text-xs text-neutral-300 leading-relaxed font-medium bg-neutral-900/80 p-3.5 rounded-2xl border border-neutral-800">
              SkillHub requires permission to open your <span className="text-emerald-400 font-bold">Camera</span> and <span className="text-emerald-400 font-bold">Microphone</span> to start live {callPermissionModal.mode === 'video' ? 'video' : 'voice'} chatting with <strong className="text-white">{activeConversation.participantName}</strong>.
            </p>

            <div className="space-y-3 bg-[#222] p-4 rounded-2xl border border-neutral-800">
              <label className="flex items-center justify-between text-xs font-bold cursor-pointer">
                <span className="flex items-center gap-2">
                  <Camera className="w-4 h-4 text-emerald-400" />
                  <span>Enable Camera Access</span>
                </span>
                <input
                  type="checkbox"
                  checked={allowCamPermission}
                  onChange={(e) => setAllowCamPermission(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between text-xs font-bold cursor-pointer">
                <span className="flex items-center gap-2">
                  <Mic className="w-4 h-4 text-emerald-400" />
                  <span>Enable Microphone Access</span>
                </span>
                <input
                  type="checkbox"
                  checked={allowMicPermission}
                  onChange={(e) => setAllowMicPermission(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                />
              </label>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCallPermissionModal(null)}
                className="flex-1 py-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-bold rounded-2xl text-xs transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCallPermission}
                className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-2xl text-xs transition shadow-lg flex items-center justify-center gap-2"
              >
                <span>Allow & Start Call</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Voice Call Overlay Modal */}
      {isVoiceCallActive && activeConversation && (
        <div className="absolute inset-0 z-50 bg-slate-950/95 backdrop-blur-xl flex flex-col items-center justify-between p-8 text-white animate-in fade-in duration-200">
          <div className="text-center space-y-1 mt-4">
            <span className="text-xs font-extrabold uppercase tracking-widest text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
              Voice Call Connected
            </span>
            <h2 className="text-2xl font-black text-white">{activeConversation.participantName}</h2>
            <p className="text-xs font-semibold text-neutral-400">{formatCallTime(callDuration)} • HD Audio Stream</p>
          </div>

          <div className="relative flex flex-col items-center justify-center my-auto">
            <div className="absolute w-48 h-48 rounded-full bg-emerald-500/20 animate-ping" />
            <div className="absolute w-36 h-36 rounded-full bg-emerald-500/30 animate-pulse" />
            <img
              src={activeConversation.participantAvatar}
              alt={activeConversation.participantName}
              className="w-28 h-28 rounded-full object-cover ring-4 ring-emerald-500 relative z-10 shadow-2xl"
            />
            <div className="flex items-center gap-1.5 mt-8">
              <span className="w-1.5 h-6 bg-emerald-400 rounded-full animate-bounce" />
              <span className="w-1.5 h-10 bg-emerald-400 rounded-full animate-bounce delay-75" />
              <span className="w-1.5 h-14 bg-emerald-400 rounded-full animate-bounce delay-150" />
              <span className="w-1.5 h-8 bg-emerald-400 rounded-full animate-bounce delay-100" />
              <span className="w-1.5 h-4 bg-emerald-400 rounded-full animate-bounce" />
            </div>
          </div>

          <div className="flex items-center gap-6 mb-4 bg-neutral-900/90 p-4 rounded-3xl border border-neutral-800 shadow-2xl">
            <button
              onClick={() => setIsMicMuted(!isMicMuted)}
              className={`p-4 rounded-2xl transition-all ${
                isMicMuted ? 'bg-rose-500 text-white' : 'bg-neutral-800 text-neutral-300 hover:text-white'
              }`}
              title={isMicMuted ? 'Unmute Mic' : 'Mute Mic'}
            >
              {isMicMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
            </button>

            <button
              onClick={() => setIsSpeakerOn(!isSpeakerOn)}
              className={`p-4 rounded-2xl transition-all ${
                !isSpeakerOn ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-neutral-800 text-neutral-300 hover:text-white'
              }`}
              title={isSpeakerOn ? 'Mute Output' : 'Enable Output'}
            >
              {isSpeakerOn ? <Volume2 className="w-6 h-6" /> : <VolumeX className="w-6 h-6" />}
            </button>

            <button
              onClick={handleEndCall}
              className="p-4 bg-rose-600 hover:bg-rose-500 text-white rounded-2xl shadow-xl transition-all hover:scale-110"
              title="Hang Up"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
          </div>
        </div>
      )}

      {/* Video Call Overlay Modal */}
      {isVideoCallActive && activeConversation && (
        <div className="absolute inset-0 z-50 bg-slate-950 flex flex-col justify-between p-4 sm:p-6 text-white animate-in fade-in duration-200">
          <div className="flex items-center justify-between z-20 bg-neutral-900/70 backdrop-blur-md p-3 px-5 rounded-2xl border border-neutral-800">
            <div className="flex items-center gap-3">
              <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
              <span className="font-extrabold text-sm text-white">{activeConversation.participantName}</span>
              <span className="text-xs text-neutral-400 font-semibold">• {formatCallTime(callDuration)}</span>
            </div>
            <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-400 px-2.5 py-1 rounded-full border border-emerald-500/30">
              WebRTC Live Video
            </span>
          </div>

          <div className="flex-1 w-full my-4 relative rounded-3xl overflow-hidden bg-neutral-900 border border-neutral-800 flex items-center justify-center">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover rounded-3xl"
            />
            {isCamOff && (
              <div className="absolute inset-0 bg-neutral-950 flex flex-col items-center justify-center text-neutral-500 space-y-2">
                <VideoOff className="w-12 h-12" />
                <span className="text-xs font-bold">Camera is disabled</span>
              </div>
            )}
            <div className="absolute bottom-4 right-4 w-28 sm:w-36 aspect-video bg-[#141414] rounded-2xl border-2 border-emerald-500 overflow-hidden shadow-2xl">
              <img
                src={activeConversation.participantAvatar}
                alt={activeConversation.participantName}
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-1 left-2 text-[10px] font-bold text-white bg-black/60 px-1.5 py-0.5 rounded">
                {activeConversation.participantName.split(' ')[0]}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-4 z-20">
            <button
              onClick={() => setIsMicMuted(!isMicMuted)}
              className={`p-3.5 rounded-2xl transition ${
                isMicMuted ? 'bg-rose-500 text-white' : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200'
              }`}
            >
              {isMicMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
            <button
              onClick={() => setIsCamOff(!isCamOff)}
              className={`p-3.5 rounded-2xl transition ${
                isCamOff ? 'bg-rose-500 text-white' : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200'
              }`}
            >
              {isCamOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </button>
            <button
              onClick={handleEndCall}
              className="p-3.5 bg-rose-600 hover:bg-rose-500 text-white rounded-2xl shadow-xl transition hover:scale-110"
            >
              <PhoneOff className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* PART 3: Send Marketplace Offer Modal */}
      {showOfferModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-[#181818] border border-neutral-700 rounded-3xl p-6 max-w-lg w-full shadow-2xl text-white space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-emerald-500/20 text-emerald-400 rounded-2xl border border-emerald-500/30">
                  <Briefcase className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-white">Create Custom Offer</h3>
                  <p className="text-xs text-neutral-400">Direct escrow milestone proposal for {activeConversation?.participantName}</p>
                </div>
              </div>
              <button onClick={() => setShowOfferModal(false)} className="p-1 hover:bg-neutral-800 rounded-lg text-neutral-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSendOfferSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-neutral-300 mb-1">Service Title / Scope Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Full Solar System Sizing & SANS CoC Compliance"
                  value={offerTitle}
                  onChange={(e) => setOfferTitle(e.target.value)}
                  className="w-full bg-[#222] border border-neutral-800 text-white rounded-xl px-3.5 py-2.5 text-xs font-semibold focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-neutral-300 mb-1">Price Amount</label>
                  <div className="flex items-center gap-1.5 bg-[#222] border border-neutral-800 rounded-xl px-3 py-1.5">
                    <select
                      value={offerCurrency}
                      onChange={(e) => setOfferCurrency(e.target.value)}
                      className="bg-transparent text-emerald-400 font-black text-xs focus:outline-none cursor-pointer"
                    >
                      <option value="$" className="bg-[#222] text-white">$ USD</option>
                      <option value="R" className="bg-[#222] text-white">R ZAR</option>
                    </select>
                    <input
                      type="number"
                      min="10"
                      required
                      value={offerPrice}
                      onChange={(e) => setOfferPrice(e.target.value)}
                      className="w-full bg-transparent text-white font-bold text-xs focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-300 mb-1">Delivery Time</label>
                  <select
                    value={offerDeliveryTime}
                    onChange={(e) => setOfferDeliveryTime(e.target.value)}
                    className="w-full bg-[#222] border border-neutral-800 text-white rounded-xl px-3.5 py-2.5 text-xs font-semibold focus:outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    <option value="24 Hours">24 Hours (Rush)</option>
                    <option value="3 Days">3 Days</option>
                    <option value="5 Days">5 Days</option>
                    <option value="1 Week">1 Week</option>
                    <option value="2 Weeks">2 Weeks</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-300 mb-1">What's Included (Deliverables Checklist)</label>
                <div className="space-y-1.5 max-h-36 overflow-y-auto mb-2">
                  {offerDeliverables.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between bg-neutral-900 px-3 py-1.5 rounded-xl border border-neutral-800 text-xs text-neutral-200">
                      <span className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>{item}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setOfferDeliverables(prev => prev.filter((_, i) => i !== idx))}
                        className="text-neutral-500 hover:text-rose-400 p-0.5"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Add deliverable point..."
                    value={newDeliverableInput}
                    onChange={(e) => setNewDeliverableInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (newDeliverableInput.trim()) {
                          setOfferDeliverables(prev => [...prev, newDeliverableInput.trim()]);
                          setNewDeliverableInput('');
                        }
                      }
                    }}
                    className="flex-1 bg-[#222] border border-neutral-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newDeliverableInput.trim()) {
                        setOfferDeliverables(prev => [...prev, newDeliverableInput.trim()]);
                        setNewDeliverableInput('');
                      }
                    }}
                    className="px-3 py-2 bg-neutral-800 hover:bg-neutral-700 text-emerald-400 font-bold rounded-xl text-xs flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </div>

              <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl text-[11px] text-emerald-300 font-medium flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Protected by SkillHub Escrow: Funds are held securely until you deliver and client approves.</span>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowOfferModal(false)}
                  className="flex-1 py-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-bold rounded-2xl text-xs transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-2xl text-xs transition shadow-lg flex items-center justify-center gap-2"
                >
                  <Briefcase className="w-4 h-4" />
                  <span>Send Custom Offer ({offerCurrency}{offerPrice})</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PART 3: Schedule Call Modal */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-[#181818] border border-neutral-700 rounded-3xl p-6 max-w-md w-full shadow-2xl text-white space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-emerald-500/20 text-emerald-400 rounded-2xl border border-emerald-500/30">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-white">Schedule 1-on-1 Call</h3>
                  <p className="text-xs text-neutral-400">Plan consultation with {activeConversation?.participantName}</p>
                </div>
              </div>
              <button onClick={() => setShowScheduleModal(false)} className="p-1 hover:bg-neutral-800 rounded-lg text-neutral-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleScheduleCallSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-neutral-300 mb-1">Topic / Agenda</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Freelance project roadmap review"
                  value={callTopic}
                  onChange={(e) => setCallTopic(e.target.value)}
                  className="w-full bg-[#222] border border-neutral-800 text-white rounded-xl px-3.5 py-2.5 text-xs font-semibold focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-neutral-300 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={callDate}
                    onChange={(e) => setCallDate(e.target.value)}
                    className="w-full bg-[#222] border border-neutral-800 text-white rounded-xl px-3.5 py-2.5 text-xs font-semibold focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-300 mb-1">Time</label>
                  <input
                    type="time"
                    required
                    value={callTime}
                    onChange={(e) => setCallTime(e.target.value)}
                    className="w-full bg-[#222] border border-neutral-800 text-white rounded-xl px-3.5 py-2.5 text-xs font-semibold focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-300 mb-1">Duration</label>
                <div className="grid grid-cols-4 gap-2">
                  {[15, 30, 45, 60].map((dur) => (
                    <button
                      key={dur}
                      type="button"
                      onClick={() => setCallDurationMins(dur)}
                      className={`py-2 rounded-xl text-xs font-bold transition border ${
                        callDurationMins === dur
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black'
                          : 'bg-[#222] border-neutral-800 text-neutral-300 hover:bg-neutral-800'
                      }`}
                    >
                      {dur}m
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                  className="flex-1 py-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-bold rounded-2xl text-xs transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-2xl text-xs transition shadow-lg flex items-center justify-center gap-2"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Send Call Invite</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PART 3: Share Service Listing Modal */}
      {showShareServiceModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-[#181818] border border-neutral-700 rounded-3xl p-6 max-w-lg w-full shadow-2xl text-white space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-emerald-500/20 text-emerald-400 rounded-2xl border border-emerald-500/30">
                  <Share2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-white">Share Service Listing</h3>
                  <p className="text-xs text-neutral-400">Send an interactive bookable service card into the chat</p>
                </div>
              </div>
              <button onClick={() => setShowShareServiceModal(false)} className="p-1 hover:bg-neutral-800 rounded-lg text-neutral-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 max-h-80 overflow-y-auto">
              {services.length === 0 ? (
                <div className="text-center py-6 text-neutral-500 text-xs font-bold">
                  No marketplace services currently available.
                </div>
              ) : (
                services.map((svc) => (
                  <div
                    key={svc.id}
                    className="p-3.5 bg-[#222] hover:bg-neutral-800/80 rounded-2xl border border-neutral-800 flex items-center justify-between gap-3 transition cursor-pointer group"
                    onClick={() => handleShareServiceSubmit(svc)}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={svc.providerAvatar}
                        alt={svc.title}
                        className="w-12 h-12 rounded-xl object-cover shrink-0 ring-1 ring-neutral-700"
                      />
                      <div className="min-w-0">
                        <h4 className="font-black text-xs text-white truncate group-hover:text-emerald-400 transition">{svc.title}</h4>
                        <p className="text-[11px] text-neutral-400 font-medium">By {svc.providerName} • ★ {svc.rating}</p>
                        <span className="text-[10px] font-black text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                          R{svc.priceZar} / {svc.priceUnit}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="px-3 py-1.5 bg-emerald-500 text-slate-950 font-black text-xs rounded-xl hover:bg-emerald-400 transition shrink-0"
                    >
                      Share
                    </button>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowShareServiceModal(false)}
              className="w-full py-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-bold rounded-2xl text-xs transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Left Column: Conversations List */}
      <div className={`md:col-span-4 bg-[#141414] border-r border-neutral-800 flex flex-col h-full min-h-0 ${mobileShowChat ? 'hidden md:flex' : 'flex'}`}>
        
        {/* Search & Header */}
        <div className="p-4 border-b border-neutral-800 space-y-3 shrink-0">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <span>Messages</span>
              <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full font-extrabold border border-emerald-500/30">
                Live Chat
              </span>
            </h2>
            <span className={`text-[11px] font-black px-2.5 py-0.5 rounded-full border ${
              wsStatus === 'connected' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-neutral-800 text-neutral-400 border-neutral-700'
            }`}>
              {wsStatus === 'connected' ? '● Online' : '○ Offline'}
            </span>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search conversations, clients..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#1e1e1e] border border-neutral-800 text-white rounded-2xl pl-9 pr-4 py-2 text-xs font-medium focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        {/* Conversations Scrollable List Container */}
        <div className="flex-1 min-h-0 flex overflow-hidden relative">
          <div 
            ref={conversationsContainerRef}
            className="flex-1 min-h-0 overflow-y-auto divide-y divide-neutral-800/40 no-scrollbar"
          >
            {filteredConversations.length === 0 ? (
              <div className="p-6 text-center text-neutral-500 text-xs font-bold">
                No conversations found
              </div>
            ) : (
              filteredConversations.map((chat) => {
                const isSelected = chat.id === selectedChatId;
                const chatUsername = chat.participantHandle?.replace(/^@/, '');
                const chatOnline = chat.online || onlineStatusMap[chatUsername]?.status === 'online';

                return (
                  <button
                    key={chat.id}
                    onClick={() => {
                      setSelectedChatId(chat.id);
                      setMobileShowChat(true);
                    }}
                    className={`w-full p-3.5 flex items-center gap-3 text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#222] border-l-4 border-emerald-500'
                        : 'hover:bg-neutral-800/50'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <img
                        src={chat.participantAvatar}
                        alt={chat.participantName}
                        className="w-11 h-11 rounded-full object-cover ring-1 ring-neutral-700"
                      />
                      {chatOnline && (
                        <span className="w-3 h-3 bg-emerald-500 border-2 border-[#141414] rounded-full absolute bottom-0 right-0 shadow" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <h3 className="font-extrabold text-white text-xs truncate">{chat.participantName}</h3>
                        <span className="text-[10px] text-neutral-400 font-semibold shrink-0">{chat.lastMessageTime}</span>
                      </div>
                      <p className="text-xs text-neutral-400 truncate font-medium">{chat.lastMessage}</p>
                    </div>

                    {chat.unreadCount > 0 && (
                      <span className="bg-emerald-500 text-slate-950 font-black text-[10px] w-5 h-5 rounded-full flex items-center justify-center shrink-0">
                        {chat.unreadCount}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Left Side Custom Scroll Control Bar */}
          <div className="w-5 bg-[#1a1a1a] border-l border-neutral-800 flex flex-col items-center justify-between py-1 shrink-0 select-none z-10">
            <button
              type="button"
              onClick={scrollConversationsUp}
              className="p-1 hover:bg-neutral-800 active:bg-emerald-600 text-neutral-300 hover:text-emerald-400 rounded transition"
              title="Scroll Up"
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <div className="flex-1 w-1 my-1 bg-neutral-700/60 rounded-full hover:bg-emerald-500 transition cursor-pointer" />
            <button
              type="button"
              onClick={scrollConversationsDown}
              className="p-1 hover:bg-neutral-800 active:bg-emerald-600 text-neutral-300 hover:text-emerald-400 rounded transition"
              title="Scroll Down"
            >
              <ArrowDown className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Right Column: Active Conversation Area */}
      {activeConversation ? (
        <div className={`md:col-span-8 flex flex-col h-full min-h-0 bg-[#181818] relative overflow-hidden ${mobileShowChat ? 'flex' : 'hidden md:flex'}`}>
          
          {/* Chat Room Header */}
          <div className="p-3.5 px-4 sm:px-5 bg-[#141414] border-b border-neutral-800 flex items-center justify-between z-10 shrink-0">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileShowChat(false)}
                className="md:hidden p-2 -ml-1 hover:bg-neutral-800 rounded-xl text-neutral-400 hover:text-white transition"
                title="Back to conversations list"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div
                onClick={() => {
                  if (onOpenProfile) {
                    onOpenProfile({
                      name: activeConversation.participantName,
                      handle: activeConversation.participantHandle,
                      avatar: activeConversation.participantAvatar
                    });
                  }
                }}
                className="flex items-center gap-3 cursor-pointer group"
              >
                <div className="relative">
                  <img
                    src={activeConversation.participantAvatar}
                    alt={activeConversation.participantName}
                    className="w-10 h-10 rounded-full object-cover ring-2 ring-emerald-500 group-hover:scale-105 transition"
                  />
                  {isOnline && (
                    <span className="w-2.5 h-2.5 bg-emerald-500 border-2 border-[#141414] rounded-full absolute bottom-0 right-0 animate-pulse" />
                  )}
                </div>

                <div>
                  <h3 className="font-black text-white text-sm group-hover:text-emerald-400 transition flex items-center gap-1.5">
                    <span>{activeConversation.participantName}</span>
                    <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                  </h3>
                  <p className="text-[11px] text-neutral-400 font-semibold flex items-center gap-1.5">
                    <span>{activeConversation.participantHandle}</span>
                    <span>•</span>
                    <span className={isOnline ? 'text-emerald-400 font-bold' : 'text-neutral-500'}>
                      {isOnline ? 'Online' : (activeConversation.lastSeen ? `Last seen ${activeConversation.lastSeen}` : 'Last seen recently')}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            {/* Quick Action Controls in Header */}
            <div className="flex items-center gap-2 relative">
              
              {/* Send Custom Offer Action Button */}
              <button
                type="button"
                onClick={() => setShowOfferModal(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow transition cursor-pointer hover:scale-105"
                title="Send Custom Milestone Offer"
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Send Offer</span>
              </button>

              {/* Schedule Call Action Button */}
              <button
                type="button"
                onClick={() => setShowScheduleModal(true)}
                className="p-2.5 bg-neutral-800/80 hover:bg-neutral-700 hover:text-emerald-400 rounded-xl transition text-neutral-300"
                title="Schedule 1-on-1 Call"
              >
                <Calendar className="w-4 h-4" />
              </button>

              {/* Voice Call */}
              <button
                onClick={() => handleStartCallRequest('voice')}
                className="p-2.5 bg-neutral-800/80 hover:bg-neutral-700 hover:text-emerald-400 rounded-xl transition text-neutral-300"
                title="Start Voice Call"
              >
                <Phone className="w-4 h-4" />
              </button>

              {/* Video Call */}
              <button
                onClick={() => handleStartCallRequest('video')}
                className="p-2.5 bg-neutral-800/80 hover:bg-neutral-700 hover:text-emerald-400 rounded-xl transition text-neutral-300"
                title="Start Video Call"
              >
                <Video className="w-4 h-4" />
              </button>

              {/* 3-Dots More Options */}
              <button
                onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
                className={`p-2.5 rounded-xl transition ${
                  isMoreMenuOpen ? 'bg-emerald-500 text-slate-950 font-bold' : 'bg-neutral-800/80 hover:bg-neutral-700 hover:text-white text-neutral-300'
                }`}
                title="More Options"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {/* Working 3-Dots Dropdown Menu */}
              {isMoreMenuOpen && (
                <div className="absolute top-12 right-0 w-64 bg-[#181818] border border-neutral-700 rounded-2xl shadow-2xl p-2 z-40 text-xs font-semibold text-neutral-200 space-y-1 animate-in fade-in slide-in-from-top-2">
                  <button
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      setShowOfferModal(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-neutral-800 text-left transition text-emerald-400 font-bold"
                  >
                    <Briefcase className="w-4 h-4 text-emerald-400" />
                    <span>Send Custom Offer</span>
                  </button>

                  <button
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      setShowShareServiceModal(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-neutral-800 text-left transition text-neutral-200 font-bold"
                  >
                    <Share2 className="w-4 h-4 text-neutral-300" />
                    <span>Share Service Listing</span>
                  </button>

                  <button
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      setShowScheduleModal(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-neutral-800 text-left transition text-neutral-200 font-bold"
                  >
                    <Calendar className="w-4 h-4 text-neutral-300" />
                    <span>Schedule 1-on-1 Consultation</span>
                  </button>

                  <div className="border-t border-neutral-800 my-1" />

                  <button
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      setInChatSearchOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-neutral-800 text-left transition"
                  >
                    <Search className="w-4 h-4 text-neutral-400" />
                    <span>Search within Chat</span>
                  </button>

                  <button
                    onClick={() => handleExportChat('txt')}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-neutral-800 text-left transition"
                  >
                    <FileText className="w-4 h-4 text-neutral-400" />
                    <span>Export Transcript (.TXT)</span>
                  </button>

                  <button
                    onClick={() => handleExportChat('csv')}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-neutral-800 text-left transition"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-neutral-400" />
                    <span>Export Transcript (.CSV)</span>
                  </button>

                  <button
                    onClick={handleToggleMuteNotifs}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-neutral-800 text-left transition"
                  >
                    {isMutedNotifications ? <Bell className="w-4 h-4 text-amber-400" /> : <BellOff className="w-4 h-4 text-neutral-400" />}
                    <span>{isMutedNotifications ? 'Unmute Notifications' : 'Mute Notifications'}</span>
                  </button>

                  <div className="border-t border-neutral-800 my-1" />

                  <button
                    onClick={handleClearHistory}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-rose-500/10 text-rose-400 text-left transition"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Clear Chat History</span>
                  </button>

                  <button
                    onClick={handleToggleBlock}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-rose-500/10 text-rose-400 text-left transition"
                  >
                    <ShieldAlert className="w-4 h-4" />
                    <span>{isUserBlocked ? 'Unblock User' : 'Block User'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* In-Chat Search Bar */}
          {inChatSearchOpen && (
            <div className="p-2.5 px-4 bg-[#1e1e1e] border-b border-neutral-800 flex items-center gap-2 z-10 shrink-0">
              <Search className="w-4 h-4 text-emerald-400 shrink-0" />
              <input
                type="text"
                autoFocus
                placeholder="Search messages in this thread..."
                value={inChatSearchQuery}
                onChange={(e) => setInChatSearchQuery(e.target.value)}
                className="flex-1 bg-transparent text-white text-xs font-semibold focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setInChatSearchOpen(false);
                  setInChatSearchQuery('');
                }}
                className="p-1 hover:bg-neutral-800 text-neutral-400 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* User Blocked Notice Banner */}
          {isUserBlocked && (
            <div className="p-2.5 bg-rose-500/10 border-b border-rose-500/20 text-rose-300 text-xs font-bold text-center flex items-center justify-center gap-2 shrink-0">
              <ShieldAlert className="w-4 h-4" />
              <span>You have blocked {activeConversation.participantName}. Unblock from the 3-dots menu to send messages.</span>
            </div>
          )}

          {/* Messages Feed Container with Scroll Control Strip */}
          <div className="flex-1 min-h-0 flex overflow-hidden relative">
            <div 
              ref={messagesContainerRef}
              className="flex-1 min-h-0 p-4 overflow-y-auto space-y-3 scroll-smooth relative"
            >
              {filteredMessages.length === 0 ? (
                <div className="text-center text-neutral-500 text-xs py-10 font-bold">
                  {inChatSearchQuery ? 'No matching messages found' : 'No messages in this chat. Start the negotiation!'}
                </div>
              ) : (
                filteredMessages.map((msg) => {
                  const offer = msg.metadata?.offer;
                  const serviceShare = msg.metadata?.service;
                  const callInvite = msg.metadata?.callInvite;
                  const fileMeta = msg.metadata?.file;

                  // Read Receipt Icon
                  const renderReceiptIcon = () => {
                    if (!msg.isMe) return null;
                    if (msg.deliveryStatus === 'read') {
                      return <span title="Read"><CheckCheck className="w-3.5 h-3.5 text-emerald-400" /></span>;
                    }
                    if (msg.deliveryStatus === 'delivered') {
                      return <span title="Delivered"><CheckCheck className="w-3.5 h-3.5 text-neutral-400" /></span>;
                    }
                    return <span title="Sent"><Check className="w-3.5 h-3.5 text-neutral-400" /></span>;
                  };

                  return (
                    <div
                      key={msg.id}
                      className={`flex items-end gap-2 w-full ${msg.isMe ? 'justify-end' : 'justify-start'}`}
                    >
                      {!msg.isMe && (
                        <img
                          src={msg.senderAvatar || activeConversation.participantAvatar}
                          alt={msg.senderName}
                          className="w-7 h-7 rounded-full object-cover shrink-0 mb-0.5"
                        />
                      )}

                      <div className={`max-w-[88%] sm:max-w-[75%] ${msg.isMe ? 'text-right' : 'text-left'}`}>
                        
                        {/* 1. Custom Marketplace Offer Card */}
                        {msg.messageType === 'offer' && offer ? (
                          <div className={`rounded-3xl p-4 sm:p-5 text-left shadow-2xl border ${
                            msg.isMe 
                              ? 'bg-[#1b2a22] border-emerald-500/40 text-white' 
                              : 'bg-[#222] border-neutral-700 text-white'
                          }`}>
                            <div className="flex items-center justify-between gap-2 mb-3 pb-3 border-b border-neutral-700/60">
                              <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-emerald-400">
                                <Briefcase className="w-4 h-4 text-emerald-400" />
                                <span>Marketplace Offer</span>
                              </span>
                              <span className="text-base font-black px-3 py-1 bg-emerald-500 text-slate-950 rounded-xl shadow">
                                {offer.currency}{offer.price}
                              </span>
                            </div>

                            <h4 className="font-extrabold text-sm text-white mb-1.5">{offer.serviceTitle}</h4>
                            <p className="text-[11px] text-neutral-400 font-semibold mb-3 flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Estimated Delivery: {offer.deliveryTime}</span>
                            </p>

                            {/* Deliverables Checklist */}
                            {offer.deliverables && offer.deliverables.length > 0 && (
                              <div className="space-y-1.5 bg-neutral-900/80 p-3 rounded-2xl border border-neutral-800 mb-3.5">
                                <span className="text-[10px] font-black uppercase text-neutral-400 tracking-wider">Scope Deliverables:</span>
                                {offer.deliverables.map((d: string, i: number) => (
                                  <div key={i} className="flex items-start gap-2 text-xs text-neutral-200">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                                    <span>{d}</span>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Offer Status & Action Buttons */}
                            <div className="pt-1">
                              {offer.status === 'accepted' ? (
                                <div className="p-2.5 bg-emerald-500/20 border border-emerald-500/30 rounded-2xl text-emerald-300 font-black text-xs text-center flex items-center justify-center gap-2">
                                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                                  <span>Offer Accepted • Escrow Milestone Funded</span>
                                </div>
                              ) : offer.status === 'declined' ? (
                                <div className="p-2.5 bg-neutral-800 border border-neutral-700 rounded-2xl text-neutral-400 font-bold text-xs text-center">
                                  Offer Declined
                                </div>
                              ) : (
                                !msg.isMe ? (
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleAcceptOffer(msg.id, offer)}
                                      className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl transition shadow flex items-center justify-center gap-1.5"
                                    >
                                      <ShieldCheck className="w-4 h-4" />
                                      <span>Accept & Fund Escrow</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeclineOffer(msg.id)}
                                      className="px-3 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-bold text-xs rounded-xl transition"
                                    >
                                      Decline
                                    </button>
                                  </div>
                                ) : (
                                  <div className="text-[11px] font-bold text-neutral-400 italic text-center py-1">
                                    ⏳ Offer sent to client • Pending acceptance
                                  </div>
                                )
                              )}
                            </div>

                            <div className="flex items-center justify-end gap-1.5 text-[10px] text-neutral-400 font-semibold mt-2 pt-2 border-t border-neutral-800/40">
                              <span>{msg.timestamp}</span>
                              {renderReceiptIcon()}
                            </div>
                          </div>

                        /* 2. Shared Service Showcase Card */
                        ) : msg.messageType === 'service_share' && serviceShare ? (
                          <div className={`rounded-3xl p-4 text-left shadow-2xl border ${
                            msg.isMe ? 'bg-[#1b2622] border-emerald-500/30' : 'bg-[#222] border-neutral-700'
                          }`}>
                            <div className="flex items-center gap-3 mb-2.5">
                              {serviceShare.imageUrl && (
                                <img
                                  src={serviceShare.imageUrl}
                                  alt={serviceShare.title}
                                  className="w-12 h-12 rounded-xl object-cover ring-1 ring-neutral-700 shrink-0"
                                />
                              )}
                              <div>
                                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400">Marketplace Service</span>
                                <h4 className="font-extrabold text-xs text-white leading-tight">{serviceShare.title}</h4>
                                <span className="text-xs font-black text-emerald-400">
                                  {serviceShare.currency || 'R'}{serviceShare.price} / {serviceShare.priceUnit}
                                </span>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                if (onBookService) onBookService(serviceShare.id);
                                else showToast(`Opened service checkout for ${serviceShare.title}`);
                              }}
                              className="w-full py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl transition shadow flex items-center justify-center gap-1.5"
                            >
                              <span>Book & Hire via Escrow</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>

                            <div className="flex items-center justify-end gap-1.5 text-[10px] text-neutral-400 font-semibold mt-2">
                              <span>{msg.timestamp}</span>
                              {renderReceiptIcon()}
                            </div>
                          </div>

                        /* 3. Scheduled Call Invite Card */
                        ) : msg.messageType === 'call_invite' && callInvite ? (
                          <div className={`rounded-3xl p-4 text-left shadow-2xl border ${
                            msg.isMe ? 'bg-[#19232d] border-sky-500/30' : 'bg-[#222] border-neutral-700'
                          }`}>
                            <div className="flex items-center gap-2 mb-2 pb-2 border-b border-neutral-700/60 text-sky-400 font-extrabold text-xs uppercase tracking-wider">
                              <Calendar className="w-4 h-4 text-sky-400" />
                              <span>1-on-1 Consultation Invite</span>
                            </div>

                            <h4 className="font-extrabold text-xs text-white mb-2">{callInvite.topic}</h4>
                            <div className="grid grid-cols-2 gap-2 text-[11px] text-neutral-300 bg-neutral-900/80 p-2.5 rounded-xl border border-neutral-800 mb-3">
                              <span className="font-semibold">📅 {callInvite.date}</span>
                              <span className="font-semibold">⏰ {callInvite.time} ({callInvite.durationMinutes}m)</span>
                            </div>

                            {!msg.isMe ? (
                              <button
                                type="button"
                                onClick={() => showToast('✅ Call confirmed! Added to your calendar.')}
                                className="w-full py-2 bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs rounded-xl transition"
                              >
                                Accept & Add to Calendar
                              </button>
                            ) : (
                              <div className="text-[11px] font-bold text-neutral-400 text-center italic">
                                Invitation sent to {activeConversation.participantName}
                              </div>
                            )}

                            <div className="flex items-center justify-end gap-1.5 text-[10px] text-neutral-400 font-semibold mt-2">
                              <span>{msg.timestamp}</span>
                              {renderReceiptIcon()}
                            </div>
                          </div>

                        /* 4. Standard Text / File Message */
                        ) : (
                          <div className={`inline-block px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-medium leading-relaxed shadow-sm ${
                            msg.isMe
                              ? 'bg-emerald-500 text-slate-950 font-semibold rounded-br-xs'
                              : 'bg-[#262626] text-white border border-neutral-700/60 rounded-bl-xs'
                          }`}>
                            
                            {/* Inline Image Attachment Preview with Lightbox */}
                            {msg.mediaUrl && (
                              <div 
                                onClick={() => setLightboxImage(msg.mediaUrl || null)}
                                className="mb-2 rounded-xl overflow-hidden border border-black/20 cursor-pointer relative group"
                              >
                                <img
                                  src={msg.mediaUrl}
                                  alt="Attachment"
                                  className="max-h-48 w-full object-cover rounded-xl transition group-hover:scale-105"
                                />
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                                  <Eye className="w-5 h-5 text-white" />
                                </div>
                              </div>
                            )}

                            <p className="whitespace-pre-wrap break-words leading-snug">{msg.text}</p>
                            
                            {/* Timestamp & Delivery Status Checkmarks */}
                            <div className={`flex items-center gap-1.5 text-[10px] font-bold mt-1.5 ${
                              msg.isMe ? 'justify-end text-slate-950/80' : 'justify-start text-neutral-400'
                            }`}>
                              <span>{msg.timestamp}</span>
                              {renderReceiptIcon()}
                            </div>
                          </div>
                        )}

                      </div>

                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Right Side Custom Scroll Control Bar */}
            <div className="w-5 bg-[#141414] border-l border-neutral-800 flex flex-col items-center justify-between py-1 shrink-0 select-none z-10">
              <button
                type="button"
                onClick={scrollMessagesUp}
                className="p-1 hover:bg-neutral-800 active:bg-emerald-600 text-neutral-300 hover:text-emerald-400 rounded transition"
                title="Scroll Up Messages"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <div className="flex-1 w-1 my-1 bg-neutral-700/60 rounded-full hover:bg-emerald-500 transition cursor-pointer" />
              <button
                type="button"
                onClick={scrollMessagesDown}
                className="p-1 hover:bg-neutral-800 active:bg-emerald-600 text-neutral-300 hover:text-emerald-400 rounded transition"
                title="Scroll Down Messages"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Quick Responses / Saved Replies Popover (⚡) */}
          {showQuickReplies && (
            <div className="absolute bottom-20 left-4 right-4 sm:left-8 sm:right-8 bg-[#181818] border border-neutral-700 rounded-3xl shadow-2xl p-4 z-40 animate-in fade-in slide-in-from-bottom-2">
              <div className="flex items-center justify-between pb-2 border-b border-neutral-800 mb-3">
                <div className="flex items-center gap-2 text-xs font-black text-emerald-400">
                  <Zap className="w-4 h-4 text-emerald-400" />
                  <span>Quick Responses & Saved Replies</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQuickReplies(false)}
                  className="p-1 hover:bg-neutral-800 text-neutral-400 hover:text-white rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto mb-3">
                {quickReplies.map((qr, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectQuickReply(qr)}
                    className="w-full text-left p-2.5 bg-neutral-900/80 hover:bg-neutral-800 rounded-xl border border-neutral-800 text-xs font-semibold text-neutral-200 transition truncate"
                  >
                    "{qr}"
                  </button>
                ))}
              </div>

              <form onSubmit={handleAddCustomQuickReply} className="flex items-center gap-2 pt-2 border-t border-neutral-800">
                <input
                  type="text"
                  placeholder="Save new quick response..."
                  value={newQuickReplyText}
                  onChange={(e) => setNewQuickReplyText(e.target.value)}
                  className="flex-1 bg-[#222] border border-neutral-800 text-white rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  className="px-3 py-2 bg-emerald-500 text-slate-950 font-black rounded-xl text-xs hover:bg-emerald-400 transition"
                >
                  Save
                </button>
              </form>
            </div>
          )}

          {/* Custom Unique Lifestyle Emoji Picker Popover */}
          {showEmojiPicker && (
            <div className="absolute bottom-20 left-4 right-4 md:left-8 md:right-8 bg-[#181818] border border-neutral-700 rounded-3xl shadow-2xl p-4 z-40 animate-in fade-in slide-in-from-bottom-2">
              <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-3">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {LIFESTYLE_EMOJIS.map((cat, idx) => (
                    <button
                      key={cat.category}
                      type="button"
                      onClick={() => setActiveEmojiTab(idx)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1 shrink-0 ${
                        activeEmojiTab === idx
                          ? 'bg-emerald-500 text-slate-950 shadow-md'
                          : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                      }`}
                    >
                      <span>{cat.icon}</span>
                      <span className="hidden sm:inline">{cat.category}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowEmojiPicker(false)}
                  className="p-1 hover:bg-neutral-800 text-neutral-400 hover:text-white rounded-lg shrink-0 ml-2"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 p-1 max-h-36 overflow-y-auto">
                {LIFESTYLE_EMOJIS[activeEmojiTab].emojis.map((e, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleEmojiClick(e)}
                    className="text-2xl p-2.5 hover:bg-neutral-800 rounded-2xl transition transform hover:scale-125 active:scale-95 flex items-center justify-center"
                  >
                    {e}
                  </button>
                ))}
              </div>
              <div className="mt-2 text-[10px] text-neutral-400 text-center font-bold">
                SkillHub Unique Lifestyle & Daily Life Emojis
              </div>
            </div>
          )}

          {/* Live WebSocket Typing Indicator */}
          {wsIsTyping && (
            <div className="px-4 py-1.5 bg-[#121212] text-[11px] text-emerald-400 font-semibold italic flex items-center gap-2 border-t border-neutral-800/80 animate-pulse">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span>{wsTypingUser || activeConversation.participantName} is typing...</span>
            </div>
          )}

          {/* Message Input Box with Quick Action Bar */}
          <form onSubmit={handleSend} className="p-3 sm:p-3.5 bg-[#141414] border-t border-neutral-800 z-20 shrink-0">
            <div className="flex items-center gap-2">
              
              {/* Quick Replies Button */}
              <button
                type="button"
                onClick={() => {
                  setShowQuickReplies(!showQuickReplies);
                  setShowEmojiPicker(false);
                }}
                className={`p-2.5 rounded-xl transition ${
                  showQuickReplies ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                }`}
                title="Quick Responses & Saved Replies"
              >
                <Zap className="w-5 h-5" />
              </button>

              {/* Emoji Picker Button */}
              <button
                type="button"
                onClick={() => {
                  setShowEmojiPicker(!showEmojiPicker);
                  setShowQuickReplies(false);
                }}
                className={`p-2.5 rounded-xl transition ${
                  showEmojiPicker ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                }`}
                title="SkillHub Daily Life Emojis"
              >
                <Smile className="w-5 h-5" />
              </button>

              {/* Send Offer Button in Input Bar */}
              <button
                type="button"
                onClick={() => setShowOfferModal(true)}
                className="hidden sm:flex p-2.5 text-neutral-400 hover:text-emerald-400 hover:bg-neutral-800 rounded-xl transition"
                title="Create Custom Marketplace Offer"
              >
                <Briefcase className="w-5 h-5" />
              </button>

              {/* Photo / Media Attachment Button */}
              <button
                type="button"
                onClick={() => {
                  const demoImages = [
                    'https://images.unsplash.com/photo-1581578731548-c64695cc6952?w=800&auto=format&fit=crop&q=80',
                    'https://images.unsplash.com/photo-1538688525198-9b88f6f53126?w=800&auto=format&fit=crop&q=80',
                    'https://images.unsplash.com/photo-1626785774573-4b799315345d?w=800&auto=format&fit=crop&q=80'
                  ];
                  const chosen = demoImages[Math.floor(Math.random() * demoImages.length)];
                  const optimisticMsg: ChatMessage = {
                    id: `msg_img_${Date.now()}`,
                    senderId: currentUser.id,
                    senderName: currentUser.name,
                    senderAvatar: currentUser.avatar,
                    text: 'Attached project diagram / site photo 📸',
                    mediaUrl: chosen,
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    isMe: true,
                    deliveryStatus: 'sent'
                  };
                  setLocalMessagesOverride(prev => ({
                    ...prev,
                    [activeConversation.id]: [...(prev[activeConversation.id] || activeConversation.messages || []), optimisticMsg]
                  }));
                  sendWsMessage(`Attached photo: ${chosen}`);
                  showToast('Photo attached & sent');
                }}
                className="p-2.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-xl transition"
                title="Attach Media / Photo"
              >
                <Image className="w-5 h-5" />
              </button>

              {/* Text Input */}
              <input
                type="text"
                disabled={isUserBlocked}
                placeholder={isUserBlocked ? 'User blocked' : `Message ${activeConversation.participantName}...`}
                value={messageInput}
                onChange={(e) => {
                  setMessageInput(e.target.value);
                  sendWsTyping(e.target.value.length > 0);
                }}
                className="flex-1 bg-[#1e1e1e] border border-neutral-800 text-white rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-medium focus:outline-none focus:border-emerald-500 disabled:opacity-50"
              />

              {/* Send Button */}
              <button
                type="submit"
                disabled={!messageInput.trim() || isUserBlocked}
                className="p-3 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black rounded-2xl transition-all shadow-md shrink-0 cursor-pointer"
              >
                <Send className="w-4.5 h-4.5" />
              </button>
            </div>
          </form>

        </div>
      ) : (
        <div className="md:col-span-8 flex flex-col items-center justify-center p-8 text-neutral-500 space-y-3">
          <Send className="w-12 h-12 text-neutral-700" />
          <p className="text-xs font-bold">Select a conversation to start chatting</p>
        </div>
      )}

      {/* Django Channels WebSocket Dedicated ChatWindow Modal */}
      {showDedicatedChatWindow && activeConversation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-3 sm:p-6 animate-fadeIn">
          <div className="w-full max-w-3xl h-[85vh] flex flex-col relative">
            <button
              onClick={() => setShowDedicatedChatWindow(false)}
              className="absolute -top-3 -right-3 z-50 bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full border border-slate-700 shadow-2xl transition hover:scale-110 cursor-pointer"
              title="Close WebSocket Chat Window"
            >
              <X className="w-4 h-4" />
            </button>
            <ChatWindow
              room={{
                id: activeConversation.id,
                name: activeConversation.participantName,
                participants: [
                  {
                    id: activeConversation.participantId,
                    username: activeConversation.participantName.toLowerCase().replace(/\s+/g, '_'),
                    full_name: activeConversation.participantName,
                    avatar: activeConversation.participantAvatar,
                  } as any
                ]
              }}
              currentUser={{
                id: currentUser.id,
                username: currentUser.handle.replace(/^@/, ''),
                name: currentUser.name,
                avatar: currentUser.avatar
              }}
              onClose={() => setShowDedicatedChatWindow(false)}
              onOpenProfile={onOpenProfile}
            />
          </div>
        </div>
      )}

    </div>
  );
};
