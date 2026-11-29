from datetime import date
from django.db.models import Avg
from django.utils import timezone
import uuid
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from django.contrib.auth.password_validation import validate_password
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


def validate_safe_media_url(value):
    """
    Ensure persisted media URLs use safe HTTP(S) or trusted local media paths.
    Blocks javascript:, data:, vbscript:, and arbitrary relative paths.
    """
    if value is None:
        return ''
    cleaned = str(value).strip()
    if not cleaned:
        return ''
    lower = cleaned.lower()
    if lower.startswith(('https://', 'http://', '/media/', '/api/media/')):
        return cleaned
    raise serializers.ValidationError(
        "Media URL must start with https://, http://, /media/, or /api/media/."
    )


class RegisterSerializer(serializers.ModelSerializer):
    """
    Handles user registration with username & email uniqueness,
    password confirmation, password strength validation, role assignment,
    POPIA consent recording, and age verification.
    Supports both confirm_password & password2, full_name & first_name/last_name,
    and multiple date formats (ISO YYYY-MM-DD, MM/DD/YYYY, DD/MM/YYYY).
    """
    password = serializers.CharField(write_only=True, required=True, style={'input_type': 'password'})
    confirm_password = serializers.CharField(write_only=True, required=False, allow_blank=True, style={'input_type': 'password'})
    password2 = serializers.CharField(write_only=True, required=False, allow_blank=True, style={'input_type': 'password'})
    email = serializers.EmailField(required=True)
    full_name = serializers.CharField(required=False, write_only=True, allow_blank=True)
    first_name = serializers.CharField(required=False, allow_blank=True)
    last_name = serializers.CharField(required=False, allow_blank=True)
    role = serializers.CharField(required=False, default='youth')
    date_of_birth = serializers.DateField(
        required=False,
        allow_null=True,
        input_formats=['%Y-%m-%d', '%m/%d/%Y', '%d/%m/%Y', '%Y/%m/%d', 'iso-8601']
    )
    marketing_consent = serializers.BooleanField(required=False, default=False)
    terms_accepted = serializers.BooleanField(required=False, default=True)

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'first_name',
            'last_name',
            'full_name',
            'password',
            'confirm_password',
            'password2',
            'role',
            'date_of_birth',
            'marketing_consent',
            'terms_accepted',
        ]

    def validate_username(self, value):
        if not value:
            raise serializers.ValidationError("Username is required.")
        norm_username = value.strip()
        if User.objects.filter(username__iexact=norm_username).exists():
            raise serializers.ValidationError("A user with this username already exists.")
        return norm_username

    def validate_email(self, value):
        if not value:
            raise serializers.ValidationError("Email address is required.")
        norm_email = value.strip().lower()
        if User.objects.filter(email__iexact=norm_email).exists():
            raise serializers.ValidationError("A user with this email address already exists.")
        return norm_email

    def validate(self, attrs):
        pwd = attrs.get('password')
        conf = attrs.get('confirm_password') or attrs.get('password2')
        if not conf:
            raise serializers.ValidationError({
                "confirm_password": "Password confirmation is required."
            })
        if pwd != conf:
            raise serializers.ValidationError({
                "confirm_password": "Password fields didn't match."
            })
        
        # Enforce configured password validators (including ComplexPasswordValidator)
        validate_password(pwd)

        # Age Gate Validation (COPPA & POPIA child information protection)
        dob = attrs.get('date_of_birth')
        if dob:
            today = date.today()
            age = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
            if age < 13:
                raise serializers.ValidationError({
                    "date_of_birth": "You must be at least 13 years old to create an account on SkillHub ZA under South African Child Online Safety guidelines."
                })
            if age < 18:
                attrs['is_minor'] = True
                attrs['parental_consent_token'] = str(uuid.uuid4())
            else:
                attrs['is_minor'] = False
                attrs['parental_consent_token'] = None

        return attrs

    def create(self, validated_data):
        validated_data.pop('confirm_password', None)
        validated_data.pop('password2', None)
        full_name = validated_data.pop('full_name', '')
        first_name = validated_data.pop('first_name', '')
        last_name = validated_data.pop('last_name', '')
        password = validated_data.pop('password')
        role = validated_data.pop('role', 'youth')
        date_of_birth = validated_data.pop('date_of_birth', None)
        marketing_consent = validated_data.pop('marketing_consent', False)
        terms_accepted = validated_data.pop('terms_accepted', True)
        is_minor = validated_data.pop('is_minor', False)
        parental_consent_token = validated_data.pop('parental_consent_token', None)
        
        if full_name and not (first_name or last_name):
            parts = full_name.strip().split(' ', 1)
            first_name = parts[0]
            last_name = parts[1] if len(parts) > 1 else ''

        now = timezone.now() if terms_accepted else None

        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data['email'],
            password=password,
            first_name=first_name,
            last_name=last_name,
            role=role,
            date_of_birth=date_of_birth,
            is_minor=is_minor,
            parental_consent_token=parental_consent_token,
            marketing_consent=marketing_consent,
            terms_accepted_at=now,
            privacy_policy_accepted_at=now,
            policy_version_agreed='1.0',
        )
        return user


