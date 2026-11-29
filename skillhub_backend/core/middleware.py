import logging
import urllib.parse
from django.contrib.auth.models import AnonymousUser
from channels.db import database_sync_to_async
from rest_framework_simplejwt.tokens import AccessToken
from rest_framework_simplejwt.exceptions import TokenError
from django.contrib.auth import get_user_model

User = get_user_model()
logger = logging.getLogger('skillhub.auth')


@database_sync_to_async
def get_user_from_token(token):
    try:
        access_token = AccessToken(token)
        user = User.objects.get(id=access_token['user_id'], is_active=True)
        return user, None
    except TokenError as exc:
        return AnonymousUser(), f'token_invalid_or_expired: {exc}'
    except User.DoesNotExist:
        return AnonymousUser(), 'user_not_found_or_inactive'
    except Exception as exc:
        return AnonymousUser(), f'auth_error: {exc}'


class JwtAuthMiddleware:
    """
    Custom middleware to authenticate WebSocket connections using a JWT
    passed in the query string (e.g., ws://.../?token=<access_token>).
    """
    def __init__(self, inner):
        self.inner = inner

    async def __call__(self, scope, receive, send):
        # Parse the query string to find the token
        query_string = scope.get('query_string', b'').decode('utf-8')
        query_params = urllib.parse.parse_qs(query_string)
        token = query_params.get('token', [None])[0]

        if token:
            user, auth_error = await get_user_from_token(token)
            scope['user'] = user
            scope['auth_error'] = auth_error
            if auth_error:
                logger.warning('ws_jwt_rejected reason=%s path=%s', auth_error, scope.get('path'))
        else:
            scope['user'] = AnonymousUser()
            scope['auth_error'] = 'token_missing'

        return await self.inner(scope, receive, send)


def JwtAuthMiddlewareStack(inner):
    return JwtAuthMiddleware(inner)


class UpdateLastSeenMiddleware:
    """
    Standard HTTP middleware updating request.user.last_seen on every authenticated API request.
    """
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if getattr(request, 'user', None) and request.user.is_authenticated:
            from django.utils import timezone
            User.objects.filter(pk=request.user.pk).update(last_seen=timezone.now())
        return self.get_response(request)

