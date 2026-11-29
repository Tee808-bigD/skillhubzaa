import uuid
from django.conf import settings
from django.db import models
from django.contrib.auth.models import AbstractUser
from django.utils.translation import gettext_lazy as _

USE_POSTGIS = getattr(settings, 'USE_POSTGIS', False)
if USE_POSTGIS:
    try:
        from django.contrib.gis.db import models as gis_models
        from django.contrib.gis.geos import Point
    except Exception:
        gis_models = None
        Point = None
else:
    gis_models = None
    Point = None

PROVINCE_CHOICES = [
    ('Gauteng', 'Gauteng'),
    ('Western Cape', 'Western Cape'),
    ('KwaZulu-Natal', 'KwaZulu-Natal'),
    ('Eastern Cape', 'Eastern Cape'),
    ('Limpopo', 'Limpopo'),
    ('Mpumalanga', 'Mpumalanga'),
    ('North West', 'North West'),
    ('Free State', 'Free State'),
    ('Northern Cape', 'Northern Cape'),
    ('All South Africa', 'All South Africa'),
]

ROLE_CHOICES = [
    ('youth', 'Youth / Job Seeker'),
    ('mentor', 'Industry Mentor'),
    ('employer', 'Employer / Enterprise'),
    ('trainer', 'Accredited Trainer / SETA'),
]

SERVICE_CATEGORY_CHOICES = [
    ('web_dev', 'Web & App Development'),
    ('graphic_design', 'Graphic & UI Design'),
    ('solar_repair', 'Solar & Electrical Trades'),
    ('tutoring', 'Academic & Coding Tutoring'),
    ('phone_repair', 'Phone & Device Repair'),
    ('catering', 'Catering & Event Planning'),
    ('photography', 'Photography & Videography'),
    ('trades', 'Artisanal & Technical Trades'),
]


class User(AbstractUser):
    """
    Custom User Model extending Django's AbstractUser.
    Adds specialized fields for South African creators and youth.
    """
    title = models.CharField(_('Professional Title'), max_length=150, blank=True, default='')
    bio = models.TextField(_('Bio'), blank=True, default='')
    avatar = models.ImageField(
        _('Avatar Image'),
        upload_to='avatars/',
        blank=True,
        null=True
    )
    avatar_url = models.URLField(_('Avatar Cloud URL'), max_length=1000, blank=True, default='')
    location = models.CharField(_('Location / City'), max_length=150, blank=True, default='', db_index=True)
    province = models.CharField(_('Province'), max_length=50, choices=PROVINCE_CHOICES, default='Gauteng', db_index=True)
    skills = models.JSONField(_('Skills List'), default=list, blank=True)
    is_creator = models.BooleanField(_('Is Content Creator'), default=False, db_index=True)
    role = models.CharField(_('Role'), max_length=20, choices=ROLE_CHOICES, default='youth', db_index=True)
    seta_verified = models.BooleanField(_('SETA Verified Learner'), default=False)
    verified = models.BooleanField(_('Verified Profile'), default=False, db_index=True)
    badge = models.CharField(_('Profile Badge'), max_length=100, blank=True, null=True, default='')
    rating = models.DecimalField(_('Professional Rating'), max_digits=3, decimal_places=2, default=0.00, db_index=True)
    hourly_rate = models.DecimalField(_('Hourly Rate in USD'), max_digits=6, decimal_places=2, default=None, null=True, blank=True, db_index=True)
    availability = models.CharField(_('Availability'), max_length=60, blank=True, default='Available Now')
    years_of_experience = models.CharField(_('Years of Experience'), max_length=50, blank=True, default='')
    response_time = models.CharField(_('Response Time'), max_length=50, blank=True, default='')
    country = models.CharField(_('Country'), max_length=100, default='South Africa', blank=True, db_index=True)
    last_seen = models.DateTimeField(_('Last Seen At'), null=True, blank=True, db_index=True)

    # POPIA Compliance (Protection of Personal Information Act) & Consent
    terms_accepted_at = models.DateTimeField(_('Terms Accepted At'), null=True, blank=True)
    privacy_policy_accepted_at = models.DateTimeField(_('Privacy Policy Accepted At'), null=True, blank=True)
    marketing_consent = models.BooleanField(_('Marketing Communications Consent'), default=False)
    policy_version_agreed = models.CharField(_('Policy Version Agreed'), max_length=20, default='1.0')

    # Age Verification & Minor Protection
    date_of_birth = models.DateField(_('Date of Birth'), null=True, blank=True)
    is_minor = models.BooleanField(_('Is Minor Under 18'), default=False)
    parental_consent_token = models.CharField(_('Parental Consent Token'), max_length=100, blank=True, null=True)

    # Business Location (For Public Display ONLY if explicitly enabled by user)
    business_name = models.CharField(_('Business / Trade Name'), max_length=200, blank=True)
    business_address = models.CharField(
        _('Business Street Address'), 
        max_length=500, 
        blank=True, 
        help_text="Full street address of your business"
    )
    business_latitude = models.DecimalField(_('Business Latitude'), max_digits=9, decimal_places=6, null=True, blank=True, db_index=True)
    business_longitude = models.DecimalField(_('Business Longitude'), max_digits=9, decimal_places=6, null=True, blank=True, db_index=True)
    if gis_models is not None:
        business_point = gis_models.PointField(_('Business Spatial Point'), srid=4326, geography=True, null=True, blank=True)
    show_on_map = models.BooleanField(
        _('Show on Public Map'), 
        default=False, 
        db_index=True,
        help_text="If checked, your business location will be publicly visible on the map."
    )
    # Personal Location (NEVER public - keep existing `location` and `province` for city-level display only)

    class Meta:
        verbose_name = _('User')
        verbose_name_plural = _('Users')
        ordering = ['-date_joined']
        indexes = [
            models.Index(fields=['-date_joined']),
            models.Index(fields=['is_creator', '-rating']),
            models.Index(fields=['location', 'province']),
            models.Index(fields=['show_on_map', 'business_latitude', 'business_longitude']),
        ]

    def save(self, *args, **kwargs):
        if gis_models is not None and Point is not None and hasattr(self, 'business_point'):
            if self.business_latitude is not None and self.business_longitude is not None:
                self.business_point = Point(float(self.business_longitude), float(self.business_latitude), srid=4326)
            else:
                self.business_point = None
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.username} ({self.get_full_name() or self.role})"


