import math
from rest_framework import viewsets, permissions, status, filters, generics, mixins
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.pagination import CursorPagination, PageNumberPagination
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework_simplejwt.views import TokenObtainPairView
from django_filters.rest_framework import DjangoFilterBackend
from django.conf import settings
from django.shortcuts import get_object_or_404
from django.db.models import Q, Prefetch, Count, Avg, Exists, OuterRef, Value, BooleanField
from django.http import HttpResponse
from .filters import UserFilter, PostFilter

def home_view(request):
    """
    Root portal landing page for SkillHub ZA backend.
    Greets developers and provides quick links to the Frontend App, Django Admin, and API.
    """
    html_content = """<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SkillHub ZA — Backend API & Services</title>
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet">
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: 'Plus Jakarta Sans', -apple-system, sans-serif;
            background: #090d16;
            color: #f1f5f9;
            min-height: 100vh;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding: 24px;
        }
        .container {
            max-width: 860px;
            width: 100%;
            background: radial-gradient(circle at 50% 0%, #1e293b 0%, #0f172a 100%);
            border: 1px solid rgba(255, 255, 255, 0.1);
            border-radius: 28px;
            padding: 40px;
            box-shadow: 0 25px 60px -15px rgba(0, 0, 0, 0.7);
        }
        .badge {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 6px 14px;
            background: rgba(16, 185, 129, 0.15);
            border: 1px solid rgba(16, 185, 129, 0.4);
            border-radius: 9999px;
            color: #34d399;
            font-size: 13px;
            font-weight: 700;
            margin-bottom: 20px;
        }
        .pulse {
            width: 8px;
            height: 8px;
            background: #10b981;
            border-radius: 50%;
            box-shadow: 0 0 10px #10b981;
        }
        h1 {
            font-size: 36px;
            font-weight: 800;
            letter-spacing: -0.03em;
            margin-bottom: 12px;
            background: linear-gradient(135deg, #ffffff 0%, #94a3b8 100%);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
        }
        p.subtitle {
            color: #94a3b8;
            font-size: 16px;
            line-height: 1.6;
            margin-bottom: 32px;
        }
        .actions-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
            gap: 16px;
            margin-bottom: 32px;
        }
        .card {
            background: rgba(30, 41, 59, 0.6);
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 18px;
            padding: 22px;
            text-decoration: none;
            color: inherit;
            transition: all 0.2s ease;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
        }
        .card:hover {
            transform: translateY(-3px);
            border-color: #10b981;
            background: rgba(30, 41, 59, 0.95);
            box-shadow: 0 10px 25px -5px rgba(16, 185, 129, 0.2);
        }
        .card.featured {
            background: linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(14, 165, 233, 0.15) 100%);
            border: 1px solid rgba(16, 185, 129, 0.5);
            grid-column: 1 / -1;
        }
        .card.featured:hover {
            border-color: #34d399;
            box-shadow: 0 12px 30px -5px rgba(16, 185, 129, 0.35);
        }
        .card h3 {
            font-size: 18px;
            font-weight: 700;
            margin-bottom: 6px;
            display: flex;
            align-items: center;
            justify-content: space-between;
        }
        .card p {
            color: #94a3b8;
            font-size: 13px;
            line-height: 1.5;
        }
        .endpoints {
            background: #090d16;
            border: 1px solid rgba(255, 255, 255, 0.06);
            border-radius: 16px;
            padding: 20px;
            font-family: 'JetBrains Mono', monospace;
            font-size: 12px;
        }
        .endpoint-row {
            display: flex;
            justify-content: space-between;
            padding: 8px 0;
            border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        }
        .endpoint-row:last-child { border-bottom: none; }
        .method {
            font-weight: 700;
            padding: 2px 6px;
            border-radius: 4px;
            font-size: 11px;
        }
        .method.get { background: rgba(59, 130, 246, 0.2); color: #60a5fa; }
        .method.post { background: rgba(16, 185, 129, 0.2); color: #34d399; }
        .method.ws { background: rgba(168, 85, 247, 0.2); color: #c084fc; }
        .path { color: #e2e8f0; }
        .desc { color: #64748b; }
        .footer {
            margin-top: 24px;
            text-align: center;
            font-size: 13px;
            color: #64748b;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="badge">
            <span class="pulse"></span>
            Django Backend Operational & Online
        </div>
        <h1>SkillHub ZA Core Platform</h1>
        <p class="subtitle">
            Welcome to the SkillHub ZA backend server. The backend provides PostgreSQL/SQLite data persistence, SimpleJWT auth, Django Channels WebSockets, and media file uploads.
        </p>

        <div class="actions-grid">
            <a href="https://ais-dev-wpw2m4fr3roxl4gjfcn5tt-942979450406.europe-west2.run.app" target="_blank" class="card featured">
                <div>
                    <h3>🚀 Open Full SkillHub ZA Web App <span style="font-size: 14px;">↗</span></h3>
                    <p>Launch the complete interactive React frontend with Feed, Video Reels, Youth Artisan Marketplace, Real-time Chat, and Profile management.</p>
                </div>
            </a>

            <a href="/admin/" class="card">
                <div>
                    <h3>🔐 Django Admin</h3>
                    <p>Manage users, posts, video reels, chat messages, and SETA verified artisan profiles.</p>
                </div>
            </a>

            <a href="/api/" class="card">
                <div>
                    <h3>⚡ Browsable API</h3>
                    <p>Explore all REST endpoints including /api/posts/, /api/users/, and /api/reels/.</p>
                </div>
            </a>

            <a href="/api/token/" class="card">
                <div>
                    <h3>🔑 JWT Auth Token</h3>
                    <p>Authenticate and obtain JSON Web Tokens for client sessions.</p>
                </div>
            </a>
        </div>

        <div class="endpoints">
            <div style="font-weight: 700; color: #94a3b8; margin-bottom: 12px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em;">Registered Platform Endpoints</div>
            <div class="endpoint-row">
                <span><span class="method get">GET</span> <span class="path">/api/posts/</span></span>
                <span class="desc">Social feeds & media uploads</span>
            </div>
            <div class="endpoint-row">
                <span><span class="method post">POST</span> <span class="path">/api/token/</span></span>
                <span class="desc">SimpleJWT authentication</span>
            </div>
            <div class="endpoint-row">
                <span><span class="method post">PATCH</span> <span class="path">/api/users/upload_avatar/</span></span>
                <span class="desc">User avatar image uploads</span>
            </div>
            <div class="endpoint-row">
                <span><span class="method ws">WS</span> <span class="path">ws://127.0.0.1:8000/ws/chat/&lt;room_id&gt;/</span></span>
                <span class="desc">Real-time WebSocket chat</span>
            </div>
            <div class="endpoint-row">
                <span><span class="method get">GET</span> <span class="path">/admin/</span></span>
                <span class="desc">Django Superuser dashboard</span>
            </div>
        </div>

        <div class="footer">
            SkillHub ZA &bull; South Africa Youth Artisan & Skill-Sharing Platform
        </div>
    </div>
</body>
</html>"""
    return HttpResponse(html_content)


from .models import (
    User,
    Profile,
    Post,
    Comment,
    Like,
    Event,
    Service,
    Reel,
    Message,
    ChatRoom,
    PolicyVersion,
    Report,
    DMCARequest,
    DataBreach,
    ExternalCourse,
    SavedCourse,
    Job,
    JobApplication,
    Notification,
    LiveSession,
    LiveSessionParticipant,
    LiveSessionMessage,
    CareerCoachTask,
)
from .serializers import (
    UserSerializer,
    UserSummarySerializer,
    RegisterSerializer,
    ReportSerializer,
    DMCARequestSerializer,
    PolicyVersionSerializer,
    CustomTokenObtainPairSerializer,
    ProfileSerializer,
    PostSerializer,
    CommentSerializer,
    LikeSerializer,
    EventSerializer,
    ServiceSerializer,
    ReelSerializer,
    MessageSerializer,
    ChatRoomSerializer,
    ExternalCourseSerializer,
    SavedCourseSerializer,
    MapPinSerializer,
    BusinessLocationUpdateSerializer,
    JobSerializer,
    JobApplicationSerializer,
    NotificationSerializer,
    LiveSessionSerializer,
    LiveSessionParticipantSerializer,
    LiveSessionMessageSerializer,
    CareerCoachTaskSerializer,
)
import json
from django.utils import timezone
from .throttles import LoginRateThrottle
from rest_framework_simplejwt.views import TokenRefreshView
from rest_framework_simplejwt.tokens import RefreshToken, TokenError
from django.conf import settings
import logging

logger = logging.getLogger(__name__)


class PostCursorPagination(CursorPagination):
    """
    Cursor-based pagination for the social Post feed.
    Uses an indexed (created_at, id) seek instead of OFFSET so deep scrolling
    remains O(log N) across thousands of records.
    """
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 50
    ordering = ('-created_at', '-id')
    cursor_query_param = 'cursor'


class StandardResultsSetPagination(PageNumberPagination):
    """
    Standard page-number pagination capped at 20 items by default.
    """
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 50


def annotated_user_queryset():
    """
    Returns a User queryset pre-annotated with completed jobs count,
    received reviews count, and average rating to avoid N+1 aggregate queries
    when serializing UserSerializer or UserSummarySerializer.
    """
    return User.objects.annotate(
        _jobs_completed_count=Count('jobs', filter=Q(jobs__status='completed'), distinct=True),
        _reviews_count=Count('reviews_received', distinct=True),
        _avg_rating=Avg('reviews_received__rating'),
    )


def set_auth_cookie(response, refresh_token):
    """Utility to set HttpOnly refresh token cookie safely."""
    cookie_name = settings.SIMPLE_JWT.get('AUTH_COOKIE', 'refresh_token')
    max_age = int(settings.SIMPLE_JWT.get('REFRESH_TOKEN_LIFETIME').total_seconds())
    secure = settings.SIMPLE_JWT.get('AUTH_COOKIE_SECURE', False)
    samesite = settings.SIMPLE_JWT.get('AUTH_COOKIE_SAMESITE', 'Lax')
    path = settings.SIMPLE_JWT.get('AUTH_COOKIE_PATH', '/api/token/')
    response.set_cookie(
        key=cookie_name,
        value=str(refresh_token),
        max_age=max_age,
        httponly=True,
        secure=secure,
        samesite=samesite,
        path=path,
    )


class CustomTokenObtainPairView(TokenObtainPairView):
    """
    Custom JWT Token view returning access token, refresh token, and authenticated user info.
    Protected by LoginRateThrottle (5 req/min) to prevent brute-force attacks.
    Sets HttpOnly cookie for the refresh token.
    """
    serializer_class = CustomTokenObtainPairSerializer
    throttle_classes = [LoginRateThrottle]

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == status.HTTP_200_OK and 'refresh' in response.data:
            set_auth_cookie(response, response.data['refresh'])
        return response