class ReportSerializer(serializers.ModelSerializer):
    """
    Serializer for user content violation reports.
    """
    reporter = serializers.StringRelatedField(read_only=True)
    reason_display = serializers.CharField(source='get_reason_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = Report
        fields = [
            'id',
            'reporter',
            'content_type',
            'content_id',
            'reason',
            'reason_display',
            'comment',
            'status',
            'status_display',
            'created_at',
        ]
        read_only_fields = ['id', 'reporter', 'status', 'created_at']


class DMCARequestSerializer(serializers.ModelSerializer):
    """
    Serializer for DMCA / ECTA Chapter XI copyright takedown notices.
    """
    class Meta:
        model = DMCARequest
        fields = [
            'id',
            'complainant_name',
            'complainant_email',
            'copyrighted_work',
            'infringing_url',
            'good_faith_statement',
            'accuracy_statement',
            'electronic_signature',
            'status',
            'received_at',
        ]
        read_only_fields = ['id', 'status', 'received_at']


class PolicyVersionSerializer(serializers.ModelSerializer):
    """
    Serializer for legal document policy versions.
    """
    policy_type_display = serializers.CharField(source='get_policy_type_display', read_only=True)

    class Meta:
        model = PolicyVersion
        fields = [
            'id',
            'policy_type',
            'policy_type_display',
            'version',
            'title',
            'content',
            'effective_date',
            'is_active',
        ]



class UserSummarySerializer(serializers.ModelSerializer):
    """
    Compact User summary serializer used across feeds, reels, and profiles.
    Includes trust badges, dynamic stats, and location metadata.
    """
    full_name = serializers.SerializerMethodField()
    avatar = serializers.ImageField(required=False, allow_null=True)
    avatar_url = serializers.CharField(required=False, allow_blank=True, allow_null=True, max_length=1000)
    badges = serializers.SerializerMethodField()
    is_verified = serializers.BooleanField(source='verified', read_only=True)
    rating = serializers.SerializerMethodField()
    jobs_completed = serializers.SerializerMethodField()
    reviews_count = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'first_name',
            'last_name',
            'full_name',
            'title',
            'avatar',
            'avatar_url',
            'location',
            'province',
            'country',
            'bio',
            'role',
            'skills',
            'is_creator',
            'seta_verified',
            'verified',
            'is_verified',
            'badge',
            'badges',
            'rating',
            'hourly_rate',
            'availability',
            'years_of_experience',
            'response_time',
            'jobs_completed',
            'reviews_count',
            'last_seen',
        ]

    def get_full_name(self, obj):
        return obj.get_full_name() or obj.username

    def get_jobs_completed(self, obj):
        annotated = getattr(obj, '_jobs_completed_count', None)
        if annotated is not None:
            return annotated
        try:
            return obj.jobs.filter(status='completed').count()
        except Exception:
            return 0

    def get_reviews_count(self, obj):
        annotated = getattr(obj, '_reviews_count', None)
        if annotated is not None:
            return annotated
        try:
            return obj.reviews_received.count()
        except Exception:
            return 0

    def get_rating(self, obj):
        annotated = getattr(obj, '_avg_rating', None)
        if annotated is not None:
            return round(float(annotated), 2)
        try:
            agg = obj.reviews_received.aggregate(avg=Avg('rating'))
            if agg.get('avg') is not None:
                return round(float(agg['avg']), 2)
        except Exception:
            pass
        return float(obj.rating) if obj.rating else 0.0

    def get_badges(self, obj):
        badges = []
        if getattr(obj, 'verified', False):
            badges.append("Verified Pro")
        rating_val = self.get_rating(obj)
        if rating_val >= 4.8 and self.get_reviews_count(obj) > 0:
            badges.append("Top Rated")
        if getattr(obj, 'seta_verified', False):
            badges.append("SETA Accredited")
        if getattr(obj, 'badge', None):
            badges.append(obj.badge)
        return badges

    def to_representation(self, instance):
        data = super().to_representation(instance)
        # Privacy-first location: Only expose business location if explicitly approved
        if getattr(instance, 'show_on_map', False):
            data['business_name'] = getattr(instance, 'business_name', '')
            data['business_latitude'] = float(instance.business_latitude) if getattr(instance, 'business_latitude', None) else None
            data['business_longitude'] = float(instance.business_longitude) if getattr(instance, 'business_longitude', None) else None
            data['show_on_map'] = True
        else:
            data['show_on_map'] = False
        if not data.get('avatar') and getattr(instance, 'avatar_url', ''):
            data['avatar'] = instance.avatar_url
        data['avatar_url'] = data.get('avatar_url') or data.get('avatar') or ''
        return data


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    """
    Custom SimpleJWT Serializer that adds user data directly to the token response.
    """
    def validate(self, attrs):
        data = super().validate(attrs)
        data['user'] = UserSummarySerializer(self.user, context=self.context).data
        return data


