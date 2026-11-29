import { apiClient, extractDjangoErrorMessage } from './client';

export type CareerCoachMode = 'career_advice' | 'cover_letter' | 'career_roadmap';
export type CareerCoachTaskStatus = 'queued' | 'processing' | 'completed' | 'failed';

export interface CareerCoachActionItem {
  title: string;
  timeframe: string;
  impact: string;
}

export interface CareerCoachAdviceResult {
  headline: string;
  careerAdvice: string;
  strengths: string[];
  skillGaps: string[];
  recommendedActions: CareerCoachActionItem[];
  estimatedMarketRateZar: string;
  recommendedSeta: string;
}

export interface CareerCoachCoverLetterResult {
  professionalSummary: string;
  keySkillsFormatted: string[];
  suggestedCoverLetter: string;
  tailoringTips?: string[];
}

export interface CareerCoachRoadmapStep {
  phase: string;
  title: string;
  description: string;
  recommendedCourses?: string[];
}

export interface CareerCoachRoadmapResult {
  field: string;
  summary: string;
  recommendedSeta: string;
  keySkillsToMaster: string[];
  steps: CareerCoachRoadmapStep[];
}

export interface CareerCoachTaskRecord<T = any> {
  id: string;
  mode: CareerCoachMode;
  target_role: string;
  target_company: string;
  job_description: string;
  custom_prompt: string;
  profile_snapshot: {
    id?: string;
    username?: string;
    name?: string;
    title?: string;
    location?: string;
    province?: string;
    skills?: string[];
    years_of_experience?: number;
    rating?: number;
    jobs_completed?: number;
    seta_verified?: boolean;
  };
  celery_task_id: string;
  status: CareerCoachTaskStatus;
  result: T | null;
  error_message: string;
  created_at: string;
  completed_at: string | null;
}

export interface SubmitCareerCoachPayload {
  mode: CareerCoachMode;
  target_role?: string;
  target_company?: string;
  job_description?: string;
  custom_prompt?: string;
}

export async function submitCareerCoachTask(payload: SubmitCareerCoachPayload): Promise<CareerCoachTaskRecord> {
  const { data } = await apiClient.post<CareerCoachTaskRecord>('ai/career-coach/', payload);
  return data;
}

export async function getCareerCoachTask(taskId: string): Promise<CareerCoachTaskRecord> {
  const { data } = await apiClient.get<CareerCoachTaskRecord>(`ai/career-coach/${taskId}/`);
  return data;
}

export async function fetchCareerCoachHistory(): Promise<CareerCoachTaskRecord[]> {
  const { data } = await apiClient.get<{ results: CareerCoachTaskRecord[] }>('ai/career-coach/');
  return Array.isArray(data?.results) ? data.results : [];
}

export async function pollCareerCoachTask(
  taskId: string,
  options?: {
    intervalMs?: number;
    maxAttempts?: number;
    onUpdate?: (task: CareerCoachTaskRecord) => void;
  }
): Promise<CareerCoachTaskRecord> {
  const intervalMs = options?.intervalMs ?? 900;
  const maxAttempts = options?.maxAttempts ?? 40;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const task = await getCareerCoachTask(taskId);
    options?.onUpdate?.(task);
    if (task.status === 'completed') {
      return task;
    }
    if (task.status === 'failed') {
      throw new Error(task.error_message || 'AI Career Coach task failed.');
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error('AI Career Coach is still processing in the background. Check your notifications or history shortly.');
}

export { extractDjangoErrorMessage };