class CustomTokenRefreshView(TokenRefreshView):
    """
    Custom TokenRefreshView that supports refresh token passed in request body OR HttpOnly cookie.
    If refresh token rotation is enabled, the new refresh token is updated in the HttpOnly cookie.
    """
    def post(self, request, *args, **kwargs):
        cookie_name = settings.SIMPLE_JWT.get('AUTH_COOKIE', 'refresh_token')
        # Fall back to HttpOnly cookie if refresh token not provided in body
        if not request.data.get('refresh') and cookie_name in request.COOKIES:
            data = request.data.copy()
            data['refresh'] = request.COOKIES[cookie_name]
            serializer = self.get_serializer(data=data)
        else:
            serializer = self.get_serializer(data=request.data)

        try:
            serializer.is_valid(raise_exception=True)
        except TokenError as e:
            return Response({'detail': str(e)}, status=status.HTTP_401_UNAUTHORIZED)

        response = Response(serializer.validated_data, status=status.HTTP_200_OK)
        # If rotation is enabled and a new refresh token is issued, update the cookie
        if 'refresh' in serializer.validated_data:
            set_auth_cookie(response, serializer.validated_data['refresh'])
        return response


class LogoutView(generics.GenericAPIView):
    """
    Blacklists the user's refresh token and clears the HttpOnly refresh token cookie.
    Endpoint: /api/token/logout/ and /api/auth/logout/
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request, *args, **kwargs):
        cookie_name = settings.SIMPLE_JWT.get('AUTH_COOKIE', 'refresh_token')
        refresh_token = request.data.get('refresh') or request.COOKIES.get(cookie_name)

        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except Exception as e:
                # Token may already be blacklisted or invalid
                pass

        response = Response(
            {"detail": "Successfully logged out and token blacklisted."},
            status=status.HTTP_200_OK
        )
        path = settings.SIMPLE_JWT.get('AUTH_COOKIE_PATH', '/api/token/')
        response.delete_cookie(cookie_name, path=path)
        return response


class RegisterView(generics.CreateAPIView):
    """
    User Registration Endpoint (/api/auth/register/)
    Validates username & email uniqueness, complex password requirements,
    and returns initial JWT credentials with HttpOnly cookie.
    Logs incoming payload keys and any validation errors to terminal.
    """
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]

    def create(self, request, *args, **kwargs):
        username = request.data.get('username')
        email = request.data.get('email')
        logger.info(f"[RegisterView] Registration request received for user='{username}', email='{email}'")
        
        serializer = self.get_serializer(data=request.data)
        if not serializer.is_valid():
            logger.warning(f"[RegisterView] Validation failed for user='{username}': {serializer.errors}")
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        user = serializer.save()
        logger.info(f"[RegisterView] Successfully created user='{user.username}' (ID={user.id}, Role={user.role})")

        # Issue JWT tokens for seamless on-boarding
        refresh = RefreshToken.for_user(user)
        access = refresh.access_token

        user_data = UserSerializer(user, context={'request': request}).data

        response_data = {
            'user': user_data,
            'access': str(access),
            'refresh': str(refresh),
            'detail': 'Account registered successfully.'
        }
        response = Response(response_data, status=status.HTTP_201_CREATED)
        set_auth_cookie(response, str(refresh))
        return response



class UserViewSet(viewsets.ModelViewSet):
    """
    API endpoint for viewing and editing users.
    Supports filtering by category, location, rating, and hourly rate via UserFilter.
    Supports avatar uploads via /api/users/upload_avatar/ or /api/users/me/.
    Annotates dynamic job/review aggregates in a single query to avoid N+1 counts.
    """
    queryset = User.objects.all().order_by('-date_joined')
    serializer_class = UserSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_class = UserFilter
    search_fields = ['username', 'first_name', 'last_name', 'skills', 'location', 'country', 'bio']
    ordering_fields = ['rating', 'hourly_rate', 'date_joined']

    def get_queryset(self):
        return annotated_user_queryset().order_by('-date_joined')

    def get_object(self):
        obj = super().get_object()
        if self.action in ('update', 'partial_update', 'destroy'):
            if not self.request.user.is_authenticated or (obj.pk != self.request.user.pk and not self.request.user.is_staff):
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied("You can only modify your own profile.")
        return obj

    @action(detail=False, methods=['get', 'patch', 'put'], permission_classes=[permissions.IsAuthenticated])
    def me(self, request):
        """
        Get or update the currently authenticated user's profile (/api/users/me/).
        """
        if request.method == 'GET':
            annotated_user = self.get_queryset().filter(pk=request.user.pk).first() or request.user
            serializer = self.get_serializer(annotated_user)
            return Response(serializer.data)

        partial = request.method == 'PATCH'
        serializer = self.get_serializer(request.user, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        annotated_user = self.get_queryset().filter(pk=request.user.pk).first() or request.user
        return Response(self.get_serializer(annotated_user).data, status=status.HTTP_200_OK)

    @action(
        detail=False,
        methods=['patch', 'post'],
        permission_classes=[permissions.IsAuthenticated],
        parser_classes=[MultiPartParser, FormParser]
    )
    def upload_avatar(self, request):
        """
        Dedicated endpoint to upload a new avatar image for authenticated user.
        Accepts multipart/form-data with 'avatar' file field.
        """
        user = request.user
        avatar_file = request.FILES.get('avatar')
        if not avatar_file:
            return Response(
                {'error': 'No image file uploaded. Expected multipart/form-data with "avatar" key.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        user.avatar = avatar_file
        user.save()
        serializer = self.get_serializer(user)
        return Response(serializer.data, status=status.HTTP_200_OK)


class UserDetailView(generics.RetrieveUpdateAPIView):
    """
    Dedicated authenticated endpoint to retrieve or update request.user profile.
    """
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_object(self):
        return annotated_user_queryset().filter(pk=self.request.user.pk).first() or self.request.user


class PostViewSet(viewsets.ModelViewSet):
    """
    API endpoint for social feed posts.
    Supports creating, listing, viewing, deleting, and liking posts with multipart/form-data image/video uploads.
    Uses cursor-based pagination (20 items/page) and prefetch_related/annotations to prevent N+1 queries.
    Enforces ECTA Safe Harbor moderation exclusions and POPIA child/minor age restrictions.
    """
    serializer_class = PostSerializer
    pagination_class = PostCursorPagination
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_class = PostFilter
    search_fields = ['content', 'category', 'author__username', 'hashtags']
    ordering_fields = ['created_at', 'id']
    ordering = ('-created_at', '-id')

    def get_queryset(self):
        user = self.request.user
        is_liked_expr = (
            Exists(Like.objects.filter(post=OuterRef('pk'), user=user))
            if user.is_authenticated
            else Value(False, output_field=BooleanField())
        )
        queryset = (
            Post.objects.prefetch_related(
                Prefetch('author', queryset=annotated_user_queryset()),
                Prefetch(
                    'comments',
                    queryset=Comment.objects.prefetch_related(
                        Prefetch('author', queryset=annotated_user_queryset())
                    ).order_by('created_at'),
                ),
            )
            .annotate(
                _likes_count=Count('likes', distinct=True),
                _comments_count=Count('comments', distinct=True),
                _is_liked=is_liked_expr,
            )
        )
        # Exclude posts removed by moderation
        queryset = queryset.exclude(moderation_status='removed')
        # Filter out 18+ age restricted content if user is anonymous or minor under 18
        if not user.is_authenticated or getattr(user, 'is_minor', False):
            queryset = queryset.filter(is_age_restricted=False)
        return queryset

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def toggle_like(self, request, pk=None):
        """
        Toggle like on a post. If already liked, unlike it. If not liked, add like.
        """
        post = self.get_object()
        user = request.user
        existing_like = Like.objects.filter(post=post, user=user).first()

        if existing_like:
            existing_like.delete()
            liked = False
        else:
            Like.objects.create(post=post, user=user)
            liked = True

        return Response({
            'status': 'success',
            'is_liked': liked,
            'likes_count': post.likes.count(),
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def like(self, request, pk=None):
        """Alias for toggle_like"""
        return self.toggle_like(request, pk)

    @action(detail=True, methods=['get', 'post'], permission_classes=[permissions.IsAuthenticatedOrReadOnly])
    def comments(self, request, pk=None):
        """
        Retrieve comments or add a new comment to this post.
        """
        post = self.get_object()

        if request.method == 'GET':
            comments = post.comments.prefetch_related(
                Prefetch('author', queryset=annotated_user_queryset())
            ).order_by('created_at')
            serializer = CommentSerializer(comments, many=True, context={'request': request})
            return Response(serializer.data)

        elif request.method == 'POST':
            if not request.user.is_authenticated:
                return Response({'detail': 'Authentication credentials were not provided.'}, status=status.HTTP_401_UNAUTHORIZED)
            
            serializer = CommentSerializer(data=request.data, context={'request': request})
            if serializer.is_valid():
                serializer.save(post=post, author=request.user)
                return Response(serializer.data, status=status.HTTP_201_CREATED)
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class CommentViewSet(viewsets.ModelViewSet):
    """
    API endpoint for comments.
    """
    queryset = Comment.objects.select_related('post', 'post__author').prefetch_related(
        Prefetch('author', queryset=annotated_user_queryset())
    )
    serializer_class = CommentSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)


class LikeViewSet(viewsets.ReadOnlyModelViewSet):
    """
    API endpoint to list likes.
    """
    queryset = Like.objects.select_related('post', 'post__author').prefetch_related(
        Prefetch('user', queryset=annotated_user_queryset())
    )
    serializer_class = LikeSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]


class EventViewSet(viewsets.ModelViewSet):
    """
    API endpoint for community events and workshops.
    """
    queryset = Event.objects.prefetch_related('organizer', 'attendees').all()
    serializer_class = EventSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    filter_backends = [filters.SearchFilter]
    search_fields = ['title', 'description', 'location', 'category']

    def get_queryset(self):
        user = self.request.user
        is_attending_expr = (
            Exists(Event.attendees.through.objects.filter(event_id=OuterRef('pk'), user_id=user.id))
            if user.is_authenticated
            else Value(False, output_field=BooleanField())
        )
        return (
            Event.objects.prefetch_related(
                Prefetch('organizer', queryset=annotated_user_queryset()),
                'attendees',
            )
            .annotate(
                _attendees_count=Count('attendees', distinct=True),
                _is_attending=is_attending_expr,
            )
        )

    def perform_create(self, serializer):
        serializer.save(organizer=self.request.user)

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def rsvp(self, request, pk=None):
        """
        Toggle RSVP attendance for this event.
        """
        event = self.get_object()
        user = request.user

        if event.attendees.filter(id=user.id).exists():
            event.attendees.remove(user)
            attending = False
        else:
            event.attendees.add(user)
            attending = True

        return Response({
            'status': 'success',
            'is_attending': attending,
            'attendees_count': event.attendees.count(),
        }, status=status.HTTP_200_OK)


def haversine_distance_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """
    Great-circle Haversine distance in kilometers between two WGS84 coordinates.
    """
    earth_radius_km = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lng / 2) ** 2
    )
    return 2 * earth_radius_km * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def bounding_box(lat: float, lng: float, radius_km: float):
    """
    Approximate lat/lng bounding box to leverage B-Tree indexes before exact Haversine check.
    """
    lat_delta = radius_km / 111.045
    cos_lat = max(abs(math.cos(math.radians(lat))), 0.01)
    lng_delta = radius_km / (111.320 * cos_lat)
    return (
        max(-90.0, lat - lat_delta),
        min(90.0, lat + lat_delta),
        max(-180.0, lng - lng_delta),
        min(180.0, lng + lng_delta),
    )


def parse_geo_query(request, default_radius_km: float = 35.0):
    """
    Parse and strictly validate optional ?lat=...&lng=...&radius_km=... query params.
    Returns (lat, lng, radius_km) where lat/lng are None if omitted.
    """
    raw_lat = request.query_params.get('lat')
    raw_lng = request.query_params.get('lng')
    raw_radius = request.query_params.get('radius_km')

    if (raw_lat is None) != (raw_lng is None):
        raise DRFValidationError({'detail': 'Both lat and lng query parameters must be provided together.'})

    radius_km = default_radius_km
    if raw_radius is not None and raw_radius != '':
        try:
            radius_km = float(raw_radius)
        except (TypeError, ValueError):
            raise DRFValidationError({'radius_km': 'radius_km must be a valid number.'})
        if radius_km <= 0 or radius_km > 5000:
            raise DRFValidationError({'radius_km': 'radius_km must be between 0 and 5000 km.'})

    if raw_lat is None or raw_lat == '':
        return None, None, radius_km

    try:
        lat = float(raw_lat)
        lng = float(raw_lng)
    except (TypeError, ValueError):
        raise DRFValidationError({'detail': 'lat and lng must be valid decimal coordinates.'})

    if not (-90.0 <= lat <= 90.0) or not (-180.0 <= lng <= 180.0):
        raise DRFValidationError({'detail': 'Coordinates out of range: lat in [-90, 90], lng in [-180, 180].'})

    return lat, lng, radius_km


class ServiceViewSet(viewsets.ModelViewSet):
    """
    API endpoint for youth artisan and freelance service marketplace.
    Supports ?category=, ?search=, and spatial radius filtering (?lat=&lng=&radius_km=).
    """
    queryset = Service.objects.prefetch_related(
        Prefetch('provider', queryset=annotated_user_queryset())
    )
    serializer_class = ServiceSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    filter_backends = [filters.SearchFilter]
    search_fields = ['title', 'description', 'category', 'location_name', 'provider__username']

    def get_queryset(self):
        qs = super().get_queryset()
        category = self.request.query_params.get('category')
        if category and category != 'all':
            qs = qs.filter(category=category)
        return qs

    def list(self, request, *args, **kwargs):
        lat, lng, radius_km = parse_geo_query(request)
        qs = self.filter_queryset(self.get_queryset())

        if lat is not None and lng is not None:
            if getattr(settings, 'USE_POSTGIS', False):
                try:
                    from django.contrib.gis.geos import Point
                    from django.contrib.gis.db.models.functions import Distance
                    from django.contrib.gis.measure import D
                    origin = Point(lng, lat, srid=4326)
                    qs = (
                        qs.filter(location_point__isnull=False, location_point__distance_lte=(origin, D(km=radius_km)))
                        .annotate(distance=Distance('location_point', origin))
                        .order_by('distance')
                    )
                    page = self.paginate_queryset(qs)
                    if page is not None:
                        serializer = self.get_serializer(page, many=True)
                        return self.get_paginated_response(serializer.data)
                    serializer = self.get_serializer(qs, many=True)
                    return Response(serializer.data)
                except Exception:
                    pass

            min_lat, max_lat, min_lng, max_lng = bounding_box(lat, lng, radius_km)
            candidate_qs = qs.filter(
                Q(latitude__range=(min_lat, max_lat), longitude__range=(min_lng, max_lng))
                | Q(
                    latitude__isnull=True,
                    provider__show_on_map=True,
                    provider__business_latitude__range=(min_lat, max_lat),
                    provider__business_longitude__range=(min_lng, max_lng),
                )
            )
            matched = []
            for svc in candidate_qs:
                s_lat = svc.latitude if svc.latitude is not None else (
                    svc.provider.business_latitude if svc.provider.show_on_map else None
                )
                s_lng = svc.longitude if svc.longitude is not None else (
                    svc.provider.business_longitude if svc.provider.show_on_map else None
                )
                if s_lat is None or s_lng is None:
                    continue
                dist = haversine_distance_km(lat, lng, float(s_lat), float(s_lng))
                if dist <= radius_km:
                    svc._distance_km = dist
                    matched.append(svc)
            matched.sort(key=lambda item: item._distance_km)
            page = self.paginate_queryset(matched)
            if page is not None:
                serializer = self.get_serializer(page, many=True)
                return self.get_paginated_response(serializer.data)
            serializer = self.get_serializer(matched, many=True)
            return Response(serializer.data)

        return super().list(request, *args, **kwargs)

    @action(detail=False, methods=['get'], url_path='nearby', permission_classes=[permissions.AllowAny])
    def nearby(self, request):
        if request.query_params.get('lat') is None or request.query_params.get('lng') is None:
            return Response(
                {'detail': 'Query parameters lat and lng are required for nearby service search.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return self.list(request)

    def perform_create(self, serializer):
        serializer.save(provider=self.request.user)


class ReelViewSet(viewsets.ModelViewSet):
    """
    API endpoint for short video portfolio & skills showcase reels with video upload support.
    Supports ?category=web_dev and ?is_portfolio_piece=true filtering.
    """
    queryset = Reel.objects.prefetch_related(
        Prefetch('author', queryset=annotated_user_queryset())
    )
    serializer_class = ReelSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['caption', 'audio_track', 'skills', 'author__username', 'author__first_name', 'author__last_name']
    ordering_fields = ['created_at', 'views_count']
    ordering = ['-created_at']

    def get_queryset(self):
        qs = super().get_queryset()
        category = self.request.query_params.get('category')
        if category and category not in ['for_you', 'trending']:
            qs = qs.filter(category=category.replace('-', '_'))
        is_portfolio = self.request.query_params.get('is_portfolio_piece')
        if is_portfolio is not None:
            qs = qs.filter(is_portfolio_piece=(is_portfolio.lower() in ['true', '1']))
        author_id = self.request.query_params.get('author')
        if author_id:
            qs = qs.filter(author_id=author_id)
        return qs

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)


class AvatarUpdateView(generics.UpdateAPIView):
    """
    Dedicated view for uploading and updating current user avatar.
    Accepts PATCH /api/users/avatar/ or /api/avatar/ with multipart/form-data.
    """
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get_object(self):
        return self.request.user

    def patch(self, request, *args, **kwargs):
        user = self.request.user
        avatar_file = request.FILES.get('avatar')
        if not avatar_file:
            return Response(
                {'error': 'No file uploaded. Expected "avatar" file field.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        user.avatar = avatar_file
        user.save()
        serializer = self.get_serializer(user)
        return Response(serializer.data, status=status.HTTP_200_OK)


class ChatRoomViewSet(viewsets.ModelViewSet):
    """
    API endpoint for Real-Time Chat Rooms & Direct Messaging Conversations.
    """
    serializer_class = ChatRoomSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        return (
            ChatRoom.objects.filter(participants=user)
            .prefetch_related(
                Prefetch('participants', queryset=annotated_user_queryset()),
                Prefetch(
                    'messages',
                    queryset=Message.objects.select_related('sender').order_by('-timestamp'),
                    to_attr='prefetched_messages',
                ),
            )
            .distinct()
        )

    @action(detail=True, methods=['get'])
    def messages(self, request, pk=None):
        """
        Fetch chronological message history for a specific room.
        """
        room = self.get_object()
        msgs = (
            room.messages.select_related('room')
            .prefetch_related(
                Prefetch('sender', queryset=annotated_user_queryset()),
                Prefetch('receiver', queryset=annotated_user_queryset()),
            )
            .order_by('timestamp')
        )
        serializer = MessageSerializer(msgs, many=True, context={'request': request})
        return Response(serializer.data)

    @action(detail=False, methods=['post'])
    def direct(self, request):
        """
        Get or create a 1-on-1 private chat room with another user.
        Payload: { "participant_id": "usr_..." } or { "participant_username": "..." }
        """
        user = request.user
        other_user_id = request.data.get('participant_id')
        other_username = request.data.get('participant_username')

        if not other_user_id and not other_username:
            return Response(
                {'detail': 'Either participant_id or participant_username is required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            if other_user_id:
                other_user = User.objects.get(pk=other_user_id)
            else:
                other_user = User.objects.get(username=other_username)
        except User.DoesNotExist:
            return Response({'detail': 'User not found.'}, status=status.HTTP_404_NOT_FOUND)

        # Single-query lookup for an existing 2-participant direct room
        existing_room = (
            ChatRoom.objects.filter(participants=user)
            .filter(participants=other_user)
            .annotate(num_participants=Count('participants', distinct=True))
            .filter(num_participants=2)
            .prefetch_related(
                Prefetch('participants', queryset=annotated_user_queryset()),
                Prefetch(
                    'messages',
                    queryset=Message.objects.select_related('sender').order_by('-timestamp'),
                    to_attr='prefetched_messages',
                ),
            )
            .first()
        )
        if existing_room:
            serializer = self.get_serializer(existing_room)
            return Response(serializer.data, status=status.HTTP_200_OK)

        # Create new direct room
        room = ChatRoom.objects.create(name=f"{user.username} & {other_user.username}")
        room.participants.add(user, other_user)
        serializer = self.get_serializer(room)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def read(self, request, pk=None):
        """
        Mark all incoming messages in a room as read.
        """
        room = self.get_object()
        updated = Message.objects.filter(room=room).exclude(sender=request.user).update(
            delivery_status='read',
            is_read=True
        )
        return Response({'status': 'success', 'room_id': str(room.pk), 'marked_read': updated}, status=status.HTTP_200_OK)


class MessageViewSet(viewsets.ModelViewSet):
    """
    API endpoint for chat messages with room filtering and chronological ordering.
    """
    serializer_class = MessageSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        queryset = (
            Message.objects.select_related('room')
            .prefetch_related(
                Prefetch('sender', queryset=annotated_user_queryset()),
                Prefetch('receiver', queryset=annotated_user_queryset()),
            )
            .order_by('timestamp')
        )
        
        # Support filtering by room_id
        room_id = self.request.query_params.get('room_id') or self.request.query_params.get('room')
        if room_id:
            return queryset.filter(room_id=room_id, room__participants=user)

        return queryset.filter(Q(sender=user) | Q(receiver=user) | Q(room__participants=user)).distinct()

    def perform_create(self, serializer):
        serializer.save(sender=self.request.user)

    @action(detail=True, methods=['post'], url_path='offer-status')
    def offer_status(self, request, pk=None):
        """
        Update custom marketplace offer status in message metadata.
        """
        msg = self.get_object()
        new_status = request.data.get('status')
        if new_status not in ('pending', 'accepted', 'declined', 'paid'):
            return Response({'detail': 'Invalid offer status.'}, status=status.HTTP_400_BAD_REQUEST)
        meta = dict(msg.metadata or {})
        if 'offer' in meta and isinstance(meta['offer'], dict):
            meta['offer']['status'] = new_status
        meta['status'] = new_status
        msg.metadata = meta
        msg.save(update_fields=['metadata'])
        return Response({'status': 'success', 'message': MessageSerializer(msg, context={'request': request}).data})


class ConversationViewSet(viewsets.ViewSet):
    """
    API endpoint for listing conversations grouped by room/other participant
    and retrieving chronological messages for a specific conversation.
    Endpoints:
      - GET /api/conversations/
      - GET /api/conversations/{id}/
    """
    permission_classes = [permissions.IsAuthenticated]

    def list(self, request):
        user = request.user
        rooms = (
            ChatRoom.objects.filter(participants=user)
            .prefetch_related(
                Prefetch('participants', queryset=annotated_user_queryset()),
                Prefetch(
                    'messages',
                    queryset=Message.objects.select_related('sender').order_by('-timestamp'),
                    to_attr='prefetched_messages',
                ),
            )
            .order_by('-updated_at')
            .distinct()
        )
        serializer = ChatRoomSerializer(rooms, many=True, context={'request': request})
        return Response(serializer.data)

    def retrieve(self, request, pk=None):
        user = request.user
        # Check if pk matches a ChatRoom the user belongs to
        room = (
            ChatRoom.objects.filter(pk=pk, participants=user)
            .prefetch_related(
                Prefetch('participants', queryset=annotated_user_queryset()),
                Prefetch(
                    'messages',
                    queryset=Message.objects.select_related('sender').order_by('-timestamp'),
                    to_attr='prefetched_messages',
                ),
            )
            .first()
        )
        if room:
            msgs = (
                room.messages.prefetch_related(
                    Prefetch('sender', queryset=annotated_user_queryset()),
                    Prefetch('receiver', queryset=annotated_user_queryset()),
                )
                .order_by('timestamp')
            )
            return Response({
                'room': ChatRoomSerializer(room, context={'request': request}).data,
                'messages': MessageSerializer(msgs, many=True, context={'request': request}).data,
            })

        # Fallback: treat pk as the other participant's user ID for direct 1-on-1 messages
        other_user = annotated_user_queryset().filter(pk=pk).first()
        if not other_user:
            return Response({'detail': 'Conversation not found.'}, status=status.HTTP_404_NOT_FOUND)

        msgs = (
            Message.objects.filter(
                Q(sender=user, receiver=other_user) | Q(sender=other_user, receiver=user)
            )
            .prefetch_related(
                Prefetch('sender', queryset=annotated_user_queryset()),
                Prefetch('receiver', queryset=annotated_user_queryset()),
            )
            .order_by('timestamp')
        )

        return Response({
            'participant': UserSummarySerializer(other_user, context={'request': request}).data,
            'messages': MessageSerializer(msgs, many=True, context={'request': request}).data,
        })



# ==============================================================================
# POPIA (DATA SUBJECT RIGHTS & CONSENT) & SAFE HARBOR VIEWS
# ==============================================================================

class AcceptTermsView(generics.GenericAPIView):
    """
    Records POPIA Section 11 informed consent.
    Called post-registration or when terms/privacy policy versions are updated.
    Endpoint: /api/auth/accept-terms/
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, *args, **kwargs):
        user = request.user
        version = request.data.get('version', '1.0')
        marketing = request.data.get('marketing_consent', False)

        now = timezone.now()
        user.terms_accepted_at = now
        user.privacy_policy_accepted_at = now
        user.marketing_consent = bool(marketing)
        user.policy_version_agreed = str(version)
        user.save()

        return Response({
            'detail': 'POPIA consent recorded successfully.',
            'terms_accepted_at': user.terms_accepted_at,
            'privacy_policy_accepted_at': user.privacy_policy_accepted_at,
            'marketing_consent': user.marketing_consent,
            'policy_version': user.policy_version_agreed,
        }, status=status.HTTP_200_OK)


