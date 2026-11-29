import json
import logging
from django.utils import timezone
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from channels.db import database_sync_to_async
from django.contrib.auth.models import AnonymousUser
from .models import ChatRoom, Message, Notification, User, LiveSession, LiveSessionParticipant, LiveSessionMessage

logger = logging.getLogger('skillhub.chat')


class ChatConsumer(AsyncJsonWebsocketConsumer):
    """
    WebSocket consumer handling real-time direct chat and marketplace negotiations between SkillHub ZA users.
    Supports connect, disconnect, message persistence, typing indicators, delivery/read receipts,
    custom offers, and online/last seen status.
    """

    async def connect(self):
        self.room_id = self.scope['url_route']['kwargs']['room_id']
        self.room_group_name = f'chat_{self.room_id}'
        self.user = self.scope.get('user', AnonymousUser())

        # Reject unauthenticated or expired-token connections with explicit close code 4001
        if not self.user or not self.user.is_authenticated:
            auth_reason = self.scope.get('auth_error', 'unauthenticated')
            logger.warning(
                'ws_auth_failed room_id=%s reason=%s',
                self.room_id,
                auth_reason,
            )
            await self.close(code=4001)
            return

        # Validate room membership (supports ChatRoom ID or direct target User ID)
        resolved_room_id = await self.resolve_room_for_user(self.user, self.room_id)
        if resolved_room_id is None:
            logger.warning(
                'ws_forbidden user_id=%s username=%s room_id=%s',
                self.user.pk,
                self.user.username,
                self.room_id,
            )
            await self.close(code=4003)
            return

        self.resolved_room_id = resolved_room_id
        self.room_group_name = f'chat_{self.resolved_room_id}'

        # Join the channel layer room group
        await self.channel_layer.group_add(
            self.room_group_name,
            self.channel_name
        )

        await self.accept()

        logger.info(
            'ws_connect user_id=%s username=%s room_id=%s',
            self.user.pk,
            self.user.username,
            self.resolved_room_id,
        )

        # Update last seen and mark incoming messages as delivered
        if self.user and self.user.is_authenticated:
            await self.update_user_last_seen(self.user)
            await self.mark_messages_delivered(self.user, self.resolved_room_id)

        # Broadcast user online status
        await self.channel_layer.group_send(
            self.room_group_name,
            {
                'type': 'user.status',
                'username': self.user.username if self.user.is_authenticated else 'Guest',
                'status': 'online',
                'last_seen': timezone.now().isoformat(),
            }
        )

        # Send connection confirmation to client
        await self.send_json({
            'type': 'connection_established',
            'room_id': str(self.resolved_room_id),
            'user': self.user.username if self.user.is_authenticated else 'Guest',
            'message': 'Connected to SkillHub ZA real-time chat room.'
        })

    async def disconnect(self, close_code):
        if hasattr(self, 'room_group_name'):
            if self.user and self.user.is_authenticated:
                logger.info(
                    'ws_disconnect user_id=%s username=%s room_id=%s close_code=%s',
                    self.user.pk,
                    self.user.username,
                    getattr(self, 'resolved_room_id', self.room_id),
                    close_code,
                )
                await self.update_user_last_seen(self.user)
                # Broadcast user offline status
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        'type': 'user.status',
                        'username': self.user.username,
                        'status': 'offline',
                        'last_seen': timezone.now().isoformat(),
                    }
                )

            await self.channel_layer.group_discard(
                self.room_group_name,
                self.channel_name
            )

    async def receive_json(self, content):
        """
        Handle incoming JSON messages from client.
        Supported events:
          - "chat_message" / "send_offer" / "share_service" / "schedule_call"
          - "typing"
          - "message_read"
          - "update_offer_status"
        """
        event_type = content.get('type', 'chat_message')
        active_room_id = getattr(self, 'resolved_room_id', self.room_id)

        if event_type in ('chat_message', 'send_offer', 'share_service', 'schedule_call'):
            text = (content.get('message') or content.get('content') or '').strip()
            message_type = content.get('message_type') or ('offer' if event_type == 'send_offer' else 'text')
            metadata = content.get('metadata') or {}

            if not text and not metadata:
                return

            # Persist message to database asynchronously
            saved_msg = await self.save_message(self.user, active_room_id, text, message_type, metadata)

            logger.info(
                'ws_message_sent user_id=%s room_id=%s message_id=%s message_type=%s',
                self.user.pk if self.user and self.user.is_authenticated else None,
                active_room_id,
                saved_msg['id'],
                saved_msg['message_type'],
            )

            # Broadcast message to all clients in the room group
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': 'chat.message',
                    'id': str(saved_msg['id']),
                    'room_id': str(active_room_id),
                    'message': saved_msg['content'],
                    'content': saved_msg['content'],
                    'message_type': saved_msg['message_type'],
                    'delivery_status': saved_msg['delivery_status'],
                    'metadata': saved_msg['metadata'],
                    'sender': saved_msg['sender'],
                    'timestamp': saved_msg['timestamp'],
                }
            )

        elif event_type == 'typing':
            is_typing = bool(content.get('is_typing', False))
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': 'chat.typing',
                    'room_id': str(active_room_id),
                    'username': self.user.username if self.user.is_authenticated else 'Member',
                    'is_typing': is_typing,
                }
            )

        elif event_type == 'message_read':
            # Mark messages read in database and broadcast receipt
            message_ids = content.get('message_ids') or []
            if self.user and self.user.is_authenticated:
                await self.mark_messages_read(self.user, active_room_id, message_ids)
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {
                        'type': 'chat.read',
                        'room_id': str(active_room_id),
                        'message_ids': message_ids,
                        'reader_username': self.user.username,
                    }
                )

        elif event_type == 'update_offer_status':
            message_id = content.get('message_id')
            new_status = content.get('status')  # 'accepted', 'declined', 'paid'
            if message_id and new_status:
                updated = await self.update_offer_db_status(message_id, new_status)
                if updated:
                    await self.channel_layer.group_send(
                        self.room_group_name,
                        {
                            'type': 'chat.offer_status',
                            'room_id': str(active_room_id),
                            'message_id': message_id,
                            'status': new_status,
                            'metadata': updated.get('metadata', {}),
                        }
                    )

    async def chat_message(self, event):
        """Group handler: Deliver chat message to connected WebSocket client"""
        await self.send_json({
            'type': 'chat_message',
            'id': event.get('id'),
            'room_id': event.get('room_id'),
            'message': event.get('message'),
            'content': event.get('content'),
            'message_type': event.get('message_type', 'text'),
            'delivery_status': event.get('delivery_status', 'delivered'),
            'metadata': event.get('metadata', {}),
            'sender': event.get('sender'),
            'timestamp': event.get('timestamp'),
        })

    async def chat_typing(self, event):
        """Group handler: Deliver typing status to other connected participants"""
        if not self.user.is_authenticated or event.get('username') != self.user.username:
            await self.send_json({
                'type': 'typing',
                'room_id': event.get('room_id'),
                'username': event.get('username'),
                'is_typing': event.get('is_typing'),
            })

    async def chat_read(self, event):
        """Group handler: Deliver read receipts to connected WebSocket client"""
        await self.send_json({
            'type': 'message_read',
            'room_id': event.get('room_id'),
            'message_ids': event.get('message_ids'),
            'reader_username': event.get('reader_username'),
        })

    async def chat_offer_status(self, event):
        """Group handler: Deliver offer status updates to connected WebSocket client"""
        await self.send_json({
            'type': 'offer_status_updated',
            'room_id': event.get('room_id'),
            'message_id': event.get('message_id'),
            'status': event.get('status'),
            'metadata': event.get('metadata'),
        })

    async def user_status(self, event):
        """Group handler: Deliver user online/offline status update"""
        await self.send_json({
            'type': 'user_status',
            'username': event.get('username'),
            'status': event.get('status'),
            'last_seen': event.get('last_seen'),
        })

    @database_sync_to_async
    def resolve_room_for_user(self, user, room_or_user_id):
        if not user or not user.is_authenticated:
            return None
        try:
            room = ChatRoom.objects.get(pk=room_or_user_id)
            if room.participants.filter(pk=user.pk).exists():
                return room.pk
            return None
        except (ChatRoom.DoesNotExist, ValueError):
            # Fallback: allow connecting by target user ID for 1-on-1 direct chats
            try:
                other_user = User.objects.get(pk=room_or_user_id)
                if other_user.pk == user.pk:
                    return None
                room = (
                    ChatRoom.objects.filter(participants=user)
                    .filter(participants=other_user)
                    .first()
                )
                if not room:
                    room = ChatRoom.objects.create(name=f"{user.username} & {other_user.username}")
                    room.participants.add(user, other_user)
                return room.pk
            except (User.DoesNotExist, ValueError):
                return None

    @database_sync_to_async
    def update_user_last_seen(self, user):
        if user and user.is_authenticated:
            User.objects.filter(pk=user.pk).update(last_seen=timezone.now())

    @database_sync_to_async
    def mark_messages_delivered(self, user, room_id):
        Message.objects.filter(
            room_id=room_id,
            delivery_status='sent'
        ).exclude(sender=user).update(delivery_status='delivered')

    @database_sync_to_async
    def mark_messages_read(self, user, room_id, message_ids=None):
        qs = Message.objects.filter(room_id=room_id).exclude(sender=user)
        if message_ids:
            qs = qs.filter(pk__in=message_ids)
        qs.update(delivery_status='read', is_read=True)

    @database_sync_to_async
    def update_offer_db_status(self, message_id, new_status):
        try:
            msg = Message.objects.get(pk=message_id)
            meta = dict(msg.metadata or {})
            if 'offer' in meta:
                meta['offer']['status'] = new_status
            meta['status'] = new_status
            msg.metadata = meta
            msg.save(update_fields=['metadata'])
            return {'id': msg.id, 'metadata': msg.metadata}
        except Message.DoesNotExist:
            return None

    @database_sync_to_async
    def save_message(self, user, room_id, content, message_type='text', metadata=None):
        room = ChatRoom.objects.get(pk=room_id)
        msg = Message.objects.create(
            room=room,
            sender=user,
            content=content,
            text=content,
            message_type=message_type,
            delivery_status='delivered',
            metadata=metadata or {},
        )
        room.save(update_fields=['updated_at'])
        avatar_url = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80'
        if getattr(user, 'avatar_url', None):
            avatar_url = user.avatar_url
        elif getattr(user, 'avatar', None):
            try:
                avatar_url = user.avatar.url
            except Exception:
                avatar_url = str(user.avatar)

        return {
            'id': msg.id,
            'content': msg.content,
            'message_type': msg.message_type,
            'delivery_status': msg.delivery_status,
            'metadata': msg.metadata,
            'timestamp': msg.timestamp.isoformat(),
            'sender': {
                'id': user.id,
                'username': user.username,
                'full_name': user.get_full_name() or user.username,
                'avatar': avatar_url,
            }
        }


