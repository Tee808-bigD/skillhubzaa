from datetime import timedelta
from django.contrib.auth import get_user_model
from django.test import TransactionTestCase, override_settings
from channels.routing import URLRouter
from channels.testing import WebsocketCommunicator
from rest_framework_simplejwt.tokens import AccessToken

from core.middleware import JwtAuthMiddlewareStack
from core.models import ChatRoom, Message
from core.routing import websocket_urlpatterns

User = get_user_model()

TEST_CHANNEL_LAYERS = {
    'default': {
        'BACKEND': 'channels.layers.InMemoryChannelLayer',
    }
}


@override_settings(CHANNEL_LAYERS=TEST_CHANNEL_LAYERS)
class ChatConsumerTests(TransactionTestCase):
    """
    Minimal Django Channels WebsocketCommunicator test harness for ChatConsumer:
    - Valid JWT connection acceptance
    - Expired / missing JWT rejection (close code 4001)
    - Unauthorized room membership rejection (close code 4003)
    - Message persistence & chronological broadcast
    """

    def setUp(self):
        self.user1 = User.objects.create_user(
            username='alice_test',
            email='alice@example.com',
            password='StrongPassword!123',
        )
        self.user2 = User.objects.create_user(
            username='bob_test',
            email='bob@example.com',
            password='StrongPassword!123',
        )
        self.outsider = User.objects.create_user(
            username='eve_outsider',
            email='eve@example.com',
            password='StrongPassword!123',
        )
        self.room = ChatRoom.objects.create(name='Alice & Bob')
        self.room.participants.add(self.user1, self.user2)
        self.application = JwtAuthMiddlewareStack(URLRouter(websocket_urlpatterns))

    async def test_connect_valid_jwt_accepts(self):
        token = str(AccessToken.for_user(self.user1))
        communicator = WebsocketCommunicator(
            self.application,
            f'/ws/chat/{self.room.id}/?token={token}',
        )
        connected, _ = await communicator.connect()
        self.assertTrue(connected)

        # Drain user_status + connection_established
        payload1 = await communicator.receive_json_from()
        payload2 = await communicator.receive_json_from()
        types = {payload1.get('type'), payload2.get('type')}
        self.assertIn('connection_established', types)

        await communicator.disconnect()

    async def test_connect_expired_jwt_closes_4001(self):
        expired_token = AccessToken.for_user(self.user1)
        expired_token.set_exp(lifetime=timedelta(seconds=-60))

        communicator = WebsocketCommunicator(
            self.application,
            f'/ws/chat/{self.room.id}/?token={str(expired_token)}',
        )
        connected, close_code = await communicator.connect()
        self.assertFalse(connected)
        self.assertEqual(close_code, 4001)

    async def test_connect_missing_jwt_closes_4001(self):
        communicator = WebsocketCommunicator(
            self.application,
            f'/ws/chat/{self.room.id}/',
        )
        connected, close_code = await communicator.connect()
        self.assertFalse(connected)
        self.assertEqual(close_code, 4001)

    async def test_connect_unauthorized_room_closes_4003(self):
        outsider_token = str(AccessToken.for_user(self.outsider))
        communicator = WebsocketCommunicator(
            self.application,
            f'/ws/chat/{self.room.id}/?token={outsider_token}',
        )
        connected, close_code = await communicator.connect()
        self.assertFalse(connected)
        self.assertEqual(close_code, 4003)

    async def test_send_message_persists_and_broadcasts(self):
        token1 = str(AccessToken.for_user(self.user1))
        token2 = str(AccessToken.for_user(self.user2))

        comm1 = WebsocketCommunicator(self.application, f'/ws/chat/{self.room.id}/?token={token1}')
        comm2 = WebsocketCommunicator(self.application, f'/ws/chat/{self.room.id}/?token={token2}')

        connected1, _ = await comm1.connect()
        connected2, _ = await comm2.connect()
        self.assertTrue(connected1 and connected2)

        # Drain initial handshake/presence frames
        await comm1.receive_json_from()
        await comm1.receive_json_from()
        await comm1.receive_json_from()
        await comm2.receive_json_from()
        await comm2.receive_json_from()

        await comm1.send_json_to({'type': 'chat_message', 'content': 'Hello from Alice'})
        await comm1.send_json_to({'type': 'chat_message', 'content': 'Second message'})

        msg1 = await comm2.receive_json_from()
        msg2 = await comm2.receive_json_from()
        self.assertEqual(msg1.get('content'), 'Hello from Alice')
        self.assertEqual(msg2.get('content'), 'Second message')
        self.assertEqual(Message.objects.filter(room=self.room).count(), 2)

        await comm1.disconnect()
        await comm2.disconnect()