class UserSerializer(serializers.ModelSerializer):
    """
    Full serializer for User profile details and customization (/api/users/me/).
    Dynamically computes jobs_completed, reviews_count, and rating from related models.
    """
    full_name = serializers.CharField(required=False, allow_blank=True)
    name = serializers.SerializerMethodField()
    avatar = serializers.ImageField(required=False, allow_null=True)
    avatar_url = serializers.CharField(required=False, allow_blank=True, allow_null=True, max_length=1000)
    is_verified = serializers.BooleanField(source='verified', read_only=True)
    jobs_completed = serializers.SerializerMethodField()
    reviews_count = serializers.SerializerMethodField()
    rating = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'first_name',
            'last_name',
            'full_name',
            'name',
            'title',
            'bio',
            'avatar',
            'avatar_url',
            'location',
            'province',
            'country',
            'skills',
            'is_creator',
            'role',
            'seta_verified',
            'verified',
            'is_verified',
            'badge',
            'rating',
            'hourly_rate',
            'availability',
            'years_of_experience',
            'response_time',
            'jobs_completed',
            'reviews_count',
            'date_joined',
            'last_seen',
        ]
        read_only_fields = [
            'id',
            'username',
            'seta_verified',
            'verified',
            'is_verified',
            'badge',
            'rating',
            'jobs_completed',
            'reviews_count',
            'date_joined',
            'last_seen',
        ]

    def get_name(self, obj):
        return obj.get_full_name() or obj.username

    def get_jobs_completed(self, obj):
        annotated = getattr(obj, '_jobs_completed_count', None)
        if annotated is not None:
            return annotated
        try:
            return obj.jobs.filter(status='completed').count()
        except Exception:
            return 0

    def get_reviews_count(self, obj):
        annotated = getattr(obj, '_reviews_count', None)
        if annotated is not None:
            return annotated
        try:
            return obj.reviews_received.count()
        except Exception:
            return 0

    def get_rating(self, obj):
        annotated = getattr(obj, '_avg_rating', None)
        if annotated is not None:
            return round(float(annotated), 2)
        try:
            agg = obj.reviews_received.aggregate(avg=Avg('rating'))
            if agg.get('avg') is not None:
                return round(float(agg['avg']), 2)
        except Exception:
            pass
        return float(obj.rating) if obj.rating else 0.0

    def validate_skills(self, value):
        if value is None:
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError("Skills must be a list of strings.")
        cleaned = []
        for item in value[:30]:
            text = str(item).strip()
            if text and text not in cleaned:
                cleaned.append(text[:60])
        return cleaned

    def validate_hourly_rate(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("Hourly rate cannot be negative.")
        return value

    def validate_avatar_url(self, value):
        return validate_safe_media_url(value)

    def to_internal_value(self, data):
        if isinstance(data, dict) and 'avatar' in data and (isinstance(data.get('avatar'), str) or data.get('avatar') is None):
            mutable = data.copy()
            raw_avatar = mutable.pop('avatar')
            if 'avatar_url' not in mutable:
                mutable['avatar_url'] = '' if raw_avatar is None else raw_avatar
            if raw_avatar is None or raw_avatar == '':
                mutable['avatar'] = None
            data = mutable
        return super().to_internal_value(data)

    def update(self, instance, validated_data):
        full_name = validated_data.pop('full_name', None)
        if full_name is None and isinstance(self.initial_data, dict):
            raw_name = self.initial_data.get('name')
            if isinstance(raw_name, str):
                full_name = raw_name

        if full_name is not None:
            parts = full_name.strip().split(' ', 1)
            validated_data['first_name'] = parts[0] if parts and parts[0] else ''
            validated_data['last_name'] = parts[1].strip() if len(parts) > 1 else ''

        if 'avatar_url' in validated_data and validated_data['avatar_url'] == '':
            # Clear ImageField if user explicitly cleared avatar URL
            validated_data.setdefault('avatar', None)

        return super().update(instance, validated_data)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data['full_name'] = instance.get_full_name() or instance.username
        if not data.get('avatar') and getattr(instance, 'avatar_url', ''):
            data['avatar'] = instance.avatar_url
        data['avatar_url'] = data.get('avatar_url') or data.get('avatar') or ''
        return data


class ProfileSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)

    class Meta:
        model = Profile
        fields = ['id', 'user', 'phone', 'education_level', 'matric_year', 'certificates_count', 'created_at']


class CommentSerializer(serializers.ModelSerializer):
    """
    Serializer for Comments on Posts.
    """
    author = UserSummarySerializer(read_only=True)

    class Meta:
        model = Comment
        fields = ['id', 'post', 'author', 'content', 'created_at', 'updated_at']
        read_only_fields = ['id', 'author', 'created_at', 'updated_at']

    def create(self, validated_data):
        # Automatically set author from request context
        user = self.context['request'].user
        return Comment.objects.create(author=user, **validated_data)

    def validate_content(self, value):
        """Sanitize comment content against XSS using bleach."""
        if not value:
            return value
        try:
            import bleach
            return bleach.clean(value, tags=[], strip=True).strip()
        except ImportError:
            import re
            return re.sub(r'<[^>]*?>', '', value).strip()


class LikeSerializer(serializers.ModelSerializer):
    user = UserSummarySerializer(read_only=True)

    class Meta:
        model = Like
        fields = ['id', 'post', 'user', 'created_at']
        read_only_fields = ['id', 'user', 'created_at']