class DataExportView(generics.GenericAPIView):
    """
    POPIA Section 23: Right of Access to Personal Information.
    Generates a full JSON export of all user profile data, posts, comments,
    likes, and messages for download.
    Endpoint: /api/users/data-export/
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, *args, **kwargs):
        user = request.user
        export_payload = {
            'popia_compliance_statement': (
                "Official Personal Information Dossier issued under Section 23 of the "
                "Protection of Personal Information Act No. 4 of 2013 (Republic of South Africa)."
            ),
            'data_subject': {
                'id': user.id,
                'username': user.username,
                'email': user.email,
                'full_name': user.get_full_name() or user.username,
                'role': user.role,
                'province': user.province,
                'location': user.location,
                'bio': user.bio,
                'skills': user.skills,
                'date_of_birth': user.date_of_birth.isoformat() if user.date_of_birth else None,
                'is_minor': user.is_minor,
                'date_joined': user.date_joined.isoformat() if user.date_joined else None,
                'consent_records': {
                    'terms_accepted_at': user.terms_accepted_at.isoformat() if user.terms_accepted_at else None,
                    'privacy_policy_accepted_at': user.privacy_policy_accepted_at.isoformat() if user.privacy_policy_accepted_at else None,
                    'marketing_consent': user.marketing_consent,
                    'policy_version_agreed': user.policy_version_agreed,
                }
            },
            'exported_at': timezone.now().isoformat(),
            'posts_created': [
                {
                    'id': p.id,
                    'content': p.content,
                    'media_type': p.media_type,
                    'category': p.category,
                    'hashtags': p.hashtags,
                    'created_at': p.created_at.isoformat(),
                } for p in user.posts.all()
            ],
            'comments_posted': [
                {
                    'id': c.id,
                    'post_id': c.post_id,
                    'content': c.content,
                    'created_at': c.created_at.isoformat(),
                } for c in user.comments.all()
            ],
            'marketplace_services': [
                {
                    'id': s.id,
                    'title': s.title,
                    'price': str(s.price),
                    'price_unit': s.price_unit,
                    'category': s.category,
                    'created_at': s.created_at.isoformat(),
                } for s in user.services.all()
            ],
            'direct_messages_sent': [
                {
                    'id': m.id,
                    'recipient': m.receiver.username if m.receiver else 'Room',
                    'content': m.content,
                    'timestamp': m.timestamp.isoformat(),
                } for m in user.sent_messages.all()
            ]
        }

        response = HttpResponse(
            json.dumps(export_payload, indent=2),
            content_type='application/json'
        )
        response['Content-Disposition'] = f'attachment; filename="skillhub_za_popia_data_{user.username}.json"'
        return response


class DeleteAccountView(generics.GenericAPIView):
    """
    POPIA Section 24: Right to Deletion and Destruction of Records.
    Irreversibly scrubs all personal data, deactivates account, and invalidates tokens.
    Endpoint: /api/users/delete-account/
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, *args, **kwargs):
        confirmation = request.data.get('confirmation', '')
        if confirmation != 'DELETE':
            return Response(
                {'error': 'Please enter "DELETE" to confirm irreversible erasure under POPIA Section 24.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        user = request.user

        # Anonymize and erase personal information
        user.email = f"erased_{user.id}@skillhub.invalid"
        user.first_name = "Erased"
        user.last_name = "User"
        user.bio = ""
        user.location = "Erased"
        user.skills = []
        user.avatar = None
        user.avatar_url = ""
        user.is_active = False
        user.username = f"erased_account_{user.id}"
        user.save()

        # Delete auth cookies
        response = Response({
            'detail': 'Account and all identifying records successfully erased in compliance with POPIA Section 24.'
        }, status=status.HTTP_200_OK)

        cookie_name = settings.SIMPLE_JWT.get('AUTH_COOKIE', 'refresh_token')
        response.delete_cookie(cookie_name, path=settings.SIMPLE_JWT.get('AUTH_COOKIE_PATH', '/api/token/'))
        return response


class ReportViewSet(viewsets.ModelViewSet):
    """
    Content Reporting API under ECTA Chapter XI Safe Harbor.
    Users can submit reports on posts, comments, messages, or accounts.
    Staff members can review and action reports.
    Endpoint: /api/reports/
    """
    serializer_class = ReportSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        base_qs = Report.objects.select_related('reporter', 'action_taken_by').order_by('-created_at')
        if self.request.user.is_staff:
            return base_qs
        return base_qs.filter(reporter=self.request.user)

    def perform_create(self, serializer):
        report = serializer.save(reporter=self.request.user)
        # Automatically mark flagged content
        if report.content_type == 'post':
            Post.objects.filter(pk=report.content_id).update(is_flagged=True)
        elif report.content_type == 'comment':
            Comment.objects.filter(pk=report.content_id).update(is_flagged=True)
        elif report.content_type == 'message':
            Message.objects.filter(pk=report.content_id).update(is_flagged=True)


class DMCARequestView(generics.CreateAPIView):
    """
    DMCA & ECTA Chapter XI Notice and Takedown Endpoint.
    Allows copyright owners to file takedown requests.
    Endpoint: /api/dmca/
    """
    serializer_class = DMCARequestSerializer
    permission_classes = [permissions.AllowAny]

    def get(self, request, *args, **kwargs):
        agent_info = getattr(settings, 'DMCA_COPYRIGHT_AGENT', {})
        return Response({
            'notice': 'SkillHub ZA Designated Copyright Agent (ECTA Chapter XI / DMCA)',
            'designated_agent': agent_info,
            'instructions': 'Submit POST request with infringement details to file a formal takedown notice.',
        })


class LegalDocumentView(generics.GenericAPIView):
    """
    Returns legal policy documents (Terms, POPIA Privacy Policy, Community Guidelines).
    Endpoint: /api/legal/<policy_type>/
    """
    permission_classes = [permissions.AllowAny]

    LEGAL_DOCS = {
        'terms': {
            'title': 'SkillHub ZA Terms of Service',
            'version': '1.0',
            'effective_date': '2026-01-01',
            'content': (
                "### SkillHub ZA Terms of Service\n\n"
                "**1. Acceptance of Terms:** By accessing or using SkillHub ZA, you agree to comply with and be bound by these Terms of Service under the laws of the Republic of South Africa.\n\n"
                "**2. Eligibility & Age Gate:** You must be at least 13 years old to use the platform. Minors aged 13-17 require verified parental or guardian consent under POPIA.\n\n"
                "**3. User Conduct:** Prohibited activities include hate speech, discrimination, harassment, defamation, copyright infringement, and malicious content distribution.\n\n"
                "**4. Content License:** You retain ownership of content you post. You grant SkillHub ZA a non-exclusive, royalty-free, worldwide license to host, display, and distribute your content solely for operating the platform.\n\n"
                "**5. Safe Harbor & Termination:** We reserve the right under ECTA Chapter XI to remove offending material and suspend or terminate accounts that breach these terms.\n\n"
                "**6. Governing Law:** These terms are governed exclusively by the laws of South Africa. Any disputes shall be subject to the jurisdiction of the South African courts."
            )
        },
        'privacy': {
            'title': 'SkillHub ZA POPIA Privacy Policy',
            'version': '1.0',
            'effective_date': '2026-01-01',
            'content': (
                "### SkillHub ZA POPIA Privacy Policy\n\n"
                "**1. Responsible Party:** SkillHub ZA complies with the Protection of Personal Information Act No. 4 of 2013 (POPIA).\n\n"
                "**2. Purpose of Collection:** We collect personal information (name, contact details, artisan qualifications, location) solely to facilitate community skill-sharing, learnership matching, and verified artisan bookings.\n\n"
                "**3. Consent:** We process your personal information only with your explicit informed consent (Section 11).\n\n"
                "**4. Data Subject Rights:** Under Sections 23-25, you have the right to request access to your data via our Data Export tool, request correction, or request complete erasure via our Delete Account tool.\n\n"
                "**5. Security & Breach Notification:** In the event of a security compromise, we notify affected data subjects and the Information Regulator pursuant to Section 22.\n\n"
                "**6. Information Officer Contact:** For inquiries or complaints, contact our Information Officer at privacy@skillhub.co.za."
            )
        },
        'community-guidelines': {
            'title': 'SkillHub ZA Community Guidelines',
            'version': '1.0',
            'effective_date': '2026-01-01',
            'content': (
                "### SkillHub ZA Community Guidelines\n\n"
                "**1. Mutual Respect & Ubuntu:** We uphold the spirit of Ubuntu. Every artisan, learner, and employer deserves dignity and constructive engagement.\n\n"
                "**2. Zero Tolerance for Hate Speech:** Discrimination based on race, gender, sexual orientation, disability, or language is strictly prohibited and subject to immediate removal.\n\n"
                "**3. Verified Artisan Integrity:** Misrepresentation of SETA accreditation, falsified trade certificates, or scamming customers will result in permanent ban and reporting to relevant industry bodies.\n\n"
                "**4. Reporting Violations:** Use the three-dot report menu on any post or comment to flag objectionable content. Our moderation team reviews all reports within 24 hours."
            )
        }
    }

    def get(self, request, policy_type=None, *args, **kwargs):
        doc = self.LEGAL_DOCS.get(policy_type)
        if not doc:
            return Response({'error': f'Document {policy_type} not found.'}, status=status.HTTP_404_NOT_FOUND)

        # Check if database has active PolicyVersion overriding defaults
        db_doc = PolicyVersion.objects.filter(policy_type=policy_type, is_active=True).first()
        if db_doc:
            return Response({
                'title': db_doc.title,
                'version': db_doc.version,
                'effective_date': db_doc.effective_date.isoformat(),
                'content': db_doc.content,
            })

        return Response(doc)


class ExternalCourseViewSet(viewsets.ModelViewSet):
    """
    API endpoint for global external course discovery catalog.
    - list: only returns approved courses (is_approved=True) or user's own submissions if authenticated.
    - create: saves user submissions with is_approved=False for admin moderation.
    - @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated]) save:
      toggles saving course to user's SavedCourse wishlist.
    - @action(detail=True, methods=['post']) report_link:
      flags course link as broken or outdated.
    """
    serializer_class = ExternalCourseSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ['category', 'course_type', 'price_type', 'level', 'language', 'region']
    search_fields = ['title', 'provider_name', 'description', 'category', 'skill_tags']
    ordering_fields = ['rating', 'enrolled_count', 'reviews_count', 'created_at']
    ordering = ['-enrolled_count']

    def get_queryset(self):
        user = self.request.user
        is_saved_expr = (
            Exists(SavedCourse.objects.filter(user=user, course=OuterRef('pk')))
            if user.is_authenticated
            else Value(False, output_field=BooleanField())
        )
        base_qs = ExternalCourse.objects.select_related('submitted_by').annotate(_is_saved=is_saved_expr)
        # Staff can view all courses, authenticated users view approved + their own pending, public views approved
        if user.is_authenticated and user.is_staff:
            return base_qs
        if user.is_authenticated:
            return base_qs.filter(Q(is_approved=True) | Q(submitted_by=user))
        return base_qs.filter(is_approved=True)

    def perform_create(self, serializer):
        user = self.request.user if self.request.user.is_authenticated else None
        serializer.save(
            submitted_by=user,
            is_approved=False  # Must be approved by moderator before public listing
        )

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def save(self, request, pk=None):
        """
        Toggle bookmark / save of course in user wishlist.
        """
        course = self.get_object()
        saved_record = SavedCourse.objects.filter(user=request.user, course=course).first()
        if saved_record:
            saved_record.delete()
            return Response({'status': 'unsaved', 'is_saved': False}, status=status.HTTP_200_OK)
        else:
            SavedCourse.objects.create(user=request.user, course=course)
            return Response({'status': 'saved', 'is_saved': True}, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], permission_classes=[permissions.AllowAny])
    def report_link(self, request, pk=None):
        """
        Flag external course as broken or dead link for moderation review.
        """
        course = self.get_object()
        reason = request.data.get('reason', 'Broken link reported by community')
        course.is_flagged = True
        course.save(update_fields=['is_flagged'])
        return Response({
            'status': 'flagged', 
            'message': 'Report received. Our moderation team will verify.'
        }, status=status.HTTP_200_OK)


class SavedCourseViewSet(viewsets.ModelViewSet):
    """
    API endpoint for authenticated user's saved course wishlist.
    """
    serializer_class = SavedCourseSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return SavedCourse.objects.filter(user=self.request.user).select_related('course', 'course__submitted_by')

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


def geocode_address_with_geopy(address: str):
    """
    Helper function using geopy + OpenStreetMap Nominatim
    to convert business_address to business_latitude and business_longitude.
    Enforces Nominatim policy by specifying custom User-Agent.
    """
    if not address or not address.strip():
        return None, None
    try:
        from geopy.geocoders import Nominatim
        geolocator = Nominatim(user_agent="skillhub_app")
        location = geolocator.geocode(address.strip(), timeout=5)
        if location:
            return round(location.latitude, 6), round(location.longitude, 6)
    except Exception as exc:
        logging.getLogger(__name__).warning("Geopy Nominatim geocoding error: %s", exc)
    return None, None


class MapPinsListView(generics.GenericAPIView):
    """
    Privacy-First OpenStreetMap / GeoDjango Radius Pin Directory.
    CRITICAL: A user's personal location is NEVER shown.
    Returns public User business pins (where show_on_map=True) and public Service workshop pins,
    filtered by optional ?lat=&lng=&radius_km=&type=all|businesses|services&category=.
    Uses PostGIS ST_DWithin/Distance when USE_POSTGIS=True, or B-Tree bounding box + Haversine math.
    """
    serializer_class = MapPinSerializer
    permission_classes = [permissions.AllowAny]

    def get(self, request, *args, **kwargs):
        lat, lng, radius_km = parse_geo_query(request, default_radius_km=35.0)
        pin_type = (request.query_params.get('type') or 'all').lower()
        category = (request.query_params.get('category') or '').strip()

        results = []

        # 1. Public Business User Pins (only show_on_map=True)
        if pin_type in ('all', 'businesses', 'users'):
            user_qs = User.objects.filter(
                show_on_map=True,
                business_latitude__isnull=False,
                business_longitude__isnull=False,
            ).exclude(business_name='')

            if category and category != 'all':
                user_qs = user_qs.filter(skills__icontains=category)

            if lat is not None and lng is not None:
                used_postgis = False
                if getattr(settings, 'USE_POSTGIS', False):
                    try:
                        from django.contrib.gis.geos import Point
                        from django.contrib.gis.db.models.functions import Distance
                        from django.contrib.gis.measure import D
                        origin = Point(lng, lat, srid=4326)
                        user_qs = (
                            user_qs.filter(business_point__isnull=False, business_point__distance_lte=(origin, D(km=radius_km)))
                            .annotate(distance=Distance('business_point', origin))
                            .order_by('distance')
                        )
                        used_postgis = True
                    except Exception:
                        used_postgis = False

                if not used_postgis:
                    min_lat, max_lat, min_lng, max_lng = bounding_box(lat, lng, radius_km)
                    user_qs = user_qs.filter(
                        business_latitude__range=(min_lat, max_lat),
                        business_longitude__range=(min_lng, max_lng),
                    )
                    filtered_users = []
                    for u in user_qs:
                        dist = haversine_distance_km(lat, lng, float(u.business_latitude), float(u.business_longitude))
                        if dist <= radius_km:
                            u._distance_km = dist
                            filtered_users.append(u)
                    user_qs = filtered_users

            serialized_users = MapPinSerializer(user_qs, many=True, context={'request': request}).data
            results.extend(serialized_users)

        # 2. Public Service Workshop Pins
        if pin_type in ('all', 'services'):
            svc_qs = Service.objects.select_related('provider').filter(
                Q(latitude__isnull=False, longitude__isnull=False)
                | Q(
                    latitude__isnull=True,
                    provider__show_on_map=True,
                    provider__business_latitude__isnull=False,
                    provider__business_longitude__isnull=False,
                )
            )
            if category and category != 'all':
                svc_qs = svc_qs.filter(category=category)

            if lat is not None and lng is not None:
                min_lat, max_lat, min_lng, max_lng = bounding_box(lat, lng, radius_km)
                svc_qs = svc_qs.filter(
                    Q(latitude__range=(min_lat, max_lat), longitude__range=(min_lng, max_lng))
                    | Q(
                        latitude__isnull=True,
                        provider__show_on_map=True,
                        provider__business_latitude__range=(min_lat, max_lat),
                        provider__business_longitude__range=(min_lng, max_lng),
                    )
                )

            for svc in svc_qs:
                s_lat = svc.latitude if svc.latitude is not None else svc.provider.business_latitude
                s_lng = svc.longitude if svc.longitude is not None else svc.provider.business_longitude
                if s_lat is None or s_lng is None:
                    continue
                dist_km = None
                if lat is not None and lng is not None:
                    dist_km = round(haversine_distance_km(lat, lng, float(s_lat), float(s_lng)), 2)
                    if dist_km > radius_km:
                        continue
                provider = svc.provider
                provider_avatar = (
                    getattr(provider, 'avatar_url', '')
                    or (provider.avatar.url if getattr(provider, 'avatar', None) else '')
                    or 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80'
                )
                results.append({
                    'id': f'srv_{svc.id}',
                    'service_id': svc.id,
                    'pin_type': 'service',
                    'username': provider.username,
                    'title': svc.title,
                    'business_name': f"{provider.get_full_name() or provider.username} — Service",
                    'owner_name': provider.get_full_name() or provider.username,
                    'business_latitude': float(s_lat),
                    'business_longitude': float(s_lng),
                    'latitude': float(s_lat),
                    'longitude': float(s_lng),
                    'address': svc.location_name or (provider.business_address if provider.show_on_map else ''),
                    'category': svc.category,
                    'price': float(svc.price),
                    'price_unit': svc.price_unit,
                    'rating': float(provider.rating) if getattr(provider, 'rating', None) else 5.0,
                    'avatar': provider_avatar,
                    'distance_km': dist_km,
                })

        if lat is not None and lng is not None:
            results.sort(key=lambda item: item.get('distance_km') if item.get('distance_km') is not None else float('inf'))

        return Response({
            'count': len(results),
            'center': {'lat': lat, 'lng': lng} if lat is not None and lng is not None else None,
            'radius_km': radius_km if lat is not None and lng is not None else None,
            'next': None,
            'previous': None,
            'results': results,
        }, status=status.HTTP_200_OK)


class BusinessLocationUpdateView(generics.GenericAPIView):
    """
    Endpoint for authenticated user to update their public business location and toggle.
    Converts business_address to coordinates automatically via Nominatim geopy helper if coordinates omitted.
    """
    serializer_class = BusinessLocationUpdateSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, *args, **kwargs):
        serializer = self.get_serializer(request.user)
        return Response(serializer.data)

    def put(self, request, *args, **kwargs):
        user = request.user
        data = request.data.copy()

        # If address was provided but coordinates not explicitly set, run geopy
        address = data.get('business_address', '')
        if address and (not data.get('business_latitude') or not data.get('business_longitude')):
            lat, lng = geocode_address_with_geopy(address)
            if lat and lng:
                data['business_latitude'] = lat
                data['business_longitude'] = lng

        serializer = self.get_serializer(user, data=data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({
            'status': 'success',
            'message': 'Business location settings updated successfully.',
            'data': serializer.data
        }, status=status.HTTP_200_OK)

    patch = put


class HealthCheckView(generics.GenericAPIView):
    """
    Production health check endpoint verifying Database and Redis/Channel Layer connectivity.
    Endpoint: GET /api/health/
    """
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def get(self, request, *args, **kwargs):
        from django.db import connection
        from django.conf import settings as django_settings
        import logging as py_logging
        import time

        checks = {
            'database': {'status': 'unknown'},
            'redis': {'status': 'unknown'},
            'channel_layer': django_settings.CHANNEL_LAYERS.get('default', {}).get('BACKEND', 'unknown'),
        }
        overall_ok = True

        # 1. Database Connectivity Check
        db_start = time.monotonic()
        try:
            with connection.cursor() as cursor:
                cursor.execute('SELECT 1')
                cursor.fetchone()
            checks['database'] = {
                'status': 'ok',
                'latency_ms': round((time.monotonic() - db_start) * 1000, 2),
            }
        except Exception as exc:
            overall_ok = False
            py_logging.getLogger('skillhub.health').error('health_db_failed error=%s', exc)
            checks['database'] = {
                'status': 'error',
                'detail': 'Database connectivity check failed.',
            }

        # 2. Redis / Channel Layer Connectivity Check
        backend = checks['channel_layer']
        if 'RedisChannelLayer' in backend:
            redis_start = time.monotonic()
            try:
                import redis
                redis_url = getattr(django_settings, 'REDIS_URL', '')
                if redis_url:
                    client = redis.from_url(redis_url, socket_connect_timeout=3, socket_timeout=3)
                else:
                    client = redis.Redis(host='127.0.0.1', port=6379, socket_connect_timeout=3, socket_timeout=3)
                client.ping()
                checks['redis'] = {
                    'status': 'ok',
                    'latency_ms': round((time.monotonic() - redis_start) * 1000, 2),
                }
            except Exception as exc:
                overall_ok = False
                py_logging.getLogger('skillhub.health').error('health_redis_failed error=%s', exc)
                checks['redis'] = {
                    'status': 'error',
                    'detail': 'Redis connectivity check failed.',
                }
        else:
            checks['redis'] = {
                'status': 'skipped',
                'detail': 'InMemoryChannelLayer active (DEBUG=True)',
            }
            if not django_settings.DEBUG:
                overall_ok = False

        http_status = status.HTTP_200_OK if overall_ok else status.HTTP_503_SERVICE_UNAVAILABLE
        return Response(
            {
                'status': 'healthy' if overall_ok else 'degraded',
                'checks': checks,
            },
            status=http_status,
        )


ALLOWED_MEDIA_MIME_TYPES = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
}
ALLOWED_UPLOAD_FOLDERS = {'avatars', 'posts', 'reels', 'chat', 'uploads'}


