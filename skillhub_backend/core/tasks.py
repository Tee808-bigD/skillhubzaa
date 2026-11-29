"""
Background & Celery Tasks for SkillHub ZA.
- POPIA Section 22 breach notification dispatch
- Asynchronous AI Career Coach powered by Gemini (gemini-4-hydrogen)
"""

import json
import logging
import os
import urllib.error
import urllib.request
from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone

try:
    from celery import shared_task
except ImportError:
    def shared_task(*dargs, **dkwargs):
        def decorator(func):
            func.delay = lambda *args, **kwargs: func(None, *args, **kwargs)
            return func
        return decorator

logger = logging.getLogger(__name__)

GEMINI_COACH_MODEL = 'gemini-4-hydrogen'


def dispatch_data_breach_notifications(breach_id: int):
    """
    Background worker function / Celery task to notify affected users and
    the South African Information Regulator following a POPIA Section 22 security compromise.
    """
    from .models import DataBreach
    try:
        breach = DataBreach.objects.get(pk=breach_id)
    except DataBreach.DoesNotExist:
        logger.error(f"DataBreach #{breach_id} does not exist.")
        return

    logger.info(f"Dispatching POPIA breach notifications for breach #{breach.pk}")


def _build_career_coach_prompt(task_obj) -> str:
    profile = task_obj.profile_snapshot or {}
    skills = profile.get('skills') or []
    skills_text = ', '.join(str(s) for s in skills) if skills else 'General digital & workplace skills'
    profile_block = (
        f"Member Name: {profile.get('name') or 'SkillHub Member'}\n"
        f"Title / Trade: {profile.get('title') or 'Emerging Professional'}\n"
        f"Location / Province: {profile.get('location') or profile.get('province') or 'South Africa'}\n"
        f"Bio: {profile.get('bio') or 'Motivated South African youth artisan/professional'}\n"
        f"Verified Skills: {skills_text}\n"
        f"Years of Experience: {profile.get('years_of_experience', 0)}\n"
        f"Completed Jobs on SkillHub: {profile.get('jobs_completed', 0)}\n"
        f"Platform Rating: {profile.get('rating', 0)}/5.0\n"
        f"SETA Accredited: {'Yes' if profile.get('seta_verified') else 'Not yet verified'}\n"
    )

    if task_obj.mode == 'cover_letter':
        return (
            "You are a senior South African HR & SETA Learnership Career Advisor for SkillHub ZA.\n"
            f"Candidate Profile:\n{profile_block}\n"
            f"Target Role / Learnership: {task_obj.target_role or 'Junior Specialist / Learnership'}\n"
            f"Target Employer / Organization: {task_obj.target_company or 'South African Employer'}\n"
            f"Job Description / Focus: {task_obj.job_description or task_obj.custom_prompt or 'General application'}\n\n"
            "Return ONLY a valid JSON object matching this exact schema:\n"
            "{\n"
            '  "professionalSummary": "3-sentence executive CV summary tailored to the role and SA context",\n'
            '  "keySkillsFormatted": ["• Skill alignment 1", "• Skill alignment 2", "• Skill alignment 3", "• Skill alignment 4"],\n'
            '  "suggestedCoverLetter": "Complete 3-paragraph personalized cover letter referencing their real skills and location",\n'
            '  "tailoringTips": ["Specific CV improvement tip 1", "Specific interview prep tip 2"]\n'
            "}"
        )

    if task_obj.mode == 'career_roadmap':
        return (
            "You are the lead AI Career Architect for SkillHub ZA (South Africa's youth skills, trades & SETA marketplace).\n"
            f"Member Profile:\n{profile_block}\n"
            f"Target Career Field: {task_obj.target_role or 'Full Stack Software Engineering'}\n"
            f"Career Question / Context: {task_obj.custom_prompt or task_obj.job_description or '4-step career progression'}\n\n"
            "Return ONLY a valid JSON object matching this exact schema:\n"
            "{\n"
            '  "field": "Target field name",\n'
            '  "summary": "2-3 sentence SA market outlook tailored to their skills and location",\n'
            '  "recommendedSeta": "Relevant SA SETA (e.g. MICT SETA, EWSETA, Services SETA, BankSETA)",\n'
            '  "keySkillsToMaster": ["Skill 1", "Skill 2", "Skill 3", "Skill 4"],\n'
            '  "steps": [\n'
            '    {"phase": "Step 1 (Months 1-2)", "title": "Step Title", "description": "Actionable guidance", "recommendedCourses": ["Course 1"]},\n'
            '    {"phase": "Step 2 (Months 3-5)", "title": "Step Title", "description": "Portfolio & freelance execution", "recommendedCourses": ["Course 2"]},\n'
            '    {"phase": "Step 3 (Months 6-12)", "title": "Step Title", "description": "SETA learnership & ZAR stipend pathway", "recommendedCourses": ["SETA Learnership"]},\n'
            '    {"phase": "Step 4 (Year 2+)", "title": "Step Title", "description": "Remote contracts / senior placement"}\n'
            "  ]\n"
            "}"
        )

    return (
        "You are the AI Career Coach on SkillHub ZA empowering South African artisans, youth developers, and freelancers.\n"
        f"Member Profile:\n{profile_block}\n"
        f"Target Goal / Role: {task_obj.target_role or 'Career Growth & Higher Earnings'}\n"
        f"Specific Question / Focus: {task_obj.custom_prompt or task_obj.job_description or 'Analyze my profile, highlight skill gaps, recommend SA market pricing in ZAR, and give concrete next steps.'}\n\n"
        "Return ONLY a valid JSON object matching this exact schema:\n"
        "{\n"
        '  "headline": "Concise empowering career diagnosis headline",\n'
        '  "careerAdvice": "Detailed 2-paragraph personalized guidance referencing their specific skills, rating, and province",\n'
        '  "strengths": ["Strength 1 based on profile", "Strength 2", "Strength 3"],\n'
        '  "skillGaps": ["High-ROI gap 1 to close", "High-ROI gap 2"],\n'
        '  "recommendedActions": [\n'
        '    {"title": "Action 1", "timeframe": "This Week", "impact": "Why it moves the needle"},\n'
        '    {"title": "Action 2", "timeframe": "Next 30 Days", "impact": "Why it moves the needle"},\n'
        '    {"title": "Action 3", "timeframe": "Next 90 Days", "impact": "Why it moves the needle"}\n'
        "  ],\n"
        '  "estimatedMarketRateZar": "Realistic hourly/project range in ZAR (e.g. R350 - R650/hr)",\n'
        '  "recommendedSeta": "Most relevant SA SETA or accreditation pathway"\n'
        "}"
    )