class PostSerializer(serializers.ModelSerializer):
    """
    Serializer for Social Feed Posts with author details, counts, file uploads, and comments.
    Reads annotated counts and prefetched relations to prevent N+1 queries.
    """
    author = UserSummarySerializer(read_only=True)
    likes_count = serializers.SerializerMethodField()
    comments_count = serializers.SerializerMethodField()
    is_liked = serializers.SerializerMethodField()
    comments = CommentSerializer(many=True, read_only=True)
    media_file = serializers.ImageField(required=False, allow_null=True)
    video_file = serializers.FileField(required=False, allow_null=True)
    media_url = serializers.CharField(required=False, allow_blank=True, allow_null=True, max_length=1000)
    video_url = serializers.CharField(required=False, allow_blank=True, allow_null=True, max_length=1000)
    media_type = serializers.ChoiceField(choices=Post.MEDIA_TYPES, required=False, default='text')

    class Meta:
        model = Post
        fields = [
            'id',
            'author',
            'content',
            'media_type',
            'media_file',
            'video_file',
            'media_url',
            'video_url',
            'category',
            'hashtags',
            'created_at',
            'updated_at',
            'likes_count',
            'comments_count',
            'is_liked',
            'comments',
        ]
        read_only_fields = ['id', 'author', 'created_at', 'updated_at', 'likes_count', 'comments_count']

    def get_likes_count(self, obj):
        annotated = getattr(obj, '_likes_count', None)
        if annotated is not None:
            return annotated
        return obj.likes.count()

    def get_comments_count(self, obj):
        annotated = getattr(obj, '_comments_count', None)
        if annotated is not None:
            return annotated
        if hasattr(obj, '_prefetched_objects_cache') and 'comments' in obj._prefetched_objects_cache:
            return len(obj._prefetched_objects_cache['comments'])
        return obj.comments.count()

    def get_is_liked(self, obj):
        annotated = getattr(obj, '_is_liked', None)
        if annotated is not None:
            return bool(annotated)
        liked_ids = self.context.get('user_liked_post_ids')
        if liked_ids is not None:
            return obj.id in liked_ids
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return obj.likes.filter(user=request.user).exists()
        return False

    def validate_content(self, value):
        """
        Sanitize post content against XSS attacks using bleach.
        Strips all unsafe HTML/script tags while preserving clean text.
        """
        if not value:
            return value
        try:
            import bleach
            # Strip all HTML/script tags
            cleaned = bleach.clean(value, tags=[], strip=True)
            return cleaned.strip()
        except ImportError:
            import re
            return re.sub(r'<[^>]*?>', '', value).strip()

    def validate_media_url(self, value):
        return validate_safe_media_url(value)

    def validate_video_url(self, value):
        return validate_safe_media_url(value)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get('request')

        resolved_media = instance.media_url or None
        if not resolved_media and instance.media_file:
            try:
                resolved_media = request.build_absolute_uri(instance.media_file.url) if request else instance.media_file.url
            except Exception:
                resolved_media = None

        resolved_video = instance.video_url or None
        if not resolved_video and instance.video_file:
            try:
                resolved_video = request.build_absolute_uri(instance.video_file.url) if request else instance.video_file.url
            except Exception:
                resolved_video = None

        data['media_url'] = resolved_media
        data['video_url'] = resolved_video
        return data

    def create(self, validated_data):
        validated_data.pop('author', None)
        user = self.context['request'].user

        if validated_data.get('video_file') or validated_data.get('video_url'):
            validated_data['media_type'] = 'video'
        elif validated_data.get('media_file') or validated_data.get('media_url'):
            validated_data['media_type'] = 'image'
        else:
            validated_data['media_type'] = 'text'

        return Post.objects.create(author=user, **validated_data)


class EventSerializer(serializers.ModelSerializer):
    """
    Serializer for Community Events and Workshops.
    """
    organizer = UserSummarySerializer(read_only=True)
    attendees_count = serializers.SerializerMethodField()
    is_attending = serializers.SerializerMethodField()

    class Meta:
        model = Event
        fields = [
            'id',
            'title',
            'description',
            'date',
            'date_badge',
            'location',
            'organizer',
            'image_url',
            'category',
            'attendees_count',
            'is_attending',
            'created_at',
        ]
        read_only_fields = ['id', 'organizer', 'attendees_count', 'created_at']

    def get_attendees_count(self, obj):
        annotated = getattr(obj, '_attendees_count', None)
        if annotated is not None:
            return annotated
        if hasattr(obj, '_prefetched_objects_cache') and 'attendees' in obj._prefetched_objects_cache:
            return len(obj._prefetched_objects_cache['attendees'])
        return obj.attendees.count()

    def get_is_attending(self, obj):
        annotated = getattr(obj, '_is_attending', None)
        if annotated is not None:
            return bool(annotated)
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            if hasattr(obj, '_prefetched_objects_cache') and 'attendees' in obj._prefetched_objects_cache:
                return any(u.id == request.user.id for u in obj._prefetched_objects_cache['attendees'])
            return obj.attendees.filter(id=request.user.id).exists()
        return False

    def create(self, validated_data):
        user = self.context['request'].user
        return Event.objects.create(organizer=user, **validated_data)


