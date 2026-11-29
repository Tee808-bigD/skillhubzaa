import { apiClient } from './client';
import {
  ApplyToJobPayload,
  CreateJobPayload,
  JobApiItem,
  JobApplicationApiItem,
  ReviewProposalAction,
} from './types';

export const fetchJobs = async (params?: {
  status?: string;
  category?: string;
  search?: string;
}): Promise<JobApiItem[]> => {
  const res = await apiClient.get<{ results?: JobApiItem[] } | JobApiItem[]>('jobs/', {
    params,
  });
  const data = res.data;
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.results) ? data.results : [];
};

export const createJob = async (payload: CreateJobPayload): Promise<JobApiItem> => {
  const res = await apiClient.post<JobApiItem>('jobs/', payload);
  return res.data;
};

export const applyToJob = async (
  jobId: string,
  payload: ApplyToJobPayload
): Promise<JobApplicationApiItem> => {
  const res = await apiClient.post<JobApplicationApiItem>(
    `jobs/${encodeURIComponent(jobId)}/apply/`,
    payload
  );
  return res.data;
};

export const fetchJobApplicationsForJob = async (
  jobId: string
): Promise<JobApplicationApiItem[]> => {
  const res = await apiClient.get<{ results?: JobApplicationApiItem[] } | JobApplicationApiItem[]>(
    `jobs/${encodeURIComponent(jobId)}/applications/`
  );
  const data = res.data;
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.results) ? data.results : [];
};

export const fetchMyJobApplications = async (): Promise<JobApplicationApiItem[]> => {
  const res = await apiClient.get<{ results?: JobApplicationApiItem[] } | JobApplicationApiItem[]>(
    'job-applications/'
  );
  const data = res.data;
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.results) ? data.results : [];
};

export const reviewJobProposal = async (
  applicationId: string,
  action: ReviewProposalAction
): Promise<{ status: string; application: JobApplicationApiItem; job: JobApiItem | null }> => {
  const res = await apiClient.post<{
    status: string;
    application: JobApplicationApiItem;
    job: JobApiItem | null;
  }>(`job-applications/${encodeURIComponent(applicationId)}/review/`, { action });
  return res.data;
};

export const completeJob = async (jobId: string): Promise<JobApiItem> => {
  const res = await apiClient.post<JobApiItem>(`jobs/${encodeURIComponent(jobId)}/complete/`);
  return res.data;
};