class Profile(models.Model):
    """
    Additional Profile metadata linked OneToOne with User.
    """
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    phone = models.CharField(_('Phone Number'), max_length=30, blank=True, default='')
    education_level = models.CharField(_('Education Level'), max_length=100, default='Matric / Grade 12')
    matric_year = models.PositiveIntegerField(_('Matric Completion Year'), null=True, blank=True)
    certificates_count = models.PositiveIntegerField(_('Verified Certificates Count'), default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Profile of {self.user.username}"


class Post(models.Model):
    """
    Social feed post supporting text, media uploads, and video snippets.
    """
    MEDIA_TYPES = [
        ('text', 'Text Only'),
        ('image', 'Image'),
        ('video', 'Video'),
    ]

    author = models.ForeignKey(User, on_delete=models.CASCADE, related_name='posts')
    content = models.TextField(_('Post Content'))
    media_type = models.CharField(_('Media Type'), max_length=10, choices=MEDIA_TYPES, default='text')
    media_file = models.ImageField(_('Media Image File'), upload_to='posts/media/', blank=True, null=True)
    video_file = models.FileField(_('Video File'), upload_to='posts/videos/', blank=True, null=True)
    media_url = models.URLField(_('Media Image Cloud URL'), max_length=1000, blank=True, default='')
    video_url = models.URLField(_('Video Cloud URL'), max_length=1000, blank=True, default='')
    category = models.CharField(_('Category'), max_length=100, default='General', db_index=True)
    hashtags = models.CharField(_('Hashtags'), max_length=300, blank=True, default='')

    # Safe Harbor & Content Moderation (ECTA Chapter XI)
    MODERATION_STATUS_CHOICES = [
        ('approved', 'Approved'),
        ('pending', 'Pending Review'),
        ('removed', 'Removed for Policy Violation'),
    ]
    moderation_status = models.CharField(
        _('Moderation Status'),
        max_length=20,
        choices=MODERATION_STATUS_CHOICES,
        default='approved',
        db_index=True
    )
    is_flagged = models.BooleanField(_('Is Flagged for Moderation'), default=False, db_index=True)
    is_age_restricted = models.BooleanField(_('Is Age Restricted (18+)'), default=False, db_index=True)

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at', '-id']
        verbose_name = _('Post')
        verbose_name_plural = _('Posts')
        indexes = [
            models.Index(fields=['-created_at', '-id']),
            models.Index(fields=['moderation_status', 'is_age_restricted', '-created_at']),
            models.Index(fields=['category', '-created_at']),
        ]

    def __str__(self):
        return f"Post #{self.pk} by {self.author.username}: {self.content[:30]}..."

    @property
    def resolved_media_url(self):
        if self.media_url:
            return self.media_url
        if self.media_file:
            try:
                return self.media_file.url
            except Exception:
                return None
        return None

    @property
    def resolved_video_url(self):
        if self.video_url:
            return self.video_url
        if self.video_file:
            try:
                return self.video_file.url
            except Exception:
                return None
        return None

    @property
    def likes_count(self):
        return self.likes.count()

    @property
    def comments_count(self):
        return self.comments.count()


class Comment(models.Model):
    """
    Comments on social feed posts.
    """
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name='comments')
    author = models.ForeignKey(User, on_delete=models.CASCADE, related_name='comments')
    content = models.TextField(_('Comment Text'))
    is_flagged = models.BooleanField(_('Is Flagged for Moderation'), default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['created_at']
        verbose_name = _('Comment')
        verbose_name_plural = _('Comments')
        indexes = [
            models.Index(fields=['post', 'created_at']),
        ]

    def __str__(self):
        return f"Comment by {self.author.username} on Post #{self.post_id}"


class Like(models.Model):
    """
    Unique Likes on Posts. Ensures a user can only like a post once.
    """
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name='likes')
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='likes')
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        unique_together = ('post', 'user')  # Enforce single like per user
        ordering = ['-created_at']
        verbose_name = _('Like')
        verbose_name_plural = _('Likes')
        indexes = [
            models.Index(fields=['post', 'user']),
        ]

    def __str__(self):
        return f"{self.user.username} liked Post #{self.post_id}"