class ServiceSerializer(serializers.ModelSerializer):
    """
    Serializer for Youth Freelance & Artisan Service Listings.
    Includes workshop coordinates and optional computed distance_km for radius queries.
    """
    provider = UserSummarySerializer(read_only=True)
    latitude = serializers.DecimalField(max_digits=9, decimal_places=6, required=False, allow_null=True)
    longitude = serializers.DecimalField(max_digits=9, decimal_places=6, required=False, allow_null=True)
    distance_km = serializers.SerializerMethodField()

    class Meta:
        model = Service
        fields = [
            'id',
            'title',
            'description',
            'provider',
            'price',
            'price_unit',
            'category',
            'image_url',
            'phone',
            'deliverables',
            'verified_youth',
            'location_name',
            'latitude',
            'longitude',
            'distance_km',
            'created_at',
        ]
        read_only_fields = ['id', 'provider', 'distance_km', 'created_at']

    def validate_latitude(self, value):
        if value is not None and not (-90 <= float(value) <= 90):
            raise serializers.ValidationError("Latitude must be between -90 and 90 degrees.")
        return value

    def validate_longitude(self, value):
        if value is not None and not (-180 <= float(value) <= 180):
            raise serializers.ValidationError("Longitude must be between -180 and 180 degrees.")
        return value

    def get_distance_km(self, obj):
        dist = getattr(obj, '_distance_km', None)
        if dist is not None:
            return round(float(dist), 2)
        dist_obj = getattr(obj, 'distance', None)
        if dist_obj is not None and hasattr(dist_obj, 'km'):
            return round(float(dist_obj.km), 2)
        return None

    def create(self, validated_data):
        user = self.context['request'].user
        return Service.objects.create(provider=user, **validated_data)


class ReelSerializer(serializers.ModelSerializer):
    """
    Serializer for Short Video Portfolio & Skills Showcases.
    Supports both multipart video_url file uploads and pre-signed R2/S3 stream URLs.
    """
    author = UserSummarySerializer(read_only=True)
    stream_url = serializers.CharField(required=False, allow_blank=True, allow_null=True, max_length=1000)

    class Meta:
        model = Reel
        fields = [
            'id',
            'author',
            'video_url',
            'stream_url',
            'caption',
            'audio_track',
            'tags',
            'category',
            'skills',
            'is_portfolio_piece',
            'views_count',
            'created_at',
        ]
        read_only_fields = ['id', 'author', 'created_at']

    def validate_stream_url(self, value):
        return validate_safe_media_url(value)

    def to_internal_value(self, data):
        if isinstance(data, dict) and isinstance(data.get('video_url'), str):
            mutable = data.copy()
            raw_url = mutable.pop('video_url')
            if 'stream_url' not in mutable:
                mutable['stream_url'] = raw_url
            data = mutable
        return super().to_internal_value(data)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get('request')
        resolved_video = getattr(instance, 'stream_url', '') or data.get('video_url')
        if not resolved_video and instance.video_url:
            try:
                resolved_video = request.build_absolute_uri(instance.video_url.url) if request else instance.video_url.url
            except Exception:
                resolved_video = None
        data['video_url'] = resolved_video
        return data

    def create(self, validated_data):
        validated_data.pop('author', None)
        user = self.context['request'].user
        return Reel.objects.create(author=user, **validated_data)


class MessageSerializer(serializers.ModelSerializer):
    """
    Serializer for Chat and Direct Messages.
    """
    sender = UserSummarySerializer(read_only=True)
    room_id = serializers.PrimaryKeyRelatedField(
        queryset=ChatRoom.objects.all(),
        source='room',
        required=False,
        allow_null=True
    )
    receiver_id = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(),
        source='receiver',
        required=False,
        allow_null=True,
        write_only=True
    )
    receiver = UserSummarySerializer(read_only=True)

    class Meta:
        model = Message
        fields = [
            'id',
            'room',
            'room_id',
            'sender',
            'receiver',
            'receiver_id',
            'content',
            'text',
            'media_url',
            'message_type',
            'delivery_status',
            'metadata',
            'is_read',
            'timestamp',
        ]
        read_only_fields = ['id', 'room', 'sender', 'timestamp']

    def create(self, validated_data):
        sender = self.context['request'].user
        # Sync content and text
        if 'content' in validated_data and not validated_data.get('text'):
            validated_data['text'] = validated_data['content']
        elif 'text' in validated_data and not validated_data.get('content'):
            validated_data['content'] = validated_data['text']
        return Message.objects.create(sender=sender, **validated_data)


