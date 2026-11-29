import logging
from django.apps import AppConfig

logger = logging.getLogger('skillhub.startup')


class CoreConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'core'
    verbose_name = 'SkillHub ZA Core Platform'

    def ready(self):
        import core.signals  # noqa
        try:
            from django.conf import settings
            channel_backend = settings.CHANNEL_LAYERS.get('default', {}).get('BACKEND', 'unset')
            redis_configured = bool(getattr(settings, 'REDIS_URL', ''))
            cors_origins = getattr(settings, 'CORS_ALLOWED_ORIGINS', [])
            logger.info(
                'startup_config debug=%s channel_layer=%s redis_url_configured=%s cors_allowed_origins_count=%s cors_origins=%s',
                settings.DEBUG,
                channel_backend,
                redis_configured,
                len(cors_origins),
                cors_origins,
            )
            if not settings.DEBUG and 'InMemoryChannelLayer' in channel_backend:
                logger.error('startup_config_error InMemoryChannelLayer is active with DEBUG=False')
        except Exception as exc:
            logger.warning('startup_config_check_skipped error=%s', exc)