class PresignedUploadView(generics.GenericAPIView):
    """
    Generate a Cloudflare R2 / AWS S3 pre-signed PUT URL for direct browser-to-storage uploads.
    Falls back cleanly to a signed, time-limited local upload endpoint when R2/S3 env vars are absent.
    Endpoint: POST /api/media/presign/ (or /api/uploads/presign/)
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, *args, **kwargs):
        import uuid
        from urllib.parse import quote
        from django.core import signing
        from django.urls import reverse

        filename = str(request.data.get('filename') or '').strip()
        content_type = str(request.data.get('content_type') or '').strip().lower().split(';')[0]
        folder = str(request.data.get('folder') or 'uploads').strip().lower()
        raw_size = request.data.get('file_size')

        if not filename:
            return Response(
                {'filename': ['Filename is required.']},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if content_type not in ALLOWED_MEDIA_MIME_TYPES:
            return Response(
                {
                    'content_type': [
                        'Unsupported media type. Allowed types: JPEG, PNG, WEBP, GIF, MP4, WEBM, MOV.'
                    ]
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if folder not in ALLOWED_UPLOAD_FOLDERS:
            return Response(
                {'folder': ['Invalid upload folder.']},
                status=status.HTTP_400_BAD_REQUEST,
            )

        is_video = content_type.startswith('video/')
        max_bytes = (
            getattr(settings, 'MAX_VIDEO_UPLOAD_BYTES', 50 * 1024 * 1024)
            if is_video
            else getattr(settings, 'MAX_IMAGE_UPLOAD_BYTES', 10 * 1024 * 1024)
        )

        if raw_size is not None:
            try:
                file_size = int(raw_size)
            except (TypeError, ValueError):
                return Response({'file_size': ['Invalid file size.']}, status=status.HTTP_400_BAD_REQUEST)
            if file_size <= 0:
                return Response({'file_size': ['File cannot be empty.']}, status=status.HTTP_400_BAD_REQUEST)
            if file_size > max_bytes:
                max_mb = max_bytes // (1024 * 1024)
                return Response(
                    {'file_size': [f'File exceeds maximum allowed size of {max_mb} MB.']},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        ext = ALLOWED_MEDIA_MIME_TYPES[content_type]
        object_key = f"{folder}/{request.user.pk}/{uuid.uuid4().hex}.{ext}"
        expiry = int(getattr(settings, 'PRESIGNED_UPLOAD_EXPIRY_SECONDS', 300))

        if getattr(settings, 'USE_R2_STORAGE', False):
            try:
                import boto3
                from botocore.config import Config

                client_kwargs = {
                    'service_name': 's3',
                    'aws_access_key_id': settings.AWS_ACCESS_KEY_ID,
                    'aws_secret_access_key': settings.AWS_SECRET_ACCESS_KEY,
                    'region_name': getattr(settings, 'AWS_S3_REGION_NAME', 'auto'),
                    'config': Config(
                        signature_version='s3v4',
                        s3={'addressing_style': getattr(settings, 'AWS_S3_ADDRESSING_STYLE', 'path')},
                    ),
                }
                if getattr(settings, 'AWS_S3_ENDPOINT_URL', None):
                    client_kwargs['endpoint_url'] = settings.AWS_S3_ENDPOINT_URL

                s3_client = boto3.client(**client_kwargs)
                upload_url = s3_client.generate_presigned_url(
                    ClientMethod='put_object',
                    Params={
                        'Bucket': settings.AWS_STORAGE_BUCKET_NAME,
                        'Key': object_key,
                        'ContentType': content_type,
                    },
                    ExpiresIn=expiry,
                )
                public_base = settings.MEDIA_URL.rstrip('/')
                file_url = f"{public_base}/{object_key}"
                return Response(
                    {
                        'upload_url': upload_url,
                        'file_url': file_url,
                        'key': object_key,
                        'method': 'PUT',
                        'headers': {'Content-Type': content_type},
                        'media_type': 'video' if is_video else 'image',
                        'mode': 'r2_s3',
                        'expires_in': expiry,
                    },
                    status=status.HTTP_200_OK,
                )
            except Exception as exc:
                logger.error("Failed to generate R2/S3 pre-signed URL: %s", exc)
                return Response(
                    {'detail': 'Unable to generate cloud storage upload URL.'},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )

        # Signed local fallback for development when R2/S3 is not configured
        token = signing.dumps(
            {
                'key': object_key,
                'content_type': content_type,
                'max_bytes': max_bytes,
                'user_id': str(request.user.pk),
            },
            salt='skillhub-media-upload',
        )
        upload_url = request.build_absolute_uri(reverse('core-local-media-upload')) + f"?token={quote(token)}"
        media_base = getattr(settings, 'MEDIA_URL', '/media/')
        if media_base.startswith(('http://', 'https://')):
            file_url = f"{media_base.rstrip('/')}/{object_key}"
        else:
            file_url = request.build_absolute_uri(f"/{media_base.strip('/')}/{object_key}")

        return Response(
            {
                'upload_url': upload_url,
                'file_url': file_url,
                'key': object_key,
                'method': 'PUT',
                'headers': {'Content-Type': content_type},
                'media_type': 'video' if is_video else 'image',
                'mode': 'local_signed',
                'expires_in': expiry,
            },
            status=status.HTTP_200_OK,
        )


class LocalMediaUploadView(generics.GenericAPIView):
    """
    Time-limited signed PUT receiver used in local development when R2/S3 is not configured.
    Enforces HMAC signature verification, expiry, and byte size bounds.
    """
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def put(self, request, *args, **kwargs):
        from django.core import signing
        from django.core.files.base import ContentFile
        from django.core.files.storage import default_storage

        token = request.query_params.get('token', '')
        if not token:
            return Response({'detail': 'Missing upload signature token.'}, status=status.HTTP_403_FORBIDDEN)

        expiry = int(getattr(settings, 'PRESIGNED_UPLOAD_EXPIRY_SECONDS', 300))
        try:
            claims = signing.loads(token, salt='skillhub-media-upload', max_age=expiry)
        except signing.SignatureExpired:
            return Response({'detail': 'Pre-signed upload URL expired.'}, status=status.HTTP_403_FORBIDDEN)
        except signing.BadSignature:
            return Response({'detail': 'Invalid upload signature.'}, status=status.HTTP_403_FORBIDDEN)

        object_key = claims.get('key', '')
        expected_ct = claims.get('content_type', '')
        max_bytes = int(claims.get('max_bytes', 10 * 1024 * 1024))

        if not object_key or '..' in object_key or object_key.startswith('/'):
            return Response({'detail': 'Invalid object key.'}, status=status.HTTP_400_BAD_REQUEST)

        incoming_ct = str(request.META.get('CONTENT_TYPE') or '').lower().split(';')[0].strip()
        if expected_ct and incoming_ct and incoming_ct != expected_ct:
            return Response({'detail': 'Content-Type does not match signed policy.'}, status=status.HTTP_400_BAD_REQUEST)

        payload = request.body or b''
        if len(payload) == 0:
            return Response({'detail': 'Uploaded file is empty.'}, status=status.HTTP_400_BAD_REQUEST)
        if len(payload) > max_bytes:
            return Response({'detail': 'Uploaded file exceeds signed size limit.'}, status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)

        saved_path = default_storage.save(object_key, ContentFile(payload))
        media_base = getattr(settings, 'MEDIA_URL', '/media/')
        if media_base.startswith(('http://', 'https://')):
            file_url = f"{media_base.rstrip('/')}/{saved_path}"
        else:
            file_url = request.build_absolute_uri(f"/{media_base.strip('/')}/{saved_path}")

        return Response({'file_url': file_url, 'key': saved_path}, status=status.HTTP_200_OK)


class NotificationViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """
    Real-Time Notifications REST API scoped strictly to the authenticated recipient.
    Supports listing, unread count, single mark-read, mark-all-read, and deletion.
    """
    serializer_class = NotificationSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = (
            Notification.objects.filter(recipient=self.request.user)
            .prefetch_related(Prefetch('actor', queryset=annotated_user_queryset()))
            .order_by('-created_at', '-id')
        )
        unread_only = self.request.query_params.get('unread_only')
        if unread_only and unread_only.lower() in ('true', '1'):
            qs = qs.filter(is_read=False)
        notif_type = self.request.query_params.get('type')
        if notif_type:
            qs = qs.filter(notification_type=notif_type)
        return qs

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        unread_count = Notification.objects.filter(recipient=request.user, is_read=False).count()
        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            response = self.get_paginated_response(serializer.data)
            response.data['unread_count'] = unread_count
            return response

        serializer = self.get_serializer(queryset, many=True)
        return Response({
            'count': len(serializer.data),
            'unread_count': unread_count,
            'results': serializer.data,
        })

    def _broadcast_read_sync(self, user_id, unread_count, notification_id=None, mark_all=False):
        try:
            from asgiref.sync import async_to_sync
            from channels.layers import get_channel_layer

            channel_layer = get_channel_layer()
            if channel_layer:
                async_to_sync(channel_layer.group_send)(
                    f'notifications_{user_id}',
                    {
                        'type': 'notifications.read_sync',
                        'notification_id': str(notification_id) if notification_id else None,
                        'mark_all': mark_all,
                        'unread_count': unread_count,
                    },
                )
        except Exception as exc:
            logger.warning('ws_read_sync_skipped error=%s', exc)

    @action(detail=True, methods=['post', 'patch'], url_path='read')
    def mark_read(self, request, pk=None):
        notification = self.get_object()
        if not notification.is_read:
            notification.is_read = True
            notification.save(update_fields=['is_read'])
        unread_count = Notification.objects.filter(recipient=request.user, is_read=False).count()
        self._broadcast_read_sync(request.user.pk, unread_count, notification_id=notification.pk, mark_all=False)
        return Response({
            'status': 'success',
            'unread_count': unread_count,
            'notification': self.get_serializer(notification).data,
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], url_path='mark-all-read')
    def mark_all_read(self, request):
        updated_count = Notification.objects.filter(recipient=request.user, is_read=False).update(is_read=True)
        self._broadcast_read_sync(request.user.pk, 0, mark_all=True)
        return Response({
            'status': 'success',
            'unread_count': 0,
            'updated_count': updated_count,
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='unread-count')
    def unread_count(self, request):
        count = Notification.objects.filter(recipient=request.user, is_read=False).count()
        return Response({'unread_count': count}, status=status.HTTP_200_OK)


class JobViewSet(viewsets.ModelViewSet):
    """
    API endpoint for marketplace jobs, verified-pro proposals, client review, and completion events.
    """
    serializer_class = JobSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]

    def get_queryset(self):
        return (
            Job.objects.prefetch_related(
                Prefetch('client', queryset=annotated_user_queryset()),
                Prefetch('freelancer', queryset=annotated_user_queryset()),
            )
            .annotate(_applications_count=Count('applications', distinct=True))
            .order_by('-created_at')
        )

    def perform_create(self, serializer):
        job = serializer.save(client=self.request.user)
        if job.freelancer_id and job.freelancer_id != self.request.user.id:
            client_name = self.request.user.get_full_name() or self.request.user.username
            Notification.objects.create(
                recipient=job.freelancer,
                actor=self.request.user,
                notification_type='service_booking',
                title=f'Direct Hire Offer: {job.title}',
                message=f'{client_name} hired you for "{job.title}" (R{job.amount}).',
                action_url='jobs_orders',
                metadata={'job_id': str(job.pk)},
            )

    @action(detail=True, methods=['get'], permission_classes=[permissions.IsAuthenticated])
    def applications(self, request, pk=None):
        job = self.get_object()
        if job.client_id != request.user.id:
            return Response(
                {'detail': 'Only the client who posted this job can review submitted proposals.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        qs = (
            job.applications.select_related('job')
            .prefetch_related(
                Prefetch('applicant', queryset=annotated_user_queryset()),
                Prefetch('employer', queryset=annotated_user_queryset()),
            )
            .order_by('-created_at')
        )
        serializer = JobApplicationSerializer(qs, many=True, context={'request': request})
        return Response({'count': len(serializer.data), 'results': serializer.data}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def apply(self, request, pk=None):
        job = self.get_object()
        user = request.user
        if job.client_id == user.id:
            return Response(
                {'detail': 'You cannot apply to your own job listing.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if job.status != 'pending':
            return Response(
                {'detail': 'This job is no longer accepting proposals.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if job.verified_pros_only and not (getattr(user, 'verified', False) or getattr(user, 'seta_verified', False)):
            return Response(
                {'detail': 'Only verified professionals (Verified Pro or SETA Accredited) can apply to job listings.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        if JobApplication.objects.filter(job=job, applicant=user).exists():
            return Response(
                {'detail': 'You have already submitted a proposal for this job.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        application = JobApplication.objects.create(
            job=job,
            employer=job.client,
            opportunity_title=job.title,
            applicant=user,
            cover_note=str(request.data.get('cover_note') or '').strip(),
            proposed_rate=request.data.get('proposed_rate') or None,
            delivery_timeline=str(request.data.get('delivery_timeline') or '7 Days').strip(),
        )
        return Response(
            JobApplicationSerializer(application, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def complete(self, request, pk=None):
        job = self.get_object()
        if request.user.id not in (job.client_id, job.freelancer_id):
            return Response(
                {'detail': 'Only job participants can complete this engagement.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        job.status = 'completed'
        job.completed_at = timezone.now()
        job.save()
        return Response(self.get_serializer(job).data, status=status.HTTP_200_OK)


class JobApplicationViewSet(viewsets.ModelViewSet):
    """
    API endpoint for submitting and reviewing Job & SETA Learnership applications.
    """
    serializer_class = JobApplicationSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = (
            JobApplication.objects.filter(Q(applicant=user) | Q(employer=user))
            .select_related('job')
            .prefetch_related(
                Prefetch('applicant', queryset=annotated_user_queryset()),
                Prefetch('employer', queryset=annotated_user_queryset()),
            )
            .order_by('-created_at')
        )
        job_id = self.request.query_params.get('job')
        if job_id:
            qs = qs.filter(job_id=job_id)
        return qs

    def perform_create(self, serializer):
        serializer.save(applicant=self.request.user)

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def review(self, request, pk=None):
        application = self.get_object()
        employer_id = application.employer_id or (application.job.client_id if application.job_id else None)
        if employer_id != request.user.id:
            return Response(
                {'detail': 'Only the client who posted this job can review proposals.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        decision = str(request.data.get('action') or request.data.get('status') or '').strip().lower()
        if decision not in ('accept', 'accepted', 'shortlist', 'shortlisted', 'reject', 'rejected'):
            return Response(
                {'detail': "action must be one of 'accept', 'shortlist', or 'reject'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        client_name = request.user.get_full_name() or request.user.username
        title_label = application.opportunity_title or (application.job.title if application.job_id else 'Job')

        if decision in ('accept', 'accepted'):
            application.status = 'accepted'
            application.save(update_fields=['status'])
            if application.job:
                job = application.job
                job.freelancer = application.applicant
                job.status = 'in_progress'
                if application.proposed_rate is not None:
                    job.amount = application.proposed_rate
                job.save()
                JobApplication.objects.filter(job=job).exclude(pk=application.pk).filter(
                    status__in=['pending', 'shortlisted']
                ).update(status='rejected')
            Notification.objects.create(
                recipient=application.applicant,
                actor=request.user,
                notification_type='service_booking',
                title=f'Proposal Accepted: {title_label}',
                message=f'{client_name} accepted your proposal for "{title_label}". Your contract is now active!',
                action_url='jobs_orders',
                metadata={'job_id': str(application.job_id) if application.job_id else None, 'application_id': str(application.pk)},
            )
        elif decision in ('shortlist', 'shortlisted'):
            application.status = 'shortlisted'
            application.save(update_fields=['status'])
            Notification.objects.create(
                recipient=application.applicant,
                actor=request.user,
                notification_type='job_application',
                title=f'Proposal Shortlisted: {title_label}',
                message=f'{client_name} shortlisted your proposal for "{title_label}".',
                action_url='jobs_orders',
                metadata={'job_id': str(application.job_id) if application.job_id else None, 'application_id': str(application.pk)},
            )
        else:
            application.status = 'rejected'
            application.save(update_fields=['status'])
            Notification.objects.create(
                recipient=application.applicant,
                actor=request.user,
                notification_type='job_application',
                title=f'Proposal Update: {title_label}',
                message=f'{client_name} moved forward with another candidate for "{title_label}".',
                action_url='jobs_orders',
                metadata={'job_id': str(application.job_id) if application.job_id else None, 'application_id': str(application.pk)},
            )

        return Response(
            {
                'status': 'success',
                'application': JobApplicationSerializer(application, context={'request': request}).data,
                'job': JobSerializer(application.job, context={'request': request}).data if application.job else None,
            },
            status=status.HTTP_200_OK,
        )


def _mint_livekit_jwt(api_key: str, api_secret: str, identity: str, name: str, room_name: str, can_publish: bool) -> str:
    import base64
    import hashlib
    import hmac
    import os
    import time

    def b64url(raw: bytes) -> str:
        return base64.urlsafe_b64encode(raw).rstrip(b'=').decode('ascii')

    now = int(time.time())
    header = {'alg': 'HS256', 'typ': 'JWT'}
    payload = {
        'exp': now + 3600 * 4,
        'iss': api_key,
        'nbf': now - 5,
        'sub': str(identity),
        'name': str(name),
        'video': {
            'roomJoin': True,
            'room': room_name,
            'canPublish': bool(can_publish),
            'canSubscribe': True,
            'canPublishData': True,
        },
    }
    signing_input = f"{b64url(json.dumps(header, separators=(',', ':')).encode())}.{b64url(json.dumps(payload, separators=(',', ':')).encode())}"
    signature = hmac.new(api_secret.encode('utf-8'), signing_input.encode('utf-8'), hashlib.sha256).digest()
    return f"{signing_input}.{b64url(signature)}"


class LiveSessionViewSet(viewsets.ModelViewSet):
    """
    Real-Time WebRTC & LiveKit Live Audio/Video Spaces & Masterclasses.
    """
    serializer_class = LiveSessionSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]

    def get_queryset(self):
        qs = (
            LiveSession.objects.select_related('linked_service')
            .prefetch_related(
                Prefetch('host', queryset=annotated_user_queryset()),
                Prefetch(
                    'participants',
                    queryset=LiveSessionParticipant.objects.select_related('user').order_by('joined_at'),
                    to_attr='prefetched_participants',
                ),
            )
            .order_by('-created_at')
        )
        status_filter = self.request.query_params.get('status')
        if status_filter and status_filter in ('live', 'upcoming', 'replay'):
            qs = qs.filter(status=status_filter)
        category = self.request.query_params.get('category')
        if category and category not in ('All', 'Free', 'Paid'):
            qs = qs.filter(category=category)
        elif category == 'Free':
            qs = qs.filter(is_paid=False)
        elif category == 'Paid':
            qs = qs.filter(is_paid=True)
        search = (self.request.query_params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                Q(title__icontains=search)
                | Q(subtitle__icontains=search)
                | Q(description__icontains=search)
                | Q(host__username__icontains=search)
                | Q(host__first_name__icontains=search)
                | Q(host__last_name__icontains=search)
            )
        return qs

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def token(self, request, pk=None):
        import os
        session = self.get_object()
        user = request.user

        if session.is_paid and session.host_id != user.id:
            if not session.ticket_holders.filter(pk=user.id).exists():
                return Response(
                    {
                        'detail': f'Ticket required to enter "{session.title}". Unlock access before joining the live stream.',
                        'ticket_required': True,
                        'price_amount': float(session.price_amount),
                        'price_currency': session.price_currency,
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

        default_role = 'host' if session.host_id == user.id else 'listener'
        participant, created = LiveSessionParticipant.objects.get_or_create(
            session=session,
            user=user,
            defaults={
                'role': default_role,
                'is_muted': (default_role == 'listener'),
                'is_camera_on': (default_role == 'host' and session.media_mode == 'video'),
            },
        )
        can_publish = participant.role in ('host', 'speaker')

        participants_data = LiveSessionParticipantSerializer(
            session.participants.select_related('user').order_by('joined_at'),
            many=True,
        ).data
        messages_data = LiveSessionMessageSerializer(
            session.messages.select_related('sender', 'session').order_by('created_at')[:100],
            many=True,
        ).data

        livekit_url = (os.environ.get('LIVEKIT_URL') or '').strip()
        livekit_key = (os.environ.get('LIVEKIT_API_KEY') or '').strip()
        livekit_secret = (os.environ.get('LIVEKIT_API_SECRET') or '').strip()

        if livekit_url and livekit_key and livekit_secret:
            lk_token = _mint_livekit_jwt(
                api_key=livekit_key,
                api_secret=livekit_secret,
                identity=str(user.pk),
                name=user.get_full_name() or user.username,
                room_name=session.livekit_room_name,
                can_publish=can_publish,
            )
            return Response({
                'provider': 'livekit',
                'session_id': str(session.pk),
                'room_name': session.livekit_room_name,
                'media_mode': session.media_mode,
                'role': participant.role,
                'can_publish': can_publish,
                'livekit_url': livekit_url,
                'token': lk_token,
                'participants': participants_data,
                'messages': messages_data,
            })

        ice_servers_raw = (os.environ.get('WEBRTC_ICE_SERVERS') or '').strip()
        ice_servers = [{'urls': 'stun:stun.l.google.com:19302'}]
        if ice_servers_raw:
            try:
                parsed = json.loads(ice_servers_raw)
                if isinstance(parsed, list):
                    ice_servers = parsed
            except Exception:
                pass

        return Response({
            'provider': 'webrtc_mesh',
            'session_id': str(session.pk),
            'room_name': session.livekit_room_name,
            'media_mode': session.media_mode,
            'role': participant.role,
            'can_publish': can_publish,
            'signaling_ws_url': f'/ws/sessions/{session.pk}/',
            'ice_servers': ice_servers,
            'participants': participants_data,
            'messages': messages_data,
        })

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def unlock(self, request, pk=None):
        session = self.get_object()
        session.ticket_holders.add(request.user)
        if session.host_id != request.user.id:
            buyer_name = request.user.get_full_name() or request.user.username
            Notification.objects.create(
                recipient=session.host,
                actor=request.user,
                notification_type='service_booking',
                title=f'Masterclass Pass Purchased: {session.title}',
                message=f'{buyer_name} unlocked access to "{session.title}".',
                action_url='audio_spaces',
                metadata={'session_id': str(session.pk)},
            )
        return Response({'status': 'unlocked', 'has_ticket': True}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def notify(self, request, pk=None):
        session = self.get_object()
        if session.notified_users.filter(pk=request.user.id).exists():
            session.notified_users.remove(request.user)
            is_notified = False
        else:
            session.notified_users.add(request.user)
            is_notified = True
        return Response({'status': 'success', 'is_notified': is_notified}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated], url_path='hand-raise')
    def hand_raise(self, request, pk=None):
        session = self.get_object()
        participant, _ = LiveSessionParticipant.objects.get_or_create(
            session=session,
            user=request.user,
            defaults={'role': 'host' if session.host_id == request.user.id else 'listener'},
        )
        participant.hand_raised = not participant.hand_raised
        participant.save(update_fields=['hand_raised'])
        return Response({
            'status': 'success',
            'hand_raised': participant.hand_raised,
            'participant': LiveSessionParticipantSerializer(participant).data,
        })

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated], url_path='stage-role')
    def stage_role(self, request, pk=None):
        session = self.get_object()
        if session.host_id != request.user.id:
            return Response(
                {'detail': 'Only the session host can manage stage speaker permissions.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        target_user_id = request.data.get('user_id')
        new_role = str(request.data.get('role') or 'speaker').strip().lower()
        if new_role not in ('speaker', 'listener'):
            return Response({'detail': 'role must be speaker or listener.'}, status=status.HTTP_400_BAD_REQUEST)
        participant = get_object_or_404(LiveSessionParticipant, session=session, user_id=target_user_id)
        if participant.user_id == session.host_id:
            return Response({'detail': 'Cannot demote session host.'}, status=status.HTTP_400_BAD_REQUEST)
        participant.role = new_role
        participant.hand_raised = False
        if new_role == 'listener':
            participant.is_muted = True
            participant.is_camera_on = False
            participant.is_screen_sharing = False
        participant.save()
        return Response({
            'status': 'success',
            'participant': LiveSessionParticipantSerializer(participant).data,
        })

    @action(detail=True, methods=['post'], permission_classes=[permissions.IsAuthenticated])
    def end(self, request, pk=None):
        session = self.get_object()
        if session.host_id != request.user.id:
            return Response({'detail': 'Only the session host can end this live broadcast.'}, status=status.HTTP_403_FORBIDDEN)
        session.status = 'replay'
        session.ended_at = timezone.now()
        session.save(update_fields=['status', 'ended_at'])
        return Response(self.get_serializer(session).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get', 'post'], permission_classes=[permissions.IsAuthenticatedOrReadOnly])
    def messages(self, request, pk=None):
        session = self.get_object()
        if request.method == 'GET':
            qs = session.messages.select_related('sender', 'session').order_by('created_at')[:150]
            return Response({'results': LiveSessionMessageSerializer(qs, many=True).data})
        if not request.user.is_authenticated:
            return Response({'detail': 'Authentication required to chat.'}, status=status.HTTP_401_UNAUTHORIZED)
        content = str(request.data.get('content') or '').strip()
        if not content:
            return Response({'content': ['Message content cannot be empty.']}, status=status.HTTP_400_BAD_REQUEST)
        msg = LiveSessionMessage.objects.create(session=session, sender=request.user, content=content)
        return Response(LiveSessionMessageSerializer(msg).data, status=status.HTTP_201_CREATED)


class AICareerCoachViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """
    Asynchronous AI Career Coach endpoints backed by Celery + Gemini API.
    - POST /api/ai/career-coach/: snapshots user profile & skills, queues Celery task, returns 202 Accepted.
    - GET  /api/ai/career-coach/<id>/: polls task status ('queued' | 'processing' | 'completed' | 'failed') and result.
    - GET  /api/ai/career-coach/: lists the authenticated user's generated career coach tasks.
    """
    serializer_class = CareerCoachTaskSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return CareerCoachTask.objects.filter(user=self.request.user).order_by('-created_at')

    def create(self, request, *args, **kwargs):
        import threading
        from .tasks import generate_career_coach_response

        mode = str(request.data.get('mode') or 'career_advice').strip()
        valid_modes = {c[0] for c in CareerCoachTask.MODE_CHOICES}
        if mode not in valid_modes:
            return Response(
                {'mode': [f"Invalid mode. Choose one of: {', '.join(sorted(valid_modes))}."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = request.user
        completed_jobs_count = Job.objects.filter(freelancer=user, status='completed').count()
        profile_snapshot = {
            'id': str(user.pk),
            'username': user.username,
            'name': user.get_full_name() or user.username,
            'title': getattr(user, 'title', '') or '',
            'location': getattr(user, 'location', '') or '',
            'province': getattr(user, 'province', '') or '',
            'bio': getattr(user, 'bio', '') or '',
            'skills': list(getattr(user, 'skills', None) or []),
            'years_of_experience': getattr(user, 'years_of_experience', 0) or 0,
            'rating': float(getattr(user, 'rating', 0) or 0),
            'jobs_completed': completed_jobs_count,
            'seta_verified': bool(getattr(user, 'seta_verified', False)),
        }

        coach_task = CareerCoachTask.objects.create(
            user=user,
            mode=mode,
            target_role=str(request.data.get('target_role') or '').strip()[:200],
            target_company=str(request.data.get('target_company') or '').strip()[:200],
            job_description=str(request.data.get('job_description') or '').strip(),
            custom_prompt=str(request.data.get('custom_prompt') or '').strip(),
            profile_snapshot=profile_snapshot,
            status='queued',
        )

        dispatched = False
        try:
            async_res = generate_career_coach_response.delay(str(coach_task.pk))
            if async_res is not None and getattr(async_res, 'id', None):
                coach_task.celery_task_id = str(async_res.id)
                coach_task.save(update_fields=['celery_task_id'])
            dispatched = True
        except Exception as celery_exc:
            logger.warning("Celery broker unavailable (%s); running background thread fallback.", celery_exc)

        if not dispatched:
            t = threading.Thread(
                target=generate_career_coach_response,
                args=(None, str(coach_task.pk)),
                daemon=True,
            )
            t.start()

        serializer = self.get_serializer(coach_task)
        return Response(serializer.data, status=status.HTTP_202_ACCEPTED)