class ChatRoomSerializer(serializers.ModelSerializer):
    """
    Serializer for Chat Rooms and Conversations.
    """
    participants = UserSummarySerializer(many=True, read_only=True)
    participant_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=User.objects.all(),
        source='participants',
        write_only=True,
        required=False
    )
    last_message = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()

    class Meta:
        model = ChatRoom
        fields = [
            'id',
            'name',
            'participants',
            'participant_ids',
            'last_message',
            'unread_count',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_last_message(self, obj):
        prefetched = getattr(obj, 'prefetched_messages', None)
        if prefetched is not None:
            last = prefetched[0] if prefetched else None
        else:
            last = obj.last_message
        if last:
            return {
                'id': last.id,
                'content': last.content or last.text,
                'sender': last.sender.username,
                'sender_name': last.sender.get_full_name() or last.sender.username,
                'timestamp': last.timestamp,
            }
        return None

    def get_unread_count(self, obj):
        request = self.context.get('request')
        if not (request and request.user.is_authenticated):
            return 0
        prefetched = getattr(obj, 'prefetched_messages', None)
        if prefetched is not None:
            user_id = request.user.id
            return sum(1 for m in prefetched if not m.is_read and m.sender_id != user_id)
        return obj.messages.filter(is_read=False).exclude(sender=request.user).count()

    def create(self, validated_data):
        participants = validated_data.pop('participants', [])
        user = self.context['request'].user
        room = ChatRoom.objects.create(**validated_data)
        room.participants.add(user)
        for p in participants:
            room.participants.add(p)
        return room


class ExternalCourseSerializer(serializers.ModelSerializer):
    """
    Serializer for external course discovery catalog items.
    Enforces required external_url, automatic submitted_by assignment,
    read-only moderation approval state, and dynamic is_saved bookmark state.
    """
    submitted_by_username = serializers.ReadOnlyField(source='submitted_by.username')
    submitted_by_name = serializers.SerializerMethodField()
    is_saved = serializers.SerializerMethodField()

    class Meta:
        model = ExternalCourse
        fields = [
            'id',
            'title',
            'provider_name',
            'provider_logo_url',
            'external_url',
            'description',
            'category',
            'skill_tags',
            'course_type',
            'price_type',
            'price_amount',
            'duration',
            'level',
            'language',
            'region',
            'rating',
            'reviews_count',
            'enrolled_count',
            'banner_image_url',
            'submitted_by',
            'submitted_by_username',
            'submitted_by_name',
            'is_approved',
            'is_flagged',
            'is_saved',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'is_approved',
            'is_flagged',
            'rating',
            'reviews_count',
            'enrolled_count',
            'submitted_by',
            'created_at',
            'updated_at',
        ]

    def get_submitted_by_name(self, obj):
        if obj.submitted_by:
            return obj.submitted_by.get_full_name() or obj.submitted_by.username
        return None

    def get_is_saved(self, obj):
        annotated = getattr(obj, '_is_saved', None)
        if annotated is not None:
            return bool(annotated)
        saved_ids = self.context.get('saved_course_ids')
        if saved_ids is not None:
            return obj.id in saved_ids
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return SavedCourse.objects.filter(user=request.user, course=obj).exists()
        return False

    def validate_external_url(self, value):
        if not value or not (value.startswith('http://') or value.startswith('https://')):
            raise serializers.ValidationError("A valid HTTP/HTTPS external enrollment URL is required.")
        return value

    def create(self, validated_data):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            validated_data['submitted_by'] = request.user
        validated_data['is_approved'] = False  # Always require moderator review
        return super().create(validated_data)


class SavedCourseSerializer(serializers.ModelSerializer):
    """
    Serializer for user saved courses wishlist.
    """
    course = ExternalCourseSerializer(read_only=True)
    course_id = serializers.PrimaryKeyRelatedField(
        queryset=ExternalCourse.objects.all(),
        source='course',
        write_only=True
    )

    class Meta:
        model = SavedCourse
        fields = [
            'id',
            'user',
            'course',
            'course_id',
            'saved_at',
        ]
        read_only_fields = ['id', 'user', 'saved_at']

    def create(self, validated_data):
        user = self.context['request'].user
        course = validated_data['course']
        saved, _ = SavedCourse.objects.get_or_create(user=user, course=course)
        return saved


class MapPinSerializer(serializers.ModelSerializer):
    """
    Privacy-first public map pin serializer.
    CRITICAL: Never returns user personal address, home coordinates, or province.
    Only returns public business designated coordinates where show_on_map=True.
    """
    pin_type = serializers.SerializerMethodField()
    title = serializers.SerializerMethodField()
    owner_name = serializers.SerializerMethodField()
    category = serializers.SerializerMethodField()
    avatar = serializers.SerializerMethodField()
    business_latitude = serializers.FloatField()
    business_longitude = serializers.FloatField()
    address = serializers.CharField(source='business_address', read_only=True)
    distance_km = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id',
            'pin_type',
            'username',
            'title',
            'business_name',
            'owner_name',
            'business_latitude',
            'business_longitude',
            'address',
            'category',
            'rating',
            'avatar',
            'distance_km',
        ]
        read_only_fields = fields

    def get_pin_type(self, obj):
        return 'business'

    def get_title(self, obj):
        return obj.business_name or obj.get_full_name() or obj.username

    def get_owner_name(self, obj):
        return obj.get_full_name() or obj.username

    def get_distance_km(self, obj):
        dist = getattr(obj, '_distance_km', None)
        if dist is not None:
            return round(float(dist), 2)
        dist_obj = getattr(obj, 'distance', None)
        if dist_obj is not None and hasattr(dist_obj, 'km'):
            return round(float(dist_obj.km), 2)
        return None

    def get_category(self, obj):
        if obj.skills and len(obj.skills) > 0:
            return obj.skills[0]
        return getattr(obj, 'primarySkill', None) or "Services & Trades"

    def get_avatar(self, obj):
        if getattr(obj, 'avatar_url', None):
            return obj.avatar_url
        if getattr(obj, 'avatar', None):
            try:
                return obj.avatar.url
            except Exception:
                return str(obj.avatar)
        return 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80'


class BusinessLocationUpdateSerializer(serializers.ModelSerializer):
    """
    Serializer for authenticated user updating their public business address & map toggle.
    """
    class Meta:
        model = User
        fields = [
            'business_name',
            'business_address',
            'business_latitude',
            'business_longitude',
            'show_on_map',
        ]

    def validate_business_latitude(self, value):
        if value is not None and not (-90 <= float(value) <= 90):
            raise serializers.ValidationError("business_latitude must be between -90 and 90.")
        return value

    def validate_business_longitude(self, value):
        if value is not None and not (-180 <= float(value) <= 180):
            raise serializers.ValidationError("business_longitude must be between -180 and 180.")
        return value


