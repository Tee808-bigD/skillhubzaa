from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    UserViewSet,
    PostViewSet,
    CommentViewSet,
    LikeViewSet,
    EventViewSet,
    ServiceViewSet,
    ReelViewSet,
    MessageViewSet,
    ChatRoomViewSet,
    ConversationViewSet,
    AvatarUpdateView,
    RegisterView,
    LogoutView,
    AcceptTermsView,
    DataExportView,
    DeleteAccountView,
    ReportViewSet,
    DMCARequestView,
    LegalDocumentView,
    ExternalCourseViewSet,
    SavedCourseViewSet,
    MapPinsListView,
    BusinessLocationUpdateView,
    HealthCheckView,
    PresignedUploadView,
    LocalMediaUploadView,
    NotificationViewSet,
    JobViewSet,
    JobApplicationViewSet,
    LiveSessionViewSet,
    AICareerCoachViewSet,
)

router = DefaultRouter()
router.register(r'users', UserViewSet, basename='user')
router.register(r'posts', PostViewSet, basename='post')
router.register(r'comments', CommentViewSet, basename='comment')
router.register(r'likes', LikeViewSet, basename='like')
router.register(r'events', EventViewSet, basename='event')
router.register(r'services', ServiceViewSet, basename='service')
router.register(r'reels', ReelViewSet, basename='reel')
router.register(r'messages', MessageViewSet, basename='message')
router.register(r'rooms', ChatRoomViewSet, basename='chatroom')
router.register(r'conversations', ConversationViewSet, basename='conversation')
router.register(r'reports', ReportViewSet, basename='report')
router.register(r'courses', ExternalCourseViewSet, basename='external-course')
router.register(r'saved-courses', SavedCourseViewSet, basename='saved-course')
router.register(r'notifications', NotificationViewSet, basename='notification')
router.register(r'jobs', JobViewSet, basename='job')
router.register(r'job-applications', JobApplicationViewSet, basename='job-application')
router.register(r'live-sessions', LiveSessionViewSet, basename='live-session')
router.register(r'ai/career-coach', AICareerCoachViewSet, basename='ai-career-coach')

urlpatterns = [
    # Observability / Health Check
    path('health/', HealthCheckView.as_view(), name='core-health-check'),
    # Direct Media Uploads (Cloudflare R2 / AWS S3 Pre-Signed URLs)
    path('media/presign/', PresignedUploadView.as_view(), name='core-media-presign'),
    path('uploads/presign/', PresignedUploadView.as_view(), name='core-uploads-presign'),
    path('media/local-upload/', LocalMediaUploadView.as_view(), name='core-local-media-upload'),
    # POPIA Compliance & Consent Endpoints
    path('auth/register/', RegisterView.as_view(), name='core-auth-register'),
    path('auth/logout/', LogoutView.as_view(), name='core-auth-logout'),
    path('auth/accept-terms/', AcceptTermsView.as_view(), name='core-auth-accept-terms'),
    # POPIA Data Subject Rights (Access & Deletion)
    path('users/data-export/', DataExportView.as_view(), name='core-user-data-export'),
    path('users/delete-account/', DeleteAccountView.as_view(), name='core-user-delete-account'),
    path('users/avatar/', AvatarUpdateView.as_view(), name='user-avatar-update'),
    # Safe Harbor & DMCA
    path('dmca/', DMCARequestView.as_view(), name='core-dmca-request'),
    # Privacy-First OpenStreetMap Map Pins & Business Location
    path('map/pins/', MapPinsListView.as_view(), name='core-map-pins'),
    path('users/business-location/', BusinessLocationUpdateView.as_view(), name='core-business-location'),
    # Legal Documents (Terms, Privacy Policy, Community Guidelines)
    path('legal/<str:policy_type>/', LegalDocumentView.as_view(), name='core-legal-document'),
    path('', include(router.urls)),
]