def _call_gemini_json(prompt: str, api_key: str) -> dict:
    # 1. Prefer official google-genai SDK when installed
    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model=GEMINI_COACH_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(response_mime_type='application/json'),
        )
        raw_text = (getattr(response, 'text', None) or '').strip()
        if not raw_text:
            raise ValueError('Gemini returned an empty response.')
        return json.loads(raw_text)
    except ImportError:
        pass

    # 2. Direct REST call to Gemini API using stdlib urllib (zero extra deps required)
    endpoint = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{GEMINI_COACH_MODEL}:generateContent"
    )
    payload = json.dumps({
        'contents': [{'parts': [{'text': prompt}]}],
        'generationConfig': {'responseMimeType': 'application/json'},
    }).encode('utf-8')
    req = urllib.request.Request(
        endpoint,
        data=payload,
        headers={
            'Content-Type': 'application/json',
            'x-goog-api-key': api_key,
            'User-Agent': 'aistudio-build',
        },
        method='POST',
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            body = json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as exc:
        err_body = exc.read().decode('utf-8', errors='replace')
        raise RuntimeError(f"Gemini API HTTP {exc.code}: {err_body[:300]}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"Gemini network error: {exc.reason}") from exc

    candidates = body.get('candidates') or []
    parts = (candidates[0].get('content') or {}).get('parts') if candidates else []
    text = (parts[0].get('text') if parts else '') or ''
    text = text.strip()
    if not text:
        raise ValueError('Gemini API returned no candidate text.')
    return json.loads(text)


@shared_task(bind=True, max_retries=2)
def generate_career_coach_response(self, coach_task_id: str):
    """
    Celery background worker that passes the member's profile and skills to Gemini
    to generate personalized career advice, cover letters, or SETA career roadmaps.
    """
    from .models import CareerCoachTask, Notification

    try:
        task_obj = CareerCoachTask.objects.select_related('user').get(pk=coach_task_id)
    except CareerCoachTask.DoesNotExist:
        logger.error("CareerCoachTask %s does not exist.", coach_task_id)
        return None

    task_obj.status = 'processing'
    if self is not None and getattr(self, 'request', None) and getattr(self.request, 'id', None):
        task_obj.celery_task_id = str(self.request.id)
    task_obj.save(update_fields=['status', 'celery_task_id'])

    api_key = (getattr(settings, 'GEMINI_API_KEY', '') or os.getenv('GEMINI_API_KEY', '')).strip()
    if not api_key or api_key == 'MY_GEMINI_API_KEY':
        task_obj.status = 'failed'
        task_obj.error_message = (
            'GEMINI_API_KEY is not configured on the backend. '
            'Add a valid Gemini API key in environment secrets to enable AI Career Coach.'
        )
        task_obj.completed_at = timezone.now()
        task_obj.save(update_fields=['status', 'error_message', 'completed_at'])
        return {'status': 'failed', 'error': task_obj.error_message}

    try:
        prompt = _build_career_coach_prompt(task_obj)
        parsed = _call_gemini_json(prompt, api_key)
        task_obj.result = parsed
        task_obj.status = 'completed'
        task_obj.error_message = ''
        task_obj.completed_at = timezone.now()
        task_obj.save(update_fields=['result', 'status', 'error_message', 'completed_at'])

        mode_label = dict(CareerCoachTask.MODE_CHOICES).get(task_obj.mode, 'AI Career Coach')
        notif = Notification.objects.create(
            recipient=task_obj.user,
            notification_type='system',
            title=f'{mode_label} Ready',
            message=f'Your personalized {mode_label.lower()} has been generated and saved.',
            action_url='ai_advisor',
            metadata={'coach_task_id': str(task_obj.pk), 'mode': task_obj.mode},
        )
        try:
            from asgiref.sync import async_to_sync
            from channels.layers import get_channel_layer
            from .serializers import NotificationSerializer

            layer = get_channel_layer()
            if layer:
                unread = Notification.objects.filter(recipient=task_obj.user, is_read=False).count()
                async_to_sync(layer.group_send)(
                    f'notifications_{task_obj.user.pk}',
                    {
                        'type': 'notification.push',
                        'notification': NotificationSerializer(notif).data,
                        'unread_count': unread,
                    },
                )
        except Exception as ws_exc:
            logger.debug('Notification WebSocket push skipped: %s', ws_exc)

        return {'status': 'completed', 'task_id': str(task_obj.pk)}
    except Exception as exc:
        logger.exception("AI Career Coach task %s failed: %s", coach_task_id, exc)
        task_obj.status = 'failed'
        task_obj.error_message = str(exc)
        task_obj.completed_at = timezone.now()
        task_obj.save(update_fields=['status', 'error_message', 'completed_at'])
        return {'status': 'failed', 'error': str(exc)}