class JobSerializer(serializers.ModelSerializer):
    """
    Serializer for marketplace jobs / escrow engagements.
    """
    client = UserSummarySerializer(read_only=True)
    freelancer = UserSummarySerializer(read_only=True)
    freelancer_id = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(),
        source='freelancer',
        write_only=True,
        required=False,
        allow_null=True,
    )
    applications_count = serializers.SerializerMethodField()

    class Meta:
        model = Job
        fields = [
            'id',
            'client',
            'freelancer',
            'freelancer_id',
            'title',
            'description',
            'category',
            'location',
            'deadline',
            'skills_required',
            'verified_pros_only',
            'amount',
            'status',
            'applications_count',
            'created_at',
            'completed_at',
        ]
        read_only_fields = ['id', 'client', 'created_at', 'completed_at', 'applications_count']

    def get_applications_count(self, obj):
        annotated = getattr(obj, '_applications_count', None)
        if annotated is not None:
            return annotated
        if hasattr(obj, '_prefetched_objects_cache') and 'applications' in obj._prefetched_objects_cache:
            return len(obj._prefetched_objects_cache['applications'])
        return obj.applications.count()

    def create(self, validated_data):
        validated_data.pop('client', None)
        user = self.context['request'].user
        if validated_data.get('freelancer') and validated_data.get('status') in (None, 'pending'):
            validated_data['status'] = 'in_progress'
        return Job.objects.create(client=user, **validated_data)


class JobApplicationSerializer(serializers.ModelSerializer):
    """
    Serializer for Job & SETA Learnership applications.
    Enforces that only verified pros can apply to verified-pro Job listings.
    """
    applicant = UserSummarySerializer(read_only=True)
    employer = UserSummarySerializer(read_only=True)
    job_id = serializers.PrimaryKeyRelatedField(
        queryset=Job.objects.all(),
        source='job',
        required=False,
        allow_null=True,
    )
    employer_id = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(),
        source='employer',
        write_only=True,
        required=False,
        allow_null=True,
    )

    class Meta:
        model = JobApplication
        fields = [
            'id',
            'job',
            'job_id',
            'opportunity_id',
            'opportunity_title',
            'employer',
            'employer_id',
            'applicant',
            'cover_note',
            'proposed_rate',
            'delivery_timeline',
            'status',
            'created_at',
        ]
        read_only_fields = ['id', 'job', 'employer', 'applicant', 'status', 'created_at']

    def validate(self, attrs):
        job = attrs.get('job')
        opportunity_id = (attrs.get('opportunity_id') or '').strip()
        opportunity_title = (attrs.get('opportunity_title') or '').strip()
        request = self.context.get('request')

        if not job and not opportunity_id and not opportunity_title:
            raise serializers.ValidationError(
                "Please specify a job_id or an opportunity_id/opportunity_title."
            )

        if job and request and request.user.is_authenticated:
            user = request.user
            if job.client_id == user.id:
                raise serializers.ValidationError("You cannot apply to your own job listing.")
            if job.status != 'pending':
                raise serializers.ValidationError("This job is no longer accepting proposals.")
            if job.verified_pros_only and not (getattr(user, 'verified', False) or getattr(user, 'seta_verified', False)):
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied(
                    "Only verified professionals (Verified Pro or SETA Accredited) can apply to job listings."
                )
            if JobApplication.objects.filter(job=job, applicant=user).exists():
                raise serializers.ValidationError("You have already submitted a proposal for this job.")

        return attrs

    def create(self, validated_data):
        user = self.context['request'].user
        job = validated_data.get('job')
        if job and not validated_data.get('employer'):
            validated_data['employer'] = job.client
        if job and not validated_data.get('opportunity_title'):
            validated_data['opportunity_title'] = job.title
        return JobApplication.objects.create(applicant=user, **validated_data)


class NotificationSerializer(serializers.ModelSerializer):
    """
    Serializer for persistent real-time notifications pushed over Django Channels.
    Exposes both Django snake_case fields (`notification_type`, `is_read`) and UI aliases (`type`, `read`).
    """
    actor = UserSummarySerializer(read_only=True)
    type = serializers.CharField(source='notification_type', read_only=True)
    read = serializers.BooleanField(source='is_read', read_only=True)

    class Meta:
        model = Notification
        fields = [
            'id',
            'recipient',
            'actor',
            'notification_type',
            'type',
            'title',
            'message',
            'action_url',
            'metadata',
            'is_read',
            'read',
            'created_at',
        ]
        read_only_fields = fields


class LiveSessionParticipantSerializer(serializers.ModelSerializer):
    user_id = serializers.CharField(source='user.pk', read_only=True)
    username = serializers.CharField(source='user.username', read_only=True)
    name = serializers.SerializerMethodField()
    avatar = serializers.SerializerMethodField()

    class Meta:
        model = LiveSessionParticipant
        fields = [
            'id',
            'user_id',
            'username',
            'name',
            'avatar',
            'role',
            'hand_raised',
            'is_muted',
            'is_camera_on',
            'is_screen_sharing',
            'joined_at',
        ]
        read_only_fields = fields

    def get_name(self, obj):
        return obj.user.get_full_name() or obj.user.username

    def get_avatar(self, obj):
        if getattr(obj.user, 'avatar', None):
            try:
                return obj.user.avatar.url
            except Exception:
                pass
        return getattr(obj.user, 'avatar_url', '') or ''