class NotificationConsumer(AsyncJsonWebsocketConsumer):
    """
    Authenticated WebSocket consumer pushing real-time notifications to a user's
    personal channel group (`notifications_<user_id>`).
    """

    async def connect(self):
        self.user = self.scope.get('user', AnonymousUser())
        if not self.user or not self.user.is_authenticated:
            auth_reason = self.scope.get('auth_error', 'unauthenticated')
            logger.warning('ws_notifications_auth_failed reason=%s', auth_reason)
            await self.close(code=4001)
            return

        self.group_name = f'notifications_{self.user.pk}'
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

        unread_count = await self.get_unread_count(self.user.pk)
        logger.info('ws_notifications_connect user_id=%s unread_count=%s', self.user.pk, unread_count)

        await self.send_json({
            'type': 'connection_established',
            'user_id': str(self.user.pk),
            'unread_count': unread_count,
            'message': 'Connected to SkillHub ZA real-time notifications stream.',
        })

    async def disconnect(self, close_code):
        if hasattr(self, 'group_name'):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive_json(self, content):
        if not self.user or not self.user.is_authenticated:
            return

        action = content.get('type')
        if action == 'mark_read':
            notification_id = content.get('notification_id') or content.get('id')
            if notification_id:
                unread_count = await self.mark_notification_read(self.user.pk, notification_id)
                await self.channel_layer.group_send(
                    self.group_name,
                    {
                        'type': 'notifications.read_sync',
                        'notification_id': str(notification_id),
                        'mark_all': False,
                        'unread_count': unread_count,
                    },
                )
        elif action == 'mark_all_read':
            unread_count = await self.mark_all_notifications_read(self.user.pk)
            await self.channel_layer.group_send(
                self.group_name,
                {
                    'type': 'notifications.read_sync',
                    'notification_id': None,
                    'mark_all': True,
                    'unread_count': unread_count,
                },
            )

    async def notification_created(self, event):
        await self.send_json({
            'type': 'notification_created',
            'notification': event.get('notification'),
            'unread_count': event.get('unread_count'),
        })

    async def notifications_read_sync(self, event):
        await self.send_json({
            'type': 'notifications_read_sync',
            'notification_id': event.get('notification_id'),
            'mark_all': bool(event.get('mark_all', False)),
            'unread_count': event.get('unread_count', 0),
        })

    @database_sync_to_async
    def get_unread_count(self, user_id):
        return Notification.objects.filter(recipient_id=user_id, is_read=False).count()

    @database_sync_to_async
    def mark_notification_read(self, user_id, notification_id):
        Notification.objects.filter(pk=notification_id, recipient_id=user_id, is_read=False).update(is_read=True)
        return Notification.objects.filter(recipient_id=user_id, is_read=False).count()

    @database_sync_to_async
    def mark_all_notifications_read(self, user_id):
        Notification.objects.filter(recipient_id=user_id, is_read=False).update(is_read=True)
        return 0


