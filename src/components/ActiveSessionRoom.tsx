import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Room,
  RoomEvent,
  Track,
  RemoteParticipant,
  RemoteTrackPublication,
  RemoteTrack,
  Participant,
} from 'livekit-client';
import { LiveSession, User } from '../types';
import {
  LiveSessionJoinTokenResponse,
  LiveSessionMessageApi,
  LiveSessionParticipantApi,
} from '../api/types';
import {
  requestLiveSessionToken,
  unlockLiveSessionTicket,
  toggleLiveSessionHandRaise,
  updateLiveSessionStageRole,
  endLiveSessionBroadcast,
  postLiveSessionMessage,
  getLiveSessionWsUrl,
} from '../api/liveSessions';
import { getAccessToken, extractDjangoErrorMessage } from '../api/client';
import {
  Volume2,
  Users,
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  MonitorOff,
  Hand,
  ShieldCheck,
  MessageSquare,
  Send,
  Heart,
  Share2,
  Lock,
  UserPlus,
  UserMinus,
  Radio,
  Wifi,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';

interface ActiveSessionRoomProps {
  session: LiveSession;
  currentUser: User;
  isAuthenticated?: boolean;
  onRequireLogin?: () => void;
  onLeave: () => void;
  onSessionEnded?: (updated: LiveSession) => void;
  onOpenProfile?: (user: Partial<User>) => void;
  onBookService?: (serviceId: string) => void;
}

const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80';

const VideoStreamTile: React.FC<{
  stream: MediaStream | null;
  label: string;
  roleLabel: string;
  avatar: string;
  muted?: boolean;
  isSpeaking?: boolean;
  isCameraOn?: boolean;
  isScreenSharing?: boolean;
}> = ({ stream, label, roleLabel, avatar, muted = false, isSpeaking = false, isCameraOn = false, isScreenSharing = false }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const hasVideo = Boolean(stream && stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled));
    if (videoRef.current) {
      videoRef.current.srcObject = hasVideo ? stream : null;
    }
    if (audioRef.current && !muted) {
      audioRef.current.srcObject = stream;
    }
  }, [stream, muted, isCameraOn, isScreenSharing]);

  const hasLiveVideo = Boolean(
    stream && stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
  );

  return (
    <div
      className={`bg-[#18181b] border p-3.5 rounded-2xl flex flex-col items-center text-center relative transition overflow-hidden ${
        isSpeaking ? 'border-emerald-500 shadow-lg shadow-emerald-500/10' : 'border-neutral-800/90 hover:border-neutral-700'
      }`}
    >
      {!muted && stream && <audio ref={audioRef} autoPlay playsInline className="hidden" />}

      {hasLiveVideo ? (
        <div className="w-full aspect-video rounded-xl overflow-hidden bg-black mb-2.5 border border-neutral-800 relative">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted={muted}
            className="w-full h-full object-cover"
          />
          {isScreenSharing && (
            <span className="absolute top-2 left-2 px-2 py-0.5 bg-cyan-500/90 text-slate-950 font-black text-[9px] rounded uppercase">
              Screen Live
            </span>
          )}
        </div>
      ) : (
        <div className={`relative mb-2.5 mt-1 ${isSpeaking ? 'ring-4 ring-emerald-500 rounded-full' : ''}`}>
          <img
            src={avatar || DEFAULT_AVATAR}
            alt={label}
            className="w-14 h-14 rounded-full object-cover border border-neutral-700"
          />
          {isSpeaking && (
            <span className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-emerald-500 border-2 border-[#18181b] rounded-full" />
          )}
        </div>
      )}

      <h4 className="font-black text-xs text-white truncate max-w-full">{label}</h4>
      <span className="text-[10px] font-bold text-neutral-400 mt-0.5 truncate max-w-full">{roleLabel}</span>
    </div>
  );
};

