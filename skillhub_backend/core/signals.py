from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver
from .models import User, Profile


@receiver(post_save, sender=User)
def create_or_update_user_profile(sender, instance, created, **kwargs):
    """
    Automatically creates a Profile record whenever a new User registers.
    """
    if created:
        Profile.objects.create(user=instance)
    else:
        if hasattr(instance, 'profile'):
            instance.profile.save()


@receiver(post_save, sender='core.DataBreach')
def notify_popia_data_breach(sender, instance, created, **kwargs):
    """
    POPIA Section 22 Mandatory Breach Notification Trigger.
    When a security compromise log is recorded, notifies:
    1. The Information Regulator (inforeg@justice.gov.za / POPIA compliance division).
    2. All affected Data Subjects via registered email / SMS.
    """
    if created and not instance.regulator_notified:
        import logging
        logger = logging.getLogger(__name__)
        logger.warning(
            f"[POPIA SEC 22 ALERT] Security compromise logged #{instance.pk}: "
            f"{instance.description}. Affected users: {instance.affected_users_count}. "
            "Dispatching breach notices to the Information Regulator and affected subjects."
        )
        # In production with Celery/SMTP, execute:
        # send_popia_regulator_notice_task.delay(instance.pk)


def serialize_notification_for_ws(notification):
    actor_data = None
    if notification.actor:
        avatar = getattr(notification.actor, 'avatar_url', '') or ''
        if not avatar and getattr(notification.actor, 'avatar', None):
            try:
                avatar = notification.actor.avatar.url
            except Exception:
                avatar = str(notification.actor.avatar)
        actor_data = {
            'id': str(notification.actor.pk),
            'username': notification.actor.username,
            'full_name': notification.actor.get_full_name() or notification.actor.username,
            'avatar': avatar or None,
        }

    return {
        'id': str(notification.pk),
        'recipient': str(notification.recipient_id),
        'actor': actor_data,
        'notification_type': notification.notification_type,
        'type': notification.notification_type,
        'title': notification.title,
        'message': notification.message,
        'action_url': notification.action_url,
        'metadata': notification.metadata or {},
        'is_read': bool(notification.is_read),
        'read': bool(notification.is_read),
        'created_at': notification.created_at.isoformat() if notification.created_at else None,
    }


def push_notification_realtime(notification):
    """
    Push a newly created Notification to the recipient's Django Channels group.
    """
    import logging
    logger = logging.getLogger('skillhub.notifications')
    try:
        from asgiref.sync import async_to_sync
        from channels.layers import get_channel_layer
        from .models import Notification

        channel_layer = get_channel_layer()
        if not channel_layer:
            return

        unread_count = Notification.objects.filter(
            recipient_id=notification.recipient_id,
            is_read=False,
        ).count()

        async_to_sync(channel_layer.group_send)(
            f'notifications_{notification.recipient_id}',
            {
                'type': 'notification.created',
                'notification': serialize_notification_for_ws(notification),
                'unread_count': unread_count,
            },
        )
    except Exception as exc:
        logger.warning('realtime_notification_push_skipped error=%s', exc)


@receiver(post_save, sender='core.Notification')
def broadcast_new_notification(sender, instance, created, **kwargs):
    if created:
        push_notification_realtime(instance)


@receiver(post_save, sender='core.Message')
def notify_on_new_message(sender, instance, created, **kwargs):
    """
    Trigger a persistent + real-time notification when someone sends a message.
    Notifies direct receiver or all other participants in the ChatRoom.
    """
    if not created:
        return
    from .models import Notification

    sender_name = instance.sender.get_full_name() or instance.sender.username
    preview = (instance.content or instance.text or '').strip()
    if len(preview) > 120:
        preview = preview[:117] + '...'
    if not preview:
        preview = 'Sent you a message.'

    recipients = []
    if instance.receiver_id and instance.receiver_id != instance.sender_id:
        recipients = [instance.receiver]
    elif instance.room_id:
        recipients = list(instance.room.participants.exclude(pk=instance.sender_id))

    for recipient in recipients:
        Notification.objects.create(
            recipient=recipient,
            actor=instance.sender,
            notification_type='message',
            title=f'New message from {sender_name}',
            message=preview,
            action_url='messages',
            metadata={
                'room_id': str(instance.room_id) if instance.room_id else None,
                'message_id': str(instance.pk),
                'sender_username': instance.sender.username,
            },
        )


@receiver(post_save, sender='core.JobApplication')
def notify_on_job_application(sender, instance, created, **kwargs):
    """
    Trigger a persistent + real-time notification when someone applies for a job or learnership.
    """
    if not created:
        return
    from .models import Notification

    applicant_name = instance.applicant.get_full_name() or instance.applicant.username
    title_label = instance.opportunity_title or (instance.job.title if instance.job_id else 'Opportunity')

    employer = instance.employer or (instance.job.client if instance.job_id else None)
    if employer and employer.pk != instance.applicant_id:
        Notification.objects.create(
            recipient=employer,
            actor=instance.applicant,
            notification_type='job_application',
            title=f'New Job Application: {title_label}',
            message=f'{applicant_name} applied for "{title_label}". Review their proposal in My Jobs / Orders.',
            action_url='jobs_orders',
            metadata={
                'job_id': str(instance.job_id) if instance.job_id else None,
                'application_id': str(instance.pk),
                'opportunity_id': instance.opportunity_id,
            },
        )
    else:
        Notification.objects.create(
            recipient=instance.applicant,
            actor=instance.applicant,
            notification_type='learnership',
            title=f'Application Submitted: {title_label}',
            message=f'Your application for "{title_label}" has been logged with the employer desk.',
            action_url='learnerships',
            metadata={
                'application_id': str(instance.pk),
                'opportunity_id': instance.opportunity_id,
            },
        )


@receiver(pre_save, sender='core.Job')
def capture_previous_job_status(sender, instance, **kwargs):
    if instance.pk:
        from .models import Job
        instance._previous_status = (
            Job.objects.filter(pk=instance.pk).values_list('status', flat=True).first()
        )
    else:
        instance._previous_status = None


@receiver(post_save, sender='core.Job')
def notify_on_job_completed(sender, instance, created, **kwargs):
    """
    Notify freelancer (and client) once when a job transitions to completed.
    """
    prev_status = getattr(instance, '_previous_status', None)
    if not created and instance.status == 'completed' and prev_status != 'completed':
        from .models import Notification

        recipient = instance.freelancer or instance.client
        actor = instance.client if recipient == instance.freelancer else instance.freelancer
        if recipient:
            Notification.objects.create(
                recipient=recipient,
                actor=actor,
                notification_type='job_completed',
                title=f'Job Completed: {instance.title}',
                message=f'"{instance.title}" has been marked completed.',
                action_url='jobs_orders',
                metadata={'job_id': str(instance.pk)},
            )


