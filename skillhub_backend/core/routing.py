from django.urls import re_path
from . import consumers

websocket_urlpatterns = [
    re_path(r'^ws/chat/(?P<room_id>[^/]+)/?$', consumers.ChatConsumer.as_asgi()),
    re_path(r'^ws/notifications/?$', consumers.NotificationConsumer.as_asgi()),
    re_path(r'^ws/sessions/(?P<session_id>[^/]+)/?$', consumers.LiveSessionConsumer.as_asgi()),
]