export const ActiveSessionRoom: React.FC<ActiveSessionRoomProps> = ({
  session,
  currentUser,
  isAuthenticated = false,
  onRequireLogin,
  onLeave,
  onSessionEnded,
  onOpenProfile,
}) => {
  const [connectionInfo, setConnectionInfo] = useState<LiveSessionJoinTokenResponse | null>(null);
  const [connecting, setConnecting] = useState<boolean>(false);
  const [ticketRequired, setTicketRequired] = useState<boolean>(false);
  const [unlockingTicket, setUnlockingTicket] = useState<boolean>(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [participants, setParticipants] = useState<LiveSessionParticipantApi[]>([]);
  const [roomMessages, setRoomMessages] = useState<LiveSessionMessageApi[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isStageFollowed, setIsStageFollowed] = useState(session.isFollowed || false);

  const [isMicOn, setIsMicOn] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isLocalSpeaking, setIsLocalSpeaking] = useState(false);
  const [activeSpeakerIds, setActiveSpeakerIds] = useState<string[]>([]);
  const [hasRaisedHand, setHasRaisedHand] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});

  const lkRoomRef = useRef<Room | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>([{ urls: 'stun:stun.l.google.com:19302' }]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const vadTimerRef = useRef<number | null>(null);

  const showTempBanner = useCallback((msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => {
      setStatusBanner((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const stopMediaTracks = useCallback(() => {
    if (vadTimerRef.current) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setLocalStream(null);
    setIsLocalSpeaking(false);
  }, []);

  const teardownConnections = useCallback(() => {
    if (lkRoomRef.current) {
      lkRoomRef.current.disconnect().catch(() => undefined);
      lkRoomRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
    setRemoteStreams({});
    setWsConnected(false);
    stopMediaTracks();
  }, [stopMediaTracks]);

  const startVoiceActivityDetector = useCallback((stream: MediaStream) => {
    try {
      if (vadTimerRef.current) window.clearInterval(vadTimerRef.current);
      if (audioCtxRef.current) audioCtxRef.current.close().catch(() => undefined);
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx || stream.getAudioTracks().length === 0) return;

      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      vadTimerRef.current = window.setInterval(() => {
        analyser.getByteFrequencyData(dataArray);
        const avg = dataArray.reduce((sum, v) => sum + v, 0) / dataArray.length;
        setIsLocalSpeaking(avg > 18);
      }, 180);
    } catch {
      // Browser audio context blocked or unsupported
    }
  }, []);

  const attachTracksToAllPeers = useCallback((stream: MediaStream | null) => {
    peersRef.current.forEach((pc) => {
      const senders = pc.getSenders();
      if (!stream) {
        senders.forEach((s) => {
          if (s.track) {
            try {
              pc.removeTrack(s);
            } catch {
              // ignore
            }
          }
        });
        return;
      }
      stream.getTracks().forEach((track) => {
        const existing = senders.find((s) => s.track && s.track.kind === track.kind);
        if (existing) {
          existing.replaceTrack(track).catch(() => undefined);
        } else {
          pc.addTrack(track, stream);
        }
      });
    });
  }, []);

  const getOrCreatePeer = useCallback(
    (remoteUserId: string, shouldOffer: boolean) => {
      const existing = peersRef.current.get(remoteUserId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      peersRef.current.set(remoteUserId, pc);

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (stream) {
          setRemoteStreams((prev) => ({ ...prev, [remoteUserId]: stream }));
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'webrtc_ice_candidate',
              target_user_id: remoteUserId,
              candidate: event.candidate,
            })
          );
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'closed' || pc.connectionState === 'failed') {
          peersRef.current.delete(remoteUserId);
          setRemoteStreams((prev) => {
            const copy = { ...prev };
            delete copy[remoteUserId];
            return copy;
          });
        }
      };

      if (shouldOffer) {
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer).then(() => offer))
          .then((offer) => {
            if (wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(
                JSON.stringify({
                  type: 'webrtc_offer',
                  target_user_id: remoteUserId,
                  sdp: offer,
                })
              );
            }
          })
          .catch(() => undefined);
      }

      return pc;
    },
    []
  );

  const connectLiveKitRoom = useCallback(
    async (info: LiveSessionJoinTokenResponse) => {
      if (!info.livekit_url || !info.token) return;
      const room = new Room({ adaptiveStream: true, dynacast: true });
      lkRoomRef.current = room;

      const rebuildRemoteStreams = () => {
        const next: Record<string, MediaStream> = {};
        room.remoteParticipants.forEach((p: RemoteParticipant) => {
          const ms = new MediaStream();
          p.trackPublications.forEach((pub: RemoteTrackPublication) => {
            if (pub.track && pub.track.mediaStreamTrack) {
              ms.addTrack(pub.track.mediaStreamTrack);
            }
          });
          if (ms.getTracks().length > 0) {
            next[p.identity] = ms;
          }
        });
        setRemoteStreams(next);
      };

      room.on(RoomEvent.TrackSubscribed, (_track: RemoteTrack) => rebuildRemoteStreams());
      room.on(RoomEvent.TrackUnsubscribed, () => rebuildRemoteStreams());
      room.on(RoomEvent.ParticipantDisconnected, () => rebuildRemoteStreams());
      room.on(RoomEvent.ActiveSpeakersChanged, (speakers: Participant[]) => {
        setActiveSpeakerIds(speakers.map((s) => s.identity));
      });
      room.on(RoomEvent.Disconnected, () => {
        setWsConnected(false);
      });

      await room.connect(info.livekit_url, info.token);
      setWsConnected(true);
      showTempBanner('Connected to LiveKit SFU WebRTC room');
    },
    [showTempBanner]
  );

  const connectWebRtcSignalingWs = useCallback(
    (info: LiveSessionJoinTokenResponse) => {
      const accessToken = getAccessToken() || '';
      if (!accessToken) return;
      if (info.ice_servers && info.ice_servers.length > 0) {
        iceServersRef.current = info.ice_servers;
      }

      const ws = new WebSocket(getLiveSessionWsUrl(info.session_id, accessToken));
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
      };

      ws.onmessage = async (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'presence_sync' && Array.isArray(payload.participants)) {
            setParticipants(payload.participants);
            const me = payload.participants.find(
              (p: LiveSessionParticipantApi) => String(p.user_id) === String(currentUser.id)
            );
            if (me) {
              setHasRaisedHand(Boolean(me.hand_raised));
            }
            for (const p of payload.participants as LiveSessionParticipantApi[]) {
              if (String(p.user_id) !== String(currentUser.id)) {
                const shouldInitiate = String(currentUser.id) < String(p.user_id);
                getOrCreatePeer(String(p.user_id), shouldInitiate);
              }
            }
          } else if (payload.type === 'webrtc_offer' && payload.from_user_id && payload.sdp) {
            const pc = getOrCreatePeer(String(payload.from_user_id), false);
            await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: 'webrtc_answer',
                  target_user_id: String(payload.from_user_id),
                  sdp: answer,
                })
              );
            }
          } else if (payload.type === 'webrtc_answer' && payload.from_user_id && payload.sdp) {
            const pc = peersRef.current.get(String(payload.from_user_id));
            if (pc) {
              await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
            }
          } else if (payload.type === 'webrtc_ice_candidate' && payload.from_user_id && payload.candidate) {
            const pc = peersRef.current.get(String(payload.from_user_id));
            if (pc) {
              await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
            }
          } else if (payload.type === 'chat_message' && payload.message) {
            setRoomMessages((prev) =>
              prev.some((m) => m.id === payload.message.id) ? prev : [...prev, payload.message]
            );
          } else if (payload.type === 'session_ended') {
            showTempBanner('Host ended the live broadcast. Session archived to Replays.');
            teardownConnections();
          }
        } catch {
          // Ignore malformed WS packets
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
      };
    },
    [currentUser.id, getOrCreatePeer, showTempBanner, teardownConnections]
  );

  const initializeRoomConnection = useCallback(async () => {
    if (!isAuthenticated) {
      setRoomError('Sign in to connect your audio/video stream and join the live stage.');
      return;
    }

    setConnecting(true);
    setRoomError(null);
    setTicketRequired(false);

    try {
      const info = await requestLiveSessionToken(session.id);
      setConnectionInfo(info);
      setParticipants(info.participants || []);
      setRoomMessages(info.messages || []);

      if (info.provider === 'livekit' && info.livekit_url && info.token) {
        await connectLiveKitRoom(info);
      }
      connectWebRtcSignalingWs(info);
    } catch (err: any) {
      const data = err?.response?.data;
      if (err?.response?.status === 403 && data?.ticket_required) {
        setTicketRequired(true);
      } else {
        setRoomError(extractDjangoErrorMessage(err));
      }
    } finally {
      setConnecting(false);
    }
  }, [isAuthenticated, session.id, connectLiveKitRoom, connectWebRtcSignalingWs]);

  useEffect(() => {
    initializeRoomConnection();
    return () => {
      teardownConnections();
    };
  }, [initializeRoomConnection, teardownConnections]);

  const myParticipant = participants.find((p) => String(p.user_id) === String(currentUser.id));
  const isHost = String(currentUser.id) === String(session.hostId) || myParticipant?.role === 'host';
  const canPublish = isHost || myParticipant?.role === 'speaker' || Boolean(connectionInfo?.can_publish);

  const sendMediaStateSync = (patch: { is_muted?: boolean; is_camera_on?: boolean; is_screen_sharing?: boolean }) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'media_state', ...patch }));
    }
  };

  const ensureLocalMedia = async (wantAudio: boolean, wantVideo: boolean): Promise<MediaStream | null> => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setRoomError('Your browser does not support WebRTC microphone/camera capture.');
      return null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: wantAudio ? { echoCancellation: true, noiseSuppression: true } : false,
        video: wantVideo ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false,
      });
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      localStreamRef.current = stream;
      setLocalStream(stream);
      if (wantAudio) startVoiceActivityDetector(stream);
      attachTracksToAllPeers(stream);
      return stream;
    } catch (err: any) {
      setRoomError(err?.message || 'Could not access microphone/camera. Please check browser permissions.');
      return null;
    }
  };

  const handleToggleMic = async () => {
    if (!canPublish) {
      showTempBanner('Raise your hand and ask the host to promote you to Speaker before unmuting.');
      return;
    }
    const nextMic = !isMicOn;

    if (lkRoomRef.current) {
      try {
        await lkRoomRef.current.localParticipant.setMicrophoneEnabled(nextMic);
        setIsMicOn(nextMic);
        sendMediaStateSync({ is_muted: !nextMic });
      } catch (err: any) {
        setRoomError(err?.message || 'Failed to toggle microphone in LiveKit room.');
      }
      return;
    }

    if (nextMic) {
      const stream = await ensureLocalMedia(true, isCameraOn);
      if (!stream) return;
      setIsMicOn(true);
      sendMediaStateSync({ is_muted: false });
    } else {
      if (localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = false;
          t.stop();
        });
      }
      setIsMicOn(false);
      setIsLocalSpeaking(false);
      sendMediaStateSync({ is_muted: true });
    }
  };

  const handleToggleCamera = async () => {
    if (!canPublish) {
      showTempBanner('Only the host and promoted speakers can turn on video.');
      return;
    }
    const nextCam = !isCameraOn;

    if (lkRoomRef.current) {
      try {
        await lkRoomRef.current.localParticipant.setCameraEnabled(nextCam);
        setIsCameraOn(nextCam);
        sendMediaStateSync({ is_camera_on: nextCam });
      } catch (err: any) {
        setRoomError(err?.message || 'Failed to toggle camera in LiveKit room.');
      }
      return;
    }

    if (nextCam) {
      const stream = await ensureLocalMedia(isMicOn, true);
      if (!stream) return;
      setIsCameraOn(true);
      sendMediaStateSync({ is_camera_on: true });
    } else {
      if (localStreamRef.current) {
        localStreamRef.current.getVideoTracks().forEach((t) => {
          t.enabled = false;
          t.stop();
        });
      }
      setIsCameraOn(false);
      sendMediaStateSync({ is_camera_on: false });
    }
  };

  const handleToggleScreenShare = async () => {
    if (!canPublish) {
      showTempBanner('Only speakers and the host can share their screen.');
      return;
    }
    const nextScreen = !isScreenSharing;

    if (lkRoomRef.current) {
      try {
        await lkRoomRef.current.localParticipant.setScreenShareEnabled(nextScreen);
        setIsScreenSharing(nextScreen);
        sendMediaStateSync({ is_screen_sharing: nextScreen });
      } catch (err: any) {
        setRoomError(err?.message || 'Screen share cancelled or unavailable.');
      }
      return;
    }

    if (nextScreen) {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        setRoomError('Screen sharing is not supported in this browser.');
        return;
      }
      try {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        screenStreamRef.current = displayStream;
        const [videoTrack] = displayStream.getVideoTracks();
        if (videoTrack) {
          videoTrack.onended = () => {
            setIsScreenSharing(false);
            sendMediaStateSync({ is_screen_sharing: false });
          };
          const combined = new MediaStream([
            ...(localStreamRef.current?.getAudioTracks() || []),
            videoTrack,
          ]);
          localStreamRef.current = combined;
          setLocalStream(combined);
          attachTracksToAllPeers(combined);
        }
        setIsScreenSharing(true);
        sendMediaStateSync({ is_screen_sharing: true });
      } catch {
        // User cancelled screen share picker
      }
    } else {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      setIsScreenSharing(false);
      sendMediaStateSync({ is_screen_sharing: false });
    }
  };

  const handleToggleRaiseHand = async () => {
    if (!isAuthenticated) {
      onRequireLogin?.();
      return;
    }
    try {
      const res = await toggleLiveSessionHandRaise(session.id);
      setHasRaisedHand(res.hand_raised);
      showTempBanner(
        res.hand_raised
          ? 'Hand raised! The host can now invite you onto the speaker stage.'
          : 'Lowered hand.'
      );
    } catch (err: any) {
      setRoomError(extractDjangoErrorMessage(err));
    }
  };

  const handleChangeStageRole = async (targetUserId: string, role: 'speaker' | 'listener') => {
    try {
      await updateLiveSessionStageRole(session.id, targetUserId, role);
      showTempBanner(role === 'speaker' ? 'Participant promoted to Speaker!' : 'Speaker moved back to Audience.');
    } catch (err: any) {
      setRoomError(extractDjangoErrorMessage(err));
    }
  };

  const handleEndSession = async () => {
    try {
      const updated = await endLiveSessionBroadcast(session.id);
      teardownConnections();
      onSessionEnded?.(updated);
      onLeave();
    } catch (err: any) {
      setRoomError(extractDjangoErrorMessage(err));
    }
  };

  const handleUnlockTicket = async () => {
    setUnlockingTicket(true);
    setRoomError(null);
    try {
      await unlockLiveSessionTicket(session.id);
      setTicketRequired(false);
      await initializeRoomConnection();
    } catch (err: any) {
      setRoomError(extractDjangoErrorMessage(err));
    } finally {
      setUnlockingTicket(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = chatInput.trim();
    if (!content) return;
    if (!isAuthenticated) {
      onRequireLogin?.();
      return;
    }
    setChatInput('');
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'chat_message', content }));
      return;
    }
    try {
      const saved = await postLiveSessionMessage(session.id, content);
      setRoomMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
    } catch (err: any) {
      setRoomError(extractDjangoErrorMessage(err));
    }
  };

  const stageSpeakers =
    participants.length > 0
      ? participants.filter((p) => p.role === 'host' || p.role === 'speaker')
      : session.speakers.map((s) => ({
          id: s.id,
          user_id: s.id,
          username: s.username || s.name,
          name: s.name,
          avatar: s.avatar,
          role: (s.role.toLowerCase() === 'host' ? 'host' : 'speaker') as 'host' | 'speaker',
          hand_raised: false,
          is_muted: Boolean(s.isMuted),
          is_camera_on: Boolean(s.isCameraOn),
          is_screen_sharing: Boolean(s.isScreenSharing),
        }));

  const audienceList =
    participants.length > 0
      ? participants.filter((p) => p.role === 'listener')
      : session.listeners.map((l) => ({
          id: l.id,
          user_id: l.id,
          username: l.username || l.name,
          name: l.name,
          avatar: l.avatar,
          role: 'listener' as const,
          hand_raised: Boolean(l.handRaised),
          is_muted: true,
          is_camera_on: false,
          is_screen_sharing: false,
        }));

  const raisedHandRequests = audienceList.filter((a) => a.hand_raised);

  return (
    <div className="bg-[#18181b] rounded-3xl border border-rose-500/40 p-5 md:p-6 shadow-2xl space-y-5 relative overflow-hidden animate-in fade-in duration-300 text-white">
      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-800 pb-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-1 bg-rose-500/20 text-rose-400 font-black text-[10px] rounded-md uppercase tracking-wider border border-rose-500/40 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
              {session.mediaMode === 'audio' ? 'LIVE AUDIO STAGE' : 'LIVE VIDEO & AUDIO STAGE'}
            </span>
            <span className="px-2.5 py-0.5 bg-neutral-800 text-neutral-300 font-bold text-[10px] rounded-md">
              {session.category}
            </span>
            <span className="px-2.5 py-0.5 bg-cyan-500/15 text-cyan-300 font-bold text-[10px] rounded-md border border-cyan-500/30 flex items-center gap-1">
              <Wifi className="w-3 h-3" />
              {connectionInfo?.provider === 'livekit' ? 'LiveKit SFU' : 'WebRTC P2P Mesh'}
              {wsConnected ? ' • Live' : ''}
            </span>
            {session.isPaid && (
              <span className="px-2.5 py-0.5 bg-emerald-500/20 text-emerald-400 font-extrabold text-[10px] rounded-md border border-emerald-500/30">
                PAID MASTERCLASS ({session.priceCurrency || '$'}{session.priceAmount})
              </span>
            )}
          </div>

          <h2 className="text-xl md:text-2xl font-black text-white tracking-tight">{session.title}</h2>
          {session.subtitle && <p className="text-xs text-neutral-400 font-medium">{session.subtitle}</p>}
        </div>

        {/* Leave Room & Host End Broadcast */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (navigator.clipboard) {
                navigator.clipboard.writeText(window.location.href).catch(() => undefined);
                showTempBanner('Session invite link copied to clipboard.');
              }
            }}
            className="p-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white rounded-xl text-xs font-bold transition"
            title="Share Room Link"
          >
            <Share2 className="w-4 h-4" />
          </button>

          {isHost && session.status === 'live' && (
            <button
              type="button"
              onClick={handleEndSession}
              className="px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-black rounded-xl transition flex items-center gap-1.5"
            >
              <Radio className="w-3.5 h-3.5" />
              <span>End Broadcast</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              teardownConnections();
              onLeave();
            }}
            className="px-4 py-2.5 bg-neutral-800 hover:bg-rose-500/20 hover:text-rose-400 text-neutral-200 text-xs font-bold rounded-xl transition border border-neutral-700"
          >
            Leave Stage
          </button>
        </div>
      </div>

      {/* Status / Error Banners */}
      {statusBanner && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusBanner}</span>
        </div>
      )}

      {roomError && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{roomError}</span>
          </div>
          {!isAuthenticated && onRequireLogin && (
            <button
              type="button"
              onClick={onRequireLogin}
              className="px-3 py-1.5 bg-emerald-500 text-slate-950 font-black rounded-lg text-xs shrink-0"
            >
              Sign In
            </button>
          )}
        </div>
      )}

      {/* Paid Masterclass Ticket Gate */}
      {ticketRequired ? (
        <div className="bg-[#121214] border border-emerald-500/40 rounded-2xl p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-400">
            <Lock className="w-7 h-7" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-lg font-black text-white">Paid Masterclass Access Required</h3>
            <p className="text-xs text-neutral-400">
              Unlock this live WebRTC masterclass ({session.priceCurrency || '$'}{session.priceAmount}) to stream audio, video, screen shares, and ask live Q&amp;A questions.
            </p>
          </div>
          <button
            type="button"
            disabled={unlockingTicket}
            onClick={handleUnlockTicket}
            className="px-6 py-3 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-black text-xs rounded-2xl shadow-lg shadow-emerald-500/20 transition"
          >
            {unlockingTicket
              ? 'Unlocking Pass...'
              : `Unlock Masterclass Pass (${session.priceCurrency || '$'}${session.priceAmount})`}
          </button>
        </div>
      ) : (
        <>
          {/* Main Stage Grid: Speakers + Live Chat Sidebar */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Speakers Stage & Audience */}
            <div className="lg:col-span-2 space-y-5">
              {/* Speakers Stage Grid */}
              <div className="bg-[#121214] p-5 rounded-2xl border border-neutral-800">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xs font-black text-neutral-300 uppercase tracking-wider flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-emerald-400" />
                    <span>Speakers on Stage ({stageSpeakers.length})</span>
                  </h3>
                  <span className="text-[11px] text-neutral-500">
                    {connecting ? 'Connecting WebRTC...' : 'Real-Time Encrypted Media'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {stageSpeakers.map((spk) => {
                    const isMe = String(spk.user_id) === String(currentUser.id);
                    const stream = isMe ? localStream : remoteStreams[String(spk.user_id)] || null;
                    const speaking = isMe
                      ? isLocalSpeaking
                      : activeSpeakerIds.includes(String(spk.user_id)) || (!spk.is_muted && spk.role === 'host');
                    return (
                      <div key={spk.user_id} className="relative group">
                        <VideoStreamTile
                          stream={stream}
                          label={isMe ? `${spk.name} (You)` : spk.name}
                          roleLabel={spk.role === 'host' ? 'Host' : 'Speaker'}
                          avatar={spk.avatar}
                          muted={isMe}
                          isSpeaking={speaking}
                          isCameraOn={isMe ? isCameraOn : spk.is_camera_on}
                          isScreenSharing={isMe ? isScreenSharing : spk.is_screen_sharing}
                        />
                        {isHost && !isMe && (
                          <button
                            type="button"
                            onClick={() => handleChangeStageRole(String(spk.user_id), 'listener')}
                            className="mt-1.5 w-full py-1 bg-neutral-800 hover:bg-rose-500/20 text-neutral-300 hover:text-rose-300 text-[10px] font-bold rounded-lg flex items-center justify-center gap-1 transition"
                          >
                            <UserMinus className="w-3 h-3" />
                            <span>Move to Audience</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Host Raised Hand Queue */}
              {isHost && raisedHandRequests.length > 0 && (
                <div className="bg-amber-500/10 border border-amber-500/30 p-4 rounded-2xl space-y-2.5">
                  <h4 className="text-xs font-black text-amber-300 uppercase tracking-wider flex items-center gap-2">
                    <Hand className="w-4 h-4" />
                    <span>Speaker Requests ({raisedHandRequests.length})</span>
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {raisedHandRequests.map((reqUser) => (
                      <div
                        key={reqUser.user_id}
                        className="flex items-center gap-2.5 bg-[#121214] border border-amber-500/30 px-3 py-1.5 rounded-xl text-xs"
                      >
                        <img
                          src={reqUser.avatar || DEFAULT_AVATAR}
                          alt={reqUser.name}
                          className="w-5 h-5 rounded-full object-cover"
                        />
                        <span className="font-bold text-white">{reqUser.name}</span>
                        <button
                          type="button"
                          onClick={() => handleChangeStageRole(String(reqUser.user_id), 'speaker')}
                          className="px-2.5 py-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-lg text-[10px] flex items-center gap-1"
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>Invite to Stage</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Host Spotlight Card */}
              <div className="bg-gradient-to-r from-emerald-950/30 to-neutral-900 border border-emerald-500/30 p-4 rounded-2xl flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <img
                    src={session.hostAvatar || DEFAULT_AVATAR}
                    alt={session.hostName}
                    className="w-11 h-11 rounded-full object-cover border-2 border-emerald-400"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenProfile?.({ id: session.hostId, name: session.hostName, avatar: session.hostAvatar })
                        }
                        className="font-extrabold text-xs text-white hover:text-emerald-400 underline underline-offset-2 transition"
                      >
                        {session.hostName}
                      </button>
                      <span className="px-1.5 py-0.2 bg-emerald-500/20 text-emerald-400 text-[10px] font-black rounded">
                        ★ {session.hostRating || 4.9}
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-400">{session.hostRole}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsStageFollowed(!isStageFollowed)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 bg-neutral-800 hover:bg-neutral-700 text-white border border-neutral-700"
                  >
                    <Heart className={`w-3.5 h-3.5 ${isStageFollowed ? 'fill-rose-500 text-rose-500' : ''}`} />
                    <span>{isStageFollowed ? 'Following Host' : 'Follow Host'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenProfile?.({ id: session.hostId, name: session.hostName, avatar: session.hostAvatar })
                    }
                    className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow-md transition"
                  >
                    View Full Profile
                  </button>
                </div>
              </div>

              {/* Audience Section */}
              <div className="bg-[#121214] p-4 rounded-2xl border border-neutral-800">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-black text-neutral-400 uppercase tracking-wider flex items-center gap-2">
                    <Users className="w-4 h-4 text-cyan-400" />
                    <span>Audience ({audienceList.length})</span>
                  </h3>
                </div>

                <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto">
                  {audienceList.length > 0 ? (
                    audienceList.map((lst) => (
                      <div
                        key={lst.user_id}
                        className={`flex items-center gap-1.5 px-3 py-1 bg-[#18181b] border rounded-full text-xs font-bold ${
                          lst.hand_raised ? 'border-amber-500/60 text-amber-300' : 'border-neutral-800 text-neutral-300'
                        }`}
                      >
                        <img
                          src={lst.avatar || DEFAULT_AVATAR}
                          alt={lst.name}
                          className="w-4 h-4 rounded-full object-cover"
                        />
                        <span>{lst.name}</span>
                        {lst.hand_raised && <Hand className="w-3 h-3 text-amber-400" />}
                      </div>
                    ))
                  ) : (
                    <span className="text-xs text-neutral-500 italic">
                      Audience members appear here when listeners join the room.
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right Col: Live Chat & Q&A */}
            <div className="bg-[#121214] p-4 rounded-2xl border border-neutral-800 flex flex-col h-[500px]">
              <div className="flex items-center justify-between border-b border-neutral-800 pb-3 mb-3">
                <h4 className="text-xs font-black text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-emerald-400" />
                  <span>Session Live Chat</span>
                </h4>
                <span className="text-[10px] text-neutral-500 font-semibold">{roomMessages.length} messages</span>
              </div>

              <div className="flex-1 overflow-y-auto space-y-3 pr-1 text-xs">
                {roomMessages.map((msg) => (
                  <div key={msg.id} className="space-y-1">
                    <div className="flex items-center gap-1.5">
                      <img
                        src={msg.sender_avatar || DEFAULT_AVATAR}
                        alt={msg.sender_name}
                        className="w-4 h-4 rounded-full object-cover"
                      />
                      <span className="font-bold text-white text-[11px]">{msg.sender_name}</span>
                      {msg.is_host && (
                        <span className="px-1 py-0.2 bg-rose-500/20 text-rose-400 font-black text-[9px] rounded uppercase">
                          Host
                        </span>
                      )}
                      <span className="text-[10px] text-neutral-500 ml-auto">
                        {msg.created_at ? new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                      </span>
                    </div>
                    <p className="text-neutral-300 pl-5 text-xs leading-relaxed">{msg.content}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSendMessage} className="pt-3 border-t border-neutral-800 flex gap-2">
                <input
                  type="text"
                  placeholder="Ask a question or share thoughts..."
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  className="flex-1 px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-xl text-white text-xs focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  className="p-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl transition"
                  title="Send Message"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>

          {/* Bottom Audio/Video Interaction Dock */}
          <div className="pt-4 border-t border-neutral-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleMic}
                className={`px-4 py-2.5 rounded-2xl font-bold text-xs flex items-center gap-2 transition-all ${
                  isMicOn
                    ? 'bg-emerald-500 text-slate-950 font-black shadow-lg shadow-emerald-500/20'
                    : 'bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-700'
                }`}
              >
                {isMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                <span>{isMicOn ? 'Mic Live' : 'Mic Muted'}</span>
              </button>

              {session.mediaMode !== 'audio' && (
                <>
                  <button
                    type="button"
                    onClick={handleToggleCamera}
                    className={`px-4 py-2.5 rounded-2xl font-bold text-xs flex items-center gap-2 transition-all ${
                      isCameraOn
                        ? 'bg-cyan-500 text-slate-950 font-black shadow-lg shadow-cyan-500/20'
                        : 'bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-700'
                    }`}
                  >
                    {isCameraOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                    <span>{isCameraOn ? 'Camera On' : 'Camera Off'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleScreenShare}
                    className={`px-4 py-2.5 rounded-2xl font-bold text-xs flex items-center gap-2 transition-all ${
                      isScreenSharing
                        ? 'bg-indigo-500 text-white font-black shadow-lg shadow-indigo-500/20'
                        : 'bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-700'
                    }`}
                  >
                    {isScreenSharing ? <MonitorOff className="w-4 h-4" /> : <MonitorUp className="w-4 h-4" />}
                    <span>{isScreenSharing ? 'Stop Share' : 'Share Screen'}</span>
                  </button>
                </>
              )}

              {!isHost && (
                <button
                  type="button"
                  onClick={handleToggleRaiseHand}
                  className={`px-4 py-2.5 rounded-2xl font-bold text-xs flex items-center gap-2 transition-all ${
                    hasRaisedHand
                      ? 'bg-amber-500 text-slate-950 font-black shadow-lg shadow-amber-500/20'
                      : 'bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-700'
                  }`}
                >
                  <Hand className="w-4 h-4" />
                  <span>{hasRaisedHand ? 'Hand Raised' : 'Raise Hand to Speak'}</span>
                </button>
              )}
            </div>

            <div className="text-xs text-neutral-400 font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>
                {Object.keys(remoteStreams).length > 0
                  ? `${Object.keys(remoteStreams).length} active WebRTC stream(s)`
                  : 'End-to-End Encrypted WebRTC Stage'}
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
