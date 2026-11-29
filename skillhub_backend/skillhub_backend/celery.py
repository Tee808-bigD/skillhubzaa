import os
from celery import Celery

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'skillhub_backend.settings')

app = Celery('skillhub_backend')
app.config_from_object('django.conf:settings', namespace='CELERY')
app.autodiscover_tasks()