class LiveSessionMessageSerializer(serializers.ModelSerializer):
    session_id = serializers.CharField(source='session.pk', read_only=True)
    sender_id = serializers.CharField(source='sender.pk', read_only=True)
    sender_name = serializers.SerializerMethodField()
    sender_username = serializers.CharField(source='sender.username', read_only=True)
    sender_avatar = serializers.SerializerMethodField()
    is_host = serializers.SerializerMethodField()

    class Meta:
        model = LiveSessionMessage
        fields = [
            'id',
            'session_id',
            'sender_id',
            'sender_name',
            'sender_username',
            'sender_avatar',
            'content',
            'is_host',
            'created_at',
        ]
        read_only_fields = fields

    def get_sender_name(self, obj):
        return obj.sender.get_full_name() or obj.sender.username

    def get_sender_avatar(self, obj):
        if getattr(obj.sender, 'avatar', None):
            try:
                return obj.sender.avatar.url
            except Exception:
                pass
        return getattr(obj.sender, 'avatar_url', '') or ''

    def get_is_host(self, obj):
        return obj.sender_id == obj.session.host_id


class LiveSessionSerializer(serializers.ModelSerializer):
    host = UserSummarySerializer(read_only=True)
    speakers = serializers.SerializerMethodField()
    listeners = serializers.SerializerMethodField()
    speakers_count = serializers.SerializerMethodField()
    listeners_count = serializers.SerializerMethodField()
    has_ticket = serializers.SerializerMethodField()
    is_notified = serializers.SerializerMethodField()
    starts_in_text = serializers.SerializerMethodField()
    linked_service_id = serializers.CharField(source='linked_service.pk', read_only=True, default=None)
    linked_service_title = serializers.CharField(source='linked_service.title', read_only=True, default=None)

    class Meta:
        model = LiveSession
        fields = [
            'id',
            'title',
            'subtitle',
            'description',
            'category',
            'media_mode',
            'agenda',
            'host',
            'host_role',
            'status',
            'speakers_count',
            'listeners_count',
            'duration',
            'scheduled_for',
            'scheduled_date_formatted',
            'starts_in_text',
            'is_paid',
            'price_amount',
            'price_currency',
            'has_ticket',
            'is_notified',
            'livekit_room_name',
            'speakers',
            'listeners',
            'recording_url',
            'replay_views_count',
            'linked_service_id',
            'linked_service_title',
            'created_at',
        ]
        read_only_fields = ['id', 'host', 'livekit_room_name', 'replay_views_count', 'created_at']

    def _get_participants(self, obj):
        if hasattr(obj, 'prefetched_participants'):
            return obj.prefetched_participants
        return list(obj.participants.select_related('user').all())

    def get_speakers(self, obj):
        parts = [p for p in self._get_participants(obj) if p.role in ('host', 'speaker')]
        return LiveSessionParticipantSerializer(parts, many=True).data

    def get_listeners(self, obj):
        parts = [p for p in self._get_participants(obj) if p.role == 'listener']
        return LiveSessionParticipantSerializer(parts, many=True).data

    def get_speakers_count(self, obj):
        return len([p for p in self._get_participants(obj) if p.role in ('host', 'speaker')])

    def get_listeners_count(self, obj):
        return len([p for p in self._get_participants(obj) if p.role == 'listener'])

    def get_has_ticket(self, obj):
        if not obj.is_paid:
            return True
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if not user or not user.is_authenticated:
            return False
        if obj.host_id == user.id:
            return True
        return obj.ticket_holders.filter(pk=user.id).exists()

    def get_is_notified(self, obj):
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if not user or not user.is_authenticated:
            return False
        return obj.notified_users.filter(pk=user.id).exists()

    def get_starts_in_text(self, obj):
        if obj.status == 'live':
            return 'Live Now'
        if obj.status == 'replay':
            return 'Recorded Replay'
        return obj.scheduled_date_formatted or 'Scheduled Soon'

    def create(self, validated_data):
        validated_data.pop('host', None)
        user = self.context['request'].user
        room_slug = f"skillhub-room-{uuid.uuid4().hex[:12]}"
        host_role = validated_data.pop('host_role', None) or getattr(user, 'title', '') or 'Verified Host'
        session = LiveSession.objects.create(
            host=user,
            host_role=host_role,
            livekit_room_name=room_slug,
            **validated_data,
        )
        LiveSessionParticipant.objects.create(
            session=session,
            user=user,
            role='host',
            hand_raised=False,
            is_muted=False,
            is_camera_on=(session.media_mode == 'video'),
        )
        return session


class CareerCoachTaskSerializer(serializers.ModelSerializer):
    class Meta:
        model = CareerCoachTask
        fields = [
            'id',
            'mode',
            'target_role',
            'target_company',
            'job_description',
            'custom_prompt',
            'profile_snapshot',
            'celery_task_id',
            'status',
            'result',
            'error_message',
            'created_at',
            'completed_at',
        ]
        read_only_fields = [
            'id',
            'profile_snapshot',
            'celery_task_id',
            'status',
            'result',
            'error_message',
            'created_at',
            'completed_at',
        ]