class Event(models.Model):
    """
    Community workshops, masterclasses, and SETA learnership summits.
    """
    title = models.CharField(_('Event Title'), max_length=255)
    description = models.TextField(_('Event Description'))
    date = models.DateTimeField(_('Event Date & Time'), db_index=True)
    date_badge = models.CharField(_('Date Badge (e.g. Aug 25)'), max_length=50, blank=True)
    location = models.CharField(_('Location / Venue'), max_length=255, db_index=True)
    organizer = models.ForeignKey(User, on_delete=models.CASCADE, related_name='organized_events')
    image_url = models.URLField(_('Cover Image URL'), blank=True, null=True)
    category = models.CharField(_('Category'), max_length=80, default='Workshop', db_index=True)
    attendees = models.ManyToManyField(User, related_name='attending_events', blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['date']
        verbose_name = _('Event')
        verbose_name_plural = _('Events')
        indexes = [
            models.Index(fields=['date']),
            models.Index(fields=['location', 'date']),
        ]

    def __str__(self):
        return f"{self.title} ({self.date_badge or self.date.strftime('%Y-%m-%d')})"

    @property
    def attendees_count(self):
        return self.attendees.count()


class Service(models.Model):
    """
    Youth freelance and artisan service listings in the marketplace.
    """
    PRICE_UNIT_CHOICES = [
        ('project', 'Per Project'),
        ('hour', 'Per Hour'),
        ('day', 'Per Day'),
    ]

    title = models.CharField(_('Service Title'), max_length=255)
    description = models.TextField(_('Service Description'))
    provider = models.ForeignKey(User, on_delete=models.CASCADE, related_name='services')
    price = models.DecimalField(_('Price (ZAR)'), max_digits=10, decimal_places=2, db_index=True)
    price_unit = models.CharField(_('Price Unit'), max_length=15, choices=PRICE_UNIT_CHOICES, default='project')
    category = models.CharField(_('Category'), max_length=50, choices=SERVICE_CATEGORY_CHOICES, default='web_dev', db_index=True)
    image_url = models.URLField(_('Portfolio Image URL'), blank=True, null=True)
    phone = models.CharField(_('Contact Phone / WhatsApp'), max_length=30, blank=True)
    deliverables = models.JSONField(_('Key Deliverables'), default=list, blank=True)
    verified_youth = models.BooleanField(_('Verified Youth Artisan'), default=True)
    location_name = models.CharField(_('Service / Workshop Area'), max_length=150, blank=True, default='', db_index=True)
    latitude = models.DecimalField(_('Service Latitude'), max_digits=9, decimal_places=6, null=True, blank=True, db_index=True)
    longitude = models.DecimalField(_('Service Longitude'), max_digits=9, decimal_places=6, null=True, blank=True, db_index=True)
    if gis_models is not None:
        location_point = gis_models.PointField(_('Service Spatial Point'), srid=4326, geography=True, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = _('Service Listing')
        verbose_name_plural = _('Service Listings')
        indexes = [
            models.Index(fields=['category', '-created_at']),
            models.Index(fields=['price']),
            models.Index(fields=['latitude', 'longitude']),
        ]

    def save(self, *args, **kwargs):
        if gis_models is not None and Point is not None and hasattr(self, 'location_point'):
            if self.latitude is not None and self.longitude is not None:
                self.location_point = Point(float(self.longitude), float(self.latitude), srid=4326)
            else:
                self.location_point = None
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.title} by {self.provider.username} (R{self.price} / {self.price_unit})"


REEL_CATEGORY_CHOICES = [
    ('web_dev', 'Web & Mobile Development'),
    ('design', 'UI/UX & Graphic Design'),
    ('trades', 'Trades & Technical Craft'),
    ('tutoring', 'Tutoring & Mentorship'),
    ('trending', 'Trending Showcases'),
]


class Reel(models.Model):
    """
    Short video portfolio & skills showcase feed for discovering and hiring creators globally.
    """
    author = models.ForeignKey(User, on_delete=models.CASCADE, related_name='reels')
    video_url = models.FileField(_('Reel Video File'), upload_to='reels/videos/', blank=True, null=True)
    stream_url = models.URLField(_('Reel Cloud Video URL'), max_length=1000, blank=True, default='')
    caption = models.TextField(_('Reel Caption'), blank=True)
    audio_track = models.CharField(_('Audio Track'), max_length=150, default='Original Audio - SkillHub Global')
    tags = models.JSONField(_('Tags'), default=list, blank=True)
    category = models.CharField(_('Category'), max_length=50, choices=REEL_CATEGORY_CHOICES, default='web_dev', db_index=True)
    skills = models.JSONField(_('Skills Showcased'), default=list, blank=True)
    is_portfolio_piece = models.BooleanField(_('Is Portfolio Piece'), default=True, db_index=True)
    views_count = models.PositiveIntegerField(_('Views Count'), default=0, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at', '-id']
        verbose_name = _('Reel')
        verbose_name_plural = _('Reels')
        indexes = [
            models.Index(fields=['category', '-created_at']),
            models.Index(fields=['-created_at', '-id']),
        ]

    def __str__(self):
        return f"Reel #{self.pk} by {self.author.username} [{self.category}]: {self.caption[:30]}..."


class ChatRoom(models.Model):
    """
    Real-time chat room / conversation between users for Django Channels.
    """
    name = models.CharField(_('Room Name / Subject'), max_length=200, blank=True)
    participants = models.ManyToManyField(User, related_name='chat_rooms')
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True, db_index=True)

    class Meta:
        ordering = ['-updated_at']
        verbose_name = _('Chat Room')
        verbose_name_plural = _('Chat Rooms')

    def __str__(self):
        names = ", ".join([u.username for u in self.participants.all()[:3]])
        return self.name or f"ChatRoom #{self.pk} ({names})"

    @property
    def last_message(self):
        return self.messages.order_by('-timestamp').first()


class Message(models.Model):
    """
    Real-time direct and room messages between SkillHub members, mentors, and employers.
    Supports text, custom marketplace offers, service shares, call scheduling, and attachments.
    """
    DELIVERY_STATUS_CHOICES = [
        ('sent', 'Sent'),
        ('delivered', 'Delivered'),
        ('read', 'Read'),
    ]

    MESSAGE_TYPE_CHOICES = [
        ('text', 'Text Message'),
        ('offer', 'Marketplace Custom Offer'),
        ('service_share', 'Service Showcase Share'),
        ('call_invite', 'Scheduled Call Invite'),
        ('file', 'File Attachment'),
    ]

    room = models.ForeignKey(ChatRoom, on_delete=models.CASCADE, related_name='messages', null=True, blank=True)
    sender = models.ForeignKey(User, on_delete=models.CASCADE, related_name='sent_messages')
    receiver = models.ForeignKey(User, on_delete=models.CASCADE, related_name='received_messages', null=True, blank=True)
    content = models.TextField(_('Message Content'), default='')
    text = models.TextField(_('Message Text (Legacy Alias)'), blank=True, default='')
    media_url = models.URLField(_('Media Attachment URL'), blank=True, null=True)
    message_type = models.CharField(_('Message Type'), max_length=30, choices=MESSAGE_TYPE_CHOICES, default='text')
    delivery_status = models.CharField(_('Delivery Status'), max_length=20, choices=DELIVERY_STATUS_CHOICES, default='sent')
    metadata = models.JSONField(_('Marketplace Metadata (Offers, Invites, Quotes)'), default=dict, blank=True)
    is_read = models.BooleanField(_('Is Read'), default=False, db_index=True)
    is_flagged = models.BooleanField(_('Is Flagged for Moderation'), default=False, db_index=True)
    timestamp = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['timestamp']
        verbose_name = _('Message')
        verbose_name_plural = _('Messages')
        indexes = [
            models.Index(fields=['room', 'timestamp']),
            models.Index(fields=['sender', 'receiver', 'timestamp']),
        ]

    def save(self, *args, **kwargs):
        if self.content and not self.text:
            self.text = self.content
        elif self.text and not self.content:
            self.content = self.text
        super().save(*args, **kwargs)
        if self.room_id:
            # Update room's updated_at timestamp
            ChatRoom.objects.filter(pk=self.room_id).update(updated_at=self.timestamp or self.save)

    def __str__(self):
        room_tag = f"Room {self.room_id}" if self.room_id else "Direct"
        return f"[{room_tag}] {self.sender.username}: {self.content[:30]}"


# ==============================================================================
# POPIA, SAFE HARBOR (ECTA), AND LEGAL COMPLIANCE MODELS
# ==============================================================================

class PolicyVersion(models.Model):
    """
    Version control for legal agreements under POPIA and ECTA.
    Tracks exact versions of Terms of Service, Privacy Policy, and Community Guidelines.
    """
    POLICY_TYPES = [
        ('terms', 'Terms of Service'),
        ('privacy', 'POPIA Privacy Policy'),
        ('community_guidelines', 'Community Guidelines'),
    ]

    policy_type = models.CharField(_('Policy Type'), max_length=30, choices=POLICY_TYPES)
    version = models.CharField(_('Version Number'), max_length=20, default='1.0')
    title = models.CharField(_('Title'), max_length=200)
    content = models.TextField(_('Legal Document Content (Markdown/HTML)'))
    effective_date = models.DateField(_('Effective Date'))
    is_active = models.BooleanField(_('Is Current Active Version'), default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-effective_date', '-created_at']
        unique_together = ('policy_type', 'version')
        verbose_name = _('Policy Version')
        verbose_name_plural = _('Policy Versions')

    def __str__(self):
        return f"{self.get_policy_type_display()} v{self.version} ({'Active' if self.is_active else 'Archived'})"


class DataBreach(models.Model):
    """
    POPIA Section 22 Data Breach Notification Log.
    Mandatory record of any security compromises for Information Regulator reporting.
    """
    incident_date = models.DateTimeField(_('Incident Date & Time'))
    description = models.TextField(_('Description of Security Compromise'))
    affected_users_count = models.IntegerField(_('Estimated Affected Users Count'), default=0)
    affected_users = models.ManyToManyField(User, related_name='data_breaches', blank=True)
    remediation_steps = models.TextField(_('Remediation & Mitigation Steps Taken'))
    regulator_notified = models.BooleanField(_('Information Regulator Notified'), default=False)
    regulator_notified_at = models.DateTimeField(_('Regulator Notification Timestamp'), null=True, blank=True)
    reported_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-reported_at']
        verbose_name = _('Data Breach Record')
        verbose_name_plural = _('Data Breach Records')

    def __str__(self):
        return f"Breach Log #{self.pk} - {self.incident_date.strftime('%Y-%m-%d')} ({self.affected_users_count} affected)"


class Report(models.Model):
    """
    User Content Moderation & Reporting System under ECTA Chapter XI Safe Harbor.
    """
    CONTENT_TYPES = [
        ('post', 'Post'),
        ('comment', 'Comment'),
        ('message', 'Message'),
        ('user', 'User Profile'),
    ]

    REASON_CHOICES = [
        ('hate_speech', 'Hate Speech & Discrimination'),
        ('harassment', 'Harassment or Bullying'),
        ('spam', 'Spam, Fraud or Scam'),
        ('misinformation', 'Misinformation & Harmful Lies'),
        ('copyright', 'Copyright Infringement'),
        ('other', 'Other Policy Violation'),
    ]

    STATUS_CHOICES = [
        ('pending', 'Pending Review'),
        ('reviewed', 'Reviewed'),
        ('action_taken', 'Content Removed / Action Taken'),
        ('dismissed', 'Dismissed / No Violation'),
    ]

    reporter = models.ForeignKey(User, on_delete=models.CASCADE, related_name='submitted_reports')
    content_type = models.CharField(_('Content Type'), max_length=20, choices=CONTENT_TYPES)
    content_id = models.CharField(_('Reported Content ID'), max_length=100)
    reason = models.CharField(_('Reason for Report'), max_length=30, choices=REASON_CHOICES)
    comment = models.TextField(_('Additional Context / Reporter Notes'), blank=True, default='')
    status = models.CharField(_('Moderation Status'), max_length=20, choices=STATUS_CHOICES, default='pending', db_index=True)
    admin_notes = models.TextField(_('Internal Moderator Notes'), blank=True, default='')
    action_taken_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='actioned_reports')
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = _('Content Report')
        verbose_name_plural = _('Content Reports')

    def __str__(self):
        return f"Report #{self.pk} on {self.content_type} #{self.content_id} ({self.get_reason_display()})"


class DMCARequest(models.Model):
    """
    ECTA / DMCA Safe Harbor Notice and Takedown Request.
    """
    STATUS_CHOICES = [
        ('received', 'Notice Received'),
        ('action_taken', 'Content Removed / Access Disabled'),
        ('rejected', 'Notice Rejected / Insufficient Proof'),
    ]

    complainant_name = models.CharField(_('Full Legal Name of Copyright Owner or Agent'), max_length=200)
    complainant_email = models.EmailField(_('Complainant Contact Email'))
    copyrighted_work = models.TextField(_('Identification of Copyrighted Work Claimed to be Infringed'))
    infringing_url = models.URLField(_('URL or Specific Location of Infringing Material'))
    good_faith_statement = models.BooleanField(_('Good Faith Belief Statement'), default=True)
    accuracy_statement = models.BooleanField(_('Penalty of Perjury / Truthfulness Statement'), default=True)
    electronic_signature = models.CharField(_('Electronic Signature'), max_length=150)
    status = models.CharField(_('Takedown Status'), max_length=20, choices=STATUS_CHOICES, default='received')
    admin_notes = models.TextField(_('Moderator Actions & Notes'), blank=True, default='')
    received_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-received_at']
        verbose_name = _('DMCA / ECTA Takedown Request')
        verbose_name_plural = _('DMCA / ECTA Takedown Requests')

    def __str__(self):
        return f"DMCA Notice #{self.pk} from {self.complainant_name} ({self.status})"


class ExternalCourse(models.Model):
    """
    Global Course Discovery directory model.
    Curated and community-submitted external courses, bootcamps, and certifications.
    Direct enrollment is fulfilled by external providers (Coursera, edX, Udemy, SETA, etc.).
    """
    COURSE_TYPES = [
        ('course', 'Course'),
        ('bootcamp', 'Bootcamp'),
        ('certification', 'Certification'),
        ('workshop', 'Workshop'),
    ]
    PRICE_TYPES = [
        ('free', 'Free'),
        ('paid', 'Paid'),
    ]
    LEVELS = [
        ('beginner', 'Beginner'),
        ('intermediate', 'Intermediate'),
        ('advanced', 'Advanced'),
    ]
    
    title = models.CharField(_('Course Title'), max_length=300)
    provider_name = models.CharField(_('Provider Name'), max_length=200)  # e.g., "Coursera", "edX", "MICT SETA"
    provider_logo_url = models.URLField(_('Provider Logo URL'), blank=True, null=True)
    external_url = models.URLField(_('Enrollment Destination URL'), max_length=500)  # Where users go to enroll
    description = models.TextField(_('Course Description'))
    category = models.CharField(_('Category'), max_length=100)
    skill_tags = models.JSONField(_('Skill Tags'), default=list, blank=True)
    course_type = models.CharField(_('Program Type'), max_length=20, choices=COURSE_TYPES, default='course')
    price_type = models.CharField(_('Pricing Model'), max_length=10, choices=PRICE_TYPES, default='free')
    price_amount = models.DecimalField(_('Price Amount (USD)'), max_digits=10, decimal_places=2, null=True, blank=True)
    duration = models.CharField(_('Duration'), max_length=100, blank=True)  # e.g., "3 months"
    level = models.CharField(_('Difficulty Level'), max_length=20, choices=LEVELS, default='beginner')
    language = models.CharField(_('Instruction Language'), max_length=50, default='English')
    region = models.CharField(_('Geographic Focus / Region'), max_length=100, default='Global')
    rating = models.DecimalField(_('User Rating'), max_digits=3, decimal_places=2, default=0.00)
    reviews_count = models.IntegerField(_('Reviews Count'), default=0)
    enrolled_count = models.IntegerField(_('Enrolled Students Count'), default=0)
    banner_image_url = models.URLField(_('Banner Image URL'), blank=True, null=True)
    
    # Submission & Moderation
    submitted_by = models.ForeignKey(
        'User', 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True, 
        related_name='submitted_courses',
        verbose_name=_('Submitted By User')
    )
    is_approved = models.BooleanField(_('Moderator Approved'), default=False, db_index=True)  # Admin approves before publishing
    is_flagged = models.BooleanField(_('Flagged / Broken Link'), default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = _('External Course')
        verbose_name_plural = _('External Courses')
        indexes = [
            models.Index(fields=['is_approved', 'category']),
            models.Index(fields=['provider_name']),
            models.Index(fields=['course_type']),
            models.Index(fields=['price_type']),
            models.Index(fields=['-enrolled_count']),
            models.Index(fields=['-created_at']),
        ]

    def __str__(self):
        return f"{self.title} ({self.provider_name})"


class SavedCourse(models.Model):
    """
    User bookmark wishlist for discovery courses.
    """
    user = models.ForeignKey('User', on_delete=models.CASCADE, related_name='saved_courses')
    course = models.ForeignKey(ExternalCourse, on_delete=models.CASCADE, related_name='saved_by')
    saved_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'course')
        ordering = ['-saved_at']
        verbose_name = _('Saved Course Wishlist')
        verbose_name_plural = _('Saved Course Wishlists')

    def __str__(self):
        return f"{self.user.username} saved {self.course.title}"


class Job(models.Model):
    """
    Escrow / freelance job engagement between a client and a freelancer.
    Used to dynamically compute completed job statistics on user profiles.
    """
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('in_progress', 'In Progress'),
        ('completed', 'Completed'),
        ('cancelled', 'Cancelled'),
    ]

    client = models.ForeignKey(User, on_delete=models.CASCADE, related_name='client_jobs')
    freelancer = models.ForeignKey(User, on_delete=models.CASCADE, related_name='jobs', null=True, blank=True)
    title = models.CharField(_('Job Title'), max_length=255)
    description = models.TextField(_('Job Scope'), blank=True, default='')
    category = models.CharField(_('Category'), max_length=60, blank=True, default='General Tech & Trades', db_index=True)
    location = models.CharField(_('Location / Remote'), max_length=150, blank=True, default='Remote / South Africa')
    deadline = models.CharField(_('Target Deadline'), max_length=80, blank=True, default='Flexible')
    skills_required = models.JSONField(_('Required Skills'), default=list, blank=True)
    verified_pros_only = models.BooleanField(_('Verified Pros Only'), default=True, db_index=True)
    amount = models.DecimalField(_('Agreed Amount'), max_digits=10, decimal_places=2, default=0.00)
    status = models.CharField(_('Job Status'), max_length=20, choices=STATUS_CHOICES, default='pending', db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = _('Job')
        verbose_name_plural = _('Jobs')
        indexes = [
            models.Index(fields=['freelancer', 'status']),
            models.Index(fields=['client', '-created_at']),
        ]

    def __str__(self):
        freelancer_name = self.freelancer.username if self.freelancer else 'unassigned'
        return f"{self.title} ({freelancer_name} - {self.status})"


class JobApplication(models.Model):
    """
    Proposal / application submitted by a candidate for a Job or SETA Learnership opportunity.
    Triggers a real-time notification for the employer or confirmation for external learnerships.
    """
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('shortlisted', 'Shortlisted'),
        ('accepted', 'Accepted'),
        ('rejected', 'Rejected'),
    ]

    job = models.ForeignKey(Job, on_delete=models.CASCADE, related_name='applications', null=True, blank=True)
    opportunity_id = models.CharField(_('External Opportunity / Learnership ID'), max_length=100, blank=True, default='', db_index=True)
    opportunity_title = models.CharField(_('Opportunity Title'), max_length=255, blank=True, default='')
    employer = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='received_job_applications',
        null=True,
        blank=True,
    )
    applicant = models.ForeignKey(User, on_delete=models.CASCADE, related_name='job_applications')
    cover_note = models.TextField(_('Cover Note / Motivation'), blank=True, default='')
    proposed_rate = models.DecimalField(_('Proposed Rate'), max_digits=10, decimal_places=2, null=True, blank=True)
    delivery_timeline = models.CharField(_('Delivery Timeline'), max_length=80, blank=True, default='7 Days')
    status = models.CharField(_('Application Status'), max_length=20, choices=STATUS_CHOICES, default='pending', db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = _('Job Application')
        verbose_name_plural = _('Job Applications')
        indexes = [
            models.Index(fields=['employer', '-created_at']),
            models.Index(fields=['applicant', '-created_at']),
        ]

    def save(self, *args, **kwargs):
        if self.job_id and not self.employer_id:
            self.employer_id = self.job.client_id
        if self.job_id and not self.opportunity_title:
            self.opportunity_title = self.job.title
        super().save(*args, **kwargs)

    def __str__(self):
        target = self.opportunity_title or (self.job.title if self.job_id else self.opportunity_id or 'Opportunity')
        return f"Application by {self.applicant.username} for {target} ({self.status})"


class Notification(models.Model):
    """
    Persistent user notification pushed in real time via Django Channels WebSockets.
    """
    NOTIFICATION_TYPES = [
        ('message', 'Message Inquiry'),
        ('job_application', 'Job Application'),
        ('job_completed', 'Job Completed'),
        ('learnership', 'SETA Learnership'),
        ('course', 'Course Update'),
        ('service_booking', 'Service Booking'),
        ('mentor', 'Mentor Session'),
        ('review', 'New Review'),
        ('system', 'System Alert'),
    ]

    recipient = models.ForeignKey(User, on_delete=models.CASCADE, related_name='notifications', db_index=True)
    actor = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='triggered_notifications',
    )
    notification_type = models.CharField(
        _('Notification Type'),
        max_length=30,
        choices=NOTIFICATION_TYPES,
        default='system',
        db_index=True,
    )
    title = models.CharField(_('Title'), max_length=200)
    message = models.TextField(_('Message'))
    action_url = models.CharField(_('Target View / Action URL'), max_length=200, blank=True, default='')
    metadata = models.JSONField(_('Metadata'), default=dict, blank=True)
    is_read = models.BooleanField(_('Is Read'), default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at', '-id']
        verbose_name = _('Notification')
        verbose_name_plural = _('Notifications')
        indexes = [
            models.Index(fields=['recipient', '-created_at']),
            models.Index(fields=['recipient', 'is_read', '-created_at']),
        ]

    def __str__(self):
        return f"[{self.notification_type}] -> {self.recipient.username}: {self.title}"


class Review(models.Model):
    """
    Client review and star rating for a completed engagement.
    Used to dynamically compute reviews_count and average rating on user profiles.
    """
    reviewer = models.ForeignKey(User, on_delete=models.CASCADE, related_name='reviews_given')
    reviewee = models.ForeignKey(User, on_delete=models.CASCADE, related_name='reviews_received')
    job = models.ForeignKey(Job, on_delete=models.SET_NULL, null=True, blank=True, related_name='reviews')
    rating = models.PositiveSmallIntegerField(_('Star Rating (1-5)'), default=5)
    project_title = models.CharField(_('Project Title'), max_length=255, blank=True, default='')
    comment = models.TextField(_('Review Comment'))
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = _('Review')
        verbose_name_plural = _('Reviews')
        indexes = [
            models.Index(fields=['reviewee', '-created_at']),
        ]

    def __str__(self):
        return f"Review ({self.rating}/5) for {self.reviewee.username} by {self.reviewer.username}"


class LiveSession(models.Model):
    """
    Live Audio/Video Spaces & Masterclasses backed by LiveKit SFU or WebRTC mesh signaling.
    """
    STATUS_CHOICES = [
        ('live', 'Live Now'),
        ('upcoming', 'Upcoming'),
        ('replay', 'Recorded Replay'),
    ]
    MEDIA_MODE_CHOICES = [
        ('audio', 'Audio Stage'),
        ('video', 'Video & Screen Masterclass'),
    ]
    CATEGORY_CHOICES = [
        ('Tech', 'Tech'),
        ('Design', 'Design'),
        ('Trades', 'Trades'),
        ('Business', 'Business'),
        ('Career', 'Career'),
    ]

    title = models.CharField(_('Session Title'), max_length=255)
    subtitle = models.CharField(_('Subtitle'), max_length=300, blank=True, default='')
    description = models.TextField(_('Description'), blank=True, default='')
    category = models.CharField(_('Category'), max_length=40, choices=CATEGORY_CHOICES, default='Tech', db_index=True)
    media_mode = models.CharField(_('Media Mode'), max_length=16, choices=MEDIA_MODE_CHOICES, default='video')
    agenda = models.JSONField(_('Agenda Takeaways'), default=list, blank=True)
    host = models.ForeignKey(User, on_delete=models.CASCADE, related_name='hosted_live_sessions')
    host_role = models.CharField(_('Host Role'), max_length=160, blank=True, default='')
    status = models.CharField(_('Session Status'), max_length=20, choices=STATUS_CHOICES, default='live', db_index=True)
    duration = models.CharField(_('Expected Duration'), max_length=50, default='60 mins')
    scheduled_for = models.DateTimeField(_('Scheduled Start Time'), null=True, blank=True, db_index=True)
    scheduled_date_formatted = models.CharField(_('Formatted Schedule Label'), max_length=120, blank=True, default='')
    is_paid = models.BooleanField(_('Paid Masterclass'), default=False, db_index=True)
    price_amount = models.DecimalField(_('Ticket Price'), max_digits=10, decimal_places=2, default=0.00)
    price_currency = models.CharField(_('Currency Symbol'), max_length=10, default='$')
    livekit_room_name = models.CharField(_('LiveKit Room Name'), max_length=160, unique=True, db_index=True)
    recording_url = models.URLField(_('Replay Recording URL'), max_length=1000, blank=True, default='')
    replay_views_count = models.PositiveIntegerField(_('Replay Views'), default=0)
    linked_service = models.ForeignKey(Service, on_delete=models.SET_NULL, null=True, blank=True, related_name='live_sessions')
    notified_users = models.ManyToManyField(User, related_name='notified_live_sessions', blank=True)
    ticket_holders = models.ManyToManyField(User, related_name='purchased_live_sessions', blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    ended_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = _('Live Session')
        verbose_name_plural = _('Live Sessions')
        indexes = [
            models.Index(fields=['status', '-created_at']),
            models.Index(fields=['category', 'status']),
        ]

    def __str__(self):
        return f"{self.title} ({self.status})"


class LiveSessionParticipant(models.Model):
    """
    Authoritative participant roster and WebRTC stage permissions for a LiveSession.
    """
    ROLE_CHOICES = [
        ('host', 'Host'),
        ('speaker', 'Speaker'),
        ('listener', 'Listener'),
    ]

    session = models.ForeignKey(LiveSession, on_delete=models.CASCADE, related_name='participants')
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='live_session_memberships')
    role = models.CharField(_('Stage Role'), max_length=20, choices=ROLE_CHOICES, default='listener', db_index=True)
    hand_raised = models.BooleanField(_('Hand Raised'), default=False)
    is_muted = models.BooleanField(_('Is Muted'), default=True)
    is_camera_on = models.BooleanField(_('Camera On'), default=False)
    is_screen_sharing = models.BooleanField(_('Screen Sharing'), default=False)
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('session', 'user')
        ordering = ['joined_at']

    def __str__(self):
        return f"{self.user.username} in {self.session_id} ({self.role})"


class LiveSessionMessage(models.Model):
    """
    Persistent live stage chat & Q&A messages inside a LiveSession room.
    """
    session = models.ForeignKey(LiveSession, on_delete=models.CASCADE, related_name='messages')
    sender = models.ForeignKey(User, on_delete=models.CASCADE, related_name='live_session_messages')
    content = models.TextField(_('Message Content'))
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['created_at']
        indexes = [
            models.Index(fields=['session', 'created_at']),
        ]

    def __str__(self):
        return f"[{self.session_id}] {self.sender.username}: {self.content[:30]}"


class CareerCoachTask(models.Model):
    """
    Asynchronous Celery + Gemini AI Career Coach task tracking personalized career advice,
    tailored cover letters, and SETA career roadmaps generated from a member's profile and skills.
    """
    MODE_CHOICES = [
        ('career_advice', 'Personalized Career Advice'),
        ('cover_letter', 'Tailored Cover Letter & CV'),
        ('career_roadmap', 'SA Career & SETA Roadmap'),
    ]
    STATUS_CHOICES = [
        ('queued', 'Queued'),
        ('processing', 'Processing'),
        ('completed', 'Completed'),
        ('failed', 'Failed'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='career_coach_tasks')
    mode = models.CharField(_('Coach Mode'), max_length=30, choices=MODE_CHOICES, default='career_advice', db_index=True)
    target_role = models.CharField(_('Target Role / Learnership'), max_length=200, blank=True, default='')
    target_company = models.CharField(_('Target Employer / SETA'), max_length=200, blank=True, default='')
    job_description = models.TextField(_('Job Description / Context'), blank=True, default='')
    custom_prompt = models.TextField(_('User Question / Career Goal'), blank=True, default='')
    profile_snapshot = models.JSONField(_('Profile & Skills Snapshot'), default=dict, blank=True)
    celery_task_id = models.CharField(_('Celery Task ID'), max_length=120, blank=True, default='')
    status = models.CharField(_('Task Status'), max_length=20, choices=STATUS_CHOICES, default='queued', db_index=True)
    result = models.JSONField(_('AI Generated Result'), null=True, blank=True)
    error_message = models.TextField(_('Error Message'), blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = _('AI Career Coach Task')
        verbose_name_plural = _('AI Career Coach Tasks')
        indexes = [
            models.Index(fields=['user', '-created_at']),
            models.Index(fields=['status', '-created_at']),
        ]

    def __str__(self):
        return f"CareerCoachTask({self.pk}) [{self.mode}] -> {self.user.username} ({self.status})"