class LiveSessionConsumer(AsyncJsonWebsocketConsumer):
    """
    Authenticated WebSocket consumer for Live Audio/Video Session signaling:
    - WebRTC SDP offer/answer & ICE candidate relay (mesh fallback)
    - Server-authoritative participant roster, hand-raise queue, speaker promotion/demotion
    - Live media state updates (muted, camera, screen share) and persistent Q&A chat
    """

    async def connect(self):
        self.session_id = self.scope['url_route']['kwargs']['session_id']
        self.group_name = f'live_session_{self.session_id}'
        self.user = self.scope.get('user', AnonymousUser())

        if not self.user or not self.user.is_authenticated:
            await self.close(code=4001)
            return

        can_join = await self.verify_and_join_participant(self.session_id, self.user)
        if not can_join:
            await self.close(code=4003)
            return

        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

        roster = await self.get_roster(self.session_id)
        await self.channel_layer.group_send(
            self.group_name,
            {
                'type': 'session.presence_sync',
                'participants': roster,
                'joined_user_id': str(self.user.pk),
            },
        )

    async def disconnect(self, close_code):
        if hasattr(self, 'group_name'):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive_json(self, content):
        if not self.user or not self.user.is_authenticated:
            return
        event_type = content.get('type')

        if event_type in ('webrtc_offer', 'webrtc_answer', 'webrtc_ice_candidate'):
            target_user_id = str(content.get('target_user_id') or '')
            if not target_user_id:
                return
            await self.channel_layer.group_send(
                self.group_name,
                {
                    'type': 'session.webrtc_signal',
                    'signal_type': event_type,
                    'from_user_id': str(self.user.pk),
                    'target_user_id': target_user_id,
                    'sdp': content.get('sdp'),
                    'candidate': content.get('candidate'),
                },
            )
        elif event_type == 'media_state':
            roster = await self.update_media_state(
                self.session_id,
                self.user.pk,
                is_muted=content.get('is_muted'),
                is_camera_on=content.get('is_camera_on'),
                is_screen_sharing=content.get('is_screen_sharing'),
            )
            await self.channel_layer.group_send(
                self.group_name,
                {'type': 'session.presence_sync', 'participants': roster},
            )
        elif event_type == 'hand_raise':
            roster = await self.set_hand_raise(self.session_id, self.user.pk, bool(content.get('hand_raised')))
            await self.channel_layer.group_send(
                self.group_name,
                {'type': 'session.presence_sync', 'participants': roster},
            )
        elif event_type == 'stage_role_change':
            target_id = content.get('user_id')
            new_role = content.get('role')
            roster = await self.host_set_role(self.session_id, self.user.pk, target_id, new_role)
            if roster is not None:
                await self.channel_layer.group_send(
                    self.group_name,
                    {'type': 'session.presence_sync', 'participants': roster},
                )
        elif event_type == 'chat_message':
            text = (content.get('content') or content.get('message') or '').strip()
            if text:
                saved = await self.save_session_message(self.session_id, self.user, text)
                await self.channel_layer.group_send(
                    self.group_name,
                    {'type': 'session.chat_message', 'message': saved},
                )

    async def session_presence_sync(self, event):
        await self.send_json({
            'type': 'presence_sync',
            'participants': event.get('participants', []),
            'joined_user_id': event.get('joined_user_id'),
        })

    async def session_webrtc_signal(self, event):
        if str(self.user.pk) == str(event.get('target_user_id')):
            await self.send_json({
                'type': event.get('signal_type'),
                'from_user_id': event.get('from_user_id'),
                'target_user_id': event.get('target_user_id'),
                'sdp': event.get('sdp'),
                'candidate': event.get('candidate'),
            })

    async def session_chat_message(self, event):
        await self.send_json({
            'type': 'chat_message',
            'message': event.get('message'),
        })

    @database_sync_to_async
    def verify_and_join_participant(self, session_id, user):
        session = LiveSession.objects.filter(pk=session_id).first()
        if not session:
            return False
        if session.is_paid and session.host_id != user.id:
            if not session.ticket_holders.filter(pk=user.id).exists():
                return False
        role = 'host' if session.host_id == user.id else 'listener'
        LiveSessionParticipant.objects.get_or_create(
            session=session,
            user=user,
            defaults={'role': role, 'is_muted': role == 'listener'},
        )
        return True

    @database_sync_to_async
    def get_roster(self, session_id):
        parts = LiveSessionParticipant.objects.filter(session_id=session_id).select_related('user').order_by('joined_at')
        return [
            {
                'id': str(p.pk),
                'user_id': str(p.user_id),
                'username': p.user.username,
                'name': p.user.get_full_name() or p.user.username,
                'avatar': p.user.avatar.url if getattr(p.user, 'avatar', None) else (getattr(p.user, 'avatar_url', '') or ''),
                'role': p.role,
                'hand_raised': p.hand_raised,
                'is_muted': p.is_muted,
                'is_camera_on': p.is_camera_on,
                'is_screen_sharing': p.is_screen_sharing,
            }
            for p in parts
        ]

    @database_sync_to_async
    def update_media_state(self, session_id, user_id, is_muted=None, is_camera_on=None, is_screen_sharing=None):
        p = LiveSessionParticipant.objects.filter(session_id=session_id, user_id=user_id).first()
        if p and p.role in ('host', 'speaker'):
            if is_muted is not None:
                p.is_muted = bool(is_muted)
            if is_camera_on is not None:
                p.is_camera_on = bool(is_camera_on)
            if is_screen_sharing is not None:
                p.is_screen_sharing = bool(is_screen_sharing)
            p.save()
        parts = LiveSessionParticipant.objects.filter(session_id=session_id).select_related('user').order_by('joined_at')
        return [
            {
                'id': str(item.pk),
                'user_id': str(item.user_id),
                'username': item.user.username,
                'name': item.user.get_full_name() or item.user.username,
                'avatar': item.user.avatar.url if getattr(item.user, 'avatar', None) else (getattr(item.user, 'avatar_url', '') or ''),
                'role': item.role,
                'hand_raised': item.hand_raised,
                'is_muted': item.is_muted,
                'is_camera_on': item.is_camera_on,
                'is_screen_sharing': item.is_screen_sharing,
            }
            for item in parts
        ]

    @database_sync_to_async
    def set_hand_raise(self, session_id, user_id, hand_raised):
        LiveSessionParticipant.objects.filter(session_id=session_id, user_id=user_id).update(hand_raised=hand_raised)
        parts = LiveSessionParticipant.objects.filter(session_id=session_id).select_related('user').order_by('joined_at')
        return [
            {
                'id': str(item.pk),
                'user_id': str(item.user_id),
                'username': item.user.username,
                'name': item.user.get_full_name() or item.user.username,
                'avatar': item.user.avatar.url if getattr(item.user, 'avatar', None) else (getattr(item.user, 'avatar_url', '') or ''),
                'role': item.role,
                'hand_raised': item.hand_raised,
                'is_muted': item.is_muted,
                'is_camera_on': item.is_camera_on,
                'is_screen_sharing': item.is_screen_sharing,
            }
            for item in parts
        ]

    @database_sync_to_async
    def host_set_role(self, session_id, host_id, target_user_id, new_role):
        session = LiveSession.objects.filter(pk=session_id).first()
        if not session or session.host_id != host_id or new_role not in ('speaker', 'listener'):
            return None
        p = LiveSessionParticipant.objects.filter(session_id=session_id, user_id=target_user_id).first()
        if p and p.user_id != session.host_id:
            p.role = new_role
            p.hand_raised = False
            if new_role == 'listener':
                p.is_muted = True
                p.is_camera_on = False
                p.is_screen_sharing = False
            p.save()
        parts = LiveSessionParticipant.objects.filter(session_id=session_id).select_related('user').order_by('joined_at')
        return [
            {
                'id': str(item.pk),
                'user_id': str(item.user_id),
                'username': item.user.username,
                'name': item.user.get_full_name() or item.user.username,
                'avatar': item.user.avatar.url if getattr(item.user, 'avatar', None) else (getattr(item.user, 'avatar_url', '') or ''),
                'role': item.role,
                'hand_raised': item.hand_raised,
                'is_muted': item.is_muted,
                'is_camera_on': item.is_camera_on,
                'is_screen_sharing': item.is_screen_sharing,
            }
            for item in parts
        ]

    @database_sync_to_async
    def save_session_message(self, session_id, user, text):
        session = LiveSession.objects.get(pk=session_id)
        msg = LiveSessionMessage.objects.create(session=session, sender=user, content=text)
        return {
            'id': str(msg.pk),
            'session_id': str(session_id),
            'sender_id': str(user.pk),
            'sender_name': user.get_full_name() or user.username,
            'sender_username': user.username,
            'sender_avatar': user.avatar.url if getattr(user, 'avatar', None) else (getattr(user, 'avatar_url', '') or ''),
            'content': msg.content,
            'is_host': session.host_id == user.id,
            'created_at': msg.created_at.isoformat(),
        }


