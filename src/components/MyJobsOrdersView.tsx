import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { User } from '../types';
import {
  Briefcase,
  Clock,
  CheckCircle2,
  ShieldCheck,
  MessageSquare,
  Search,
  Lock,
  Star,
  Award,
  Users,
  Send,
  X,
  Check,
  XCircle,
  BookmarkCheck,
  MapPin,
} from 'lucide-react';
import {
  fetchJobs,
  fetchMyJobApplications,
  fetchJobApplicationsForJob,
  applyToJob,
  reviewJobProposal,
  completeJob,
} from '../api/jobs';
import { JobApiItem, JobApplicationApiItem, ReviewProposalAction } from '../api/types';

interface MyJobsOrdersViewProps {
  currentUser: User;
  isAuthenticated?: boolean;
  refreshTrigger?: number;
  onOpenChat?: (name: string) => void;
  onNavigateView?: (view: any) => void;
  onPostJob?: () => void;
  onRequireLogin?: () => void;
}

type ActiveTab = 'browse' | 'posted' | 'contracts';

const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80';

export const MyJobsOrdersView: React.FC<MyJobsOrdersViewProps> = ({
  currentUser,
  isAuthenticated = false,
  refreshTrigger = 0,
  onOpenChat,
  onNavigateView,
  onPostJob,
  onRequireLogin,
}) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('browse');
  const [jobs, setJobs] = useState<JobApiItem[]>([]);
  const [myApplications, setMyApplications] = useState<JobApplicationApiItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Proposal submission modal state
  const [applyTargetJob, setApplyTargetJob] = useState<JobApiItem | null>(null);
  const [coverNote, setCoverNote] = useState<string>('');
  const [proposedRate, setProposedRate] = useState<string>('');
  const [deliveryTimeline, setDeliveryTimeline] = useState<string>('7 Days');
  const [submittingProposal, setSubmittingProposal] = useState<boolean>(false);
  const [proposalError, setProposalError] = useState<string | null>(null);

  // Client Proposal Review drawer/panel state
  const [selectedPostedJobId, setSelectedPostedJobId] = useState<string | null>(null);
  const [jobProposalsMap, setJobProposalsMap] = useState<Record<string, JobApplicationApiItem[]>>({});
  const [loadingProposalsFor, setLoadingProposalsFor] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [completingJobId, setCompletingJobId] = useState<string | null>(null);

  const isUserVerifiedPro = Boolean(currentUser.verified || currentUser.setaVerified);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [jobsList, appsList] = await Promise.all([
        fetchJobs(),
        isAuthenticated ? fetchMyJobApplications().catch(() => []) : Promise.resolve([]),
      ]);
      setJobs(jobsList);
      setMyApplications(appsList);
    } catch {
      setBanner({ type: 'error', text: 'Could not load jobs right now. Please try again.' });
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTrigger]);

  const loadProposalsForJob = useCallback(async (jobId: string) => {
    setLoadingProposalsFor(jobId);
    try {
      const list = await fetchJobApplicationsForJob(jobId);
      setJobProposalsMap((prev) => ({ ...prev, [jobId]: list }));
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.detail || 'Could not load proposals for this job.',
      });
    } finally {
      setLoadingProposalsFor(null);
    }
  }, []);

  const postedByMeJobs = useMemo(
    () => jobs.filter((j) => j.client?.id === currentUser.id),
    [jobs, currentUser.id]
  );

  // Auto-load proposals when switching to "posted" tab
  useEffect(() => {
    if (activeTab === 'posted' && isAuthenticated && postedByMeJobs.length > 0) {
      const targetId =
        selectedPostedJobId && postedByMeJobs.some((j) => j.id === selectedPostedJobId)
          ? selectedPostedJobId
          : postedByMeJobs[0].id;
      setSelectedPostedJobId(targetId);
      loadProposalsForJob(targetId);
    }
  }, [activeTab, isAuthenticated, postedByMeJobs, selectedPostedJobId, loadProposalsForJob]);

  const openJobs = useMemo(() => {
    return jobs.filter((j) => {
      if (j.status !== 'pending') return false;
      if (selectedCategory !== 'all' && (j.category || 'General Tech & Trades') !== selectedCategory) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${j.title} ${j.description} ${j.category || ''} ${j.location || ''} ${(
          j.skills_required || []
        ).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [jobs, selectedCategory, searchQuery]);

  const categories = useMemo(() => {
    const set = new Set<string>(['all']);
    jobs.forEach((j) => {
      if (j.category) set.add(j.category);
    });
    return Array.from(set);
  }, [jobs]);

  const myApplicationByJobId = useMemo(() => {
    const map = new Map<string, JobApplicationApiItem>();
    myApplications.forEach((app) => {
      if (app.job && app.applicant?.id === currentUser.id) {
        map.set(String(app.job), app);
      }
    });
    return map;
  }, [myApplications, currentUser.id]);

  const myContracts = useMemo(
    () =>
      jobs.filter(
        (j) =>
          (j.client?.id === currentUser.id || j.freelancer?.id === currentUser.id) &&
          (j.status === 'in_progress' || j.status === 'completed')
      ),
    [jobs, currentUser.id]
  );

  const submittedApplications = useMemo(
    () => myApplications.filter((a) => a.applicant?.id === currentUser.id),
    [myApplications, currentUser.id]
  );

  const openApplyModal = (job: JobApiItem) => {
    if (!isAuthenticated) {
      onRequireLogin?.();
      return;
    }
    setApplyTargetJob(job);
    setCoverNote('');
    setProposedRate(String(Number(job.amount) || ''));
    setDeliveryTimeline(job.deadline || '7 Days');
    setProposalError(null);
  };

  const handleSubmitProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyTargetJob) return;
    if (!coverNote.trim()) {
      setProposalError('Please include a brief proposal / cover note explaining your approach.');
      return;
    }

    setSubmittingProposal(true);
    setProposalError(null);

    try {
      const created = await applyToJob(applyTargetJob.id, {
        cover_note: coverNote.trim(),
        proposed_rate: proposedRate ? Number(proposedRate) : null,
        delivery_timeline: deliveryTimeline.trim() || '7 Days',
      });
      setMyApplications((prev) => [created, ...prev]);
      setJobs((prev) =>
        prev.map((j) =>
          j.id === applyTargetJob.id
            ? { ...j, applications_count: (j.applications_count || 0) + 1 }
            : j
        )
      );
      setBanner({
        type: 'success',
        text: `Proposal submitted for "${applyTargetJob.title}". The client has been notified.`,
      });
      setApplyTargetJob(null);
    } catch (err: any) {
      setProposalError(
        err?.response?.data?.detail ||
          err?.message ||
          'Failed to submit proposal. Only verified pros can apply.'
      );
    } finally {
      setSubmittingProposal(false);
    }
  };

  const handleReviewProposal = async (
    jobId: string,
    applicationId: string,
    action: ReviewProposalAction
  ) => {
    setReviewingId(applicationId);
    try {
      const res = await reviewJobProposal(applicationId, action);
      setJobProposalsMap((prev) => {
        const existing = prev[jobId] || [];
        return {
          ...prev,
          [jobId]: existing.map((item) => {
            if (item.id === applicationId) return res.application;
            if (
              action === 'accept' &&
              (item.status === 'pending' || item.status === 'shortlisted')
            ) {
              return { ...item, status: 'rejected' };
            }
            return item;
          }),
        };
      });
      if (res.job) {
        setJobs((prev) => prev.map((j) => (j.id === res.job!.id ? res.job! : j)));
      }
      setBanner({
        type: 'success',
        text:
          action === 'accept'
            ? 'Proposal accepted! The verified pro has been hired and notified.'
            : action === 'shortlist'
            ? 'Proposal shortlisted.'
            : 'Proposal declined.',
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.detail || 'Could not update proposal status.',
      });
    } finally {
      setReviewingId(null);
    }
  };

  const handleCompleteJob = async (jobId: string) => {
    setCompletingJobId(jobId);
    try {
      const updated = await completeJob(jobId);
      setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
      setBanner({ type: 'success', text: `"${updated.title}" marked as completed!` });
    } catch (err: any) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.detail || 'Could not mark job as completed.',
      });
    } finally {
      setCompletingJobId(null);
    }
  };

  const selectedPostedJob = postedByMeJobs.find((j) => j.id === selectedPostedJobId) || null;
  const activeProposals = selectedPostedJob ? jobProposalsMap[selectedPostedJob.id] || [] : [];

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16">
      {/* Top Banner */}
      <div className="bg-[#1e1e1e] border border-neutral-800 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="p-2 bg-emerald-500/15 text-emerald-400 rounded-xl">
              <Briefcase className="w-5 h-5" />
            </span>
            <h1 className="text-2xl font-black text-white">Hire a Pro & Jobs Marketplace</h1>
            {isAuthenticated && (
              <span
                className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider flex items-center gap-1 ${
                  isUserVerifiedPro
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                }`}
              >
                {isUserVerifiedPro ? (
                  <>
                    <ShieldCheck className="w-3 h-3" /> Verified Pro Eligible
                  </>
                ) : (
                  <>
                    <Lock className="w-3 h-3" /> Client Account (Unverified for Pro Apply)
                  </>
                )}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-neutral-400">
            Post project briefs, review proposals from Verified & SETA-Accredited pros, and manage active contracts.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-neutral-300">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Verified Pros Only</span>
          </div>
          {onPostJob && (
            <button
              onClick={onPostJob}
              className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition-colors shadow-lg shadow-emerald-500/20 cursor-pointer"
            >
              + Post a Job
            </button>
          )}
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {banner && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-bold flex items-center justify-between gap-3 border ${
            banner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-neutral-400 hover:text-white cursor-pointer"
            aria-label="Dismiss banner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-neutral-800 pb-3 overflow-x-auto">
        <button
          onClick={() => setActiveTab('browse')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === 'browse'
              ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-800/50'
          }`}
        >
          <Briefcase className="w-3.5 h-3.5" />
          <span>Open Jobs Board ({openJobs.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('posted')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === 'posted'
              ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-800/50'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>My Posted Jobs & Proposals ({postedByMeJobs.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('contracts')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === 'contracts'
              ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-800/50'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Active Contracts & My Applications ({myContracts.length + submittedApplications.length})</span>
        </button>
      </div>

      {/* TAB 1: OPEN JOBS BOARD */}
      {activeTab === 'browse' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search jobs by skill, title, or city..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#181818] border border-neutral-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer transition ${
                    selectedCategory === cat
                      ? 'bg-neutral-800 text-emerald-400 border border-emerald-500/40'
                      : 'bg-[#181818] text-neutral-400 border border-neutral-800 hover:text-white'
                  }`}
                >
                  {cat === 'all' ? 'All Categories' : cat}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="bg-[#181818] border border-neutral-800 rounded-2xl p-8 text-center text-xs text-neutral-400">
              Loading live job opportunities...
            </div>
          ) : openJobs.length === 0 ? (
            <div className="bg-[#181818] border border-neutral-800 rounded-2xl p-8 text-center space-y-3">
              <p className="text-sm font-bold text-white">No open jobs match your filter</p>
              <p className="text-xs text-neutral-400">
                Try clearing your search or post a new job to invite Verified Pros.
              </p>
              {onPostJob && (
                <button
                  onClick={onPostJob}
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs cursor-pointer"
                >
                  Post a Job
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {openJobs.map((job) => {
                const isOwnJob = isAuthenticated && job.client?.id === currentUser.id;
                const existingApp = myApplicationByJobId.get(job.id);
                const requiresVerified = job.verified_pros_only !== false;
                const blockedByUnverified =
                  isAuthenticated && !isOwnJob && requiresVerified && !isUserVerifiedPro;

                return (
                  <div
                    key={job.id}
                    className="bg-[#181818] border border-neutral-800/90 hover:border-neutral-700 rounded-2xl p-5 transition-all shadow-md space-y-4"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-2 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-black text-base text-white">{job.title}</h3>
                          {requiresVerified && (
                            <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3" /> Verified Pros Only
                            </span>
                          )}
                          {job.category && (
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-neutral-800 text-neutral-300">
                              {job.category}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-neutral-300 leading-relaxed">{job.description}</p>

                        {Array.isArray(job.skills_required) && job.skills_required.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {job.skills_required.map((sk) => (
                              <span
                                key={sk}
                                className="text-[10px] font-semibold px-2.5 py-0.5 rounded-lg bg-neutral-900 border border-neutral-800 text-neutral-300"
                              >
                                {sk}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-4 text-[11px] text-neutral-400 pt-1">
                          <span className="flex items-center gap-1.5">
                            <img
                              src={job.client?.avatar || DEFAULT_AVATAR}
                              alt={job.client?.full_name || job.client?.username}
                              className="w-4 h-4 rounded-full object-cover"
                            />
                            Posted by{' '}
                            <strong className="text-neutral-200">
                              {job.client?.full_name || job.client?.username}
                            </strong>
                          </span>
                          {job.location && (
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-emerald-400" /> {job.location}
                            </span>
                          )}
                          {job.deadline && (
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3 text-neutral-500" /> {job.deadline}
                            </span>
                          )}
                          <span className="flex items-center gap-1 text-emerald-400 font-bold">
                            <Users className="w-3 h-3" /> {job.applications_count || 0} proposals
                          </span>
                        </div>
                      </div>

                      <div className="flex md:flex-col items-center md:items-end justify-between gap-3 shrink-0 pt-3 md:pt-0 border-t md:border-t-0 border-neutral-800">
                        <div className="text-left md:text-right">
                          <p className="text-lg font-black text-emerald-400">
                            R{Number(job.amount || 0).toLocaleString()}
                          </p>
                          <p className="text-[10px] text-neutral-500 uppercase font-bold">
                            Fixed Budget
                          </p>
                        </div>

                        {isOwnJob ? (
                          <button
                            onClick={() => {
                              setSelectedPostedJobId(job.id);
                              setActiveTab('posted');
                              loadProposalsForJob(job.id);
                            }}
                            className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-emerald-400 font-black text-xs border border-emerald-500/30 cursor-pointer"
                          >
                            Review Proposals ({job.applications_count || 0})
                          </button>
                        ) : existingApp ? (
                          <span className="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-extrabold text-xs capitalize">
                            Applied · {existingApp.status}
                          </span>
                        ) : blockedByUnverified ? (
                          <button
                            type="button"
                            onClick={() => {
                              setBanner({
                                type: 'error',
                                text: 'Only Verified Pro or SETA-Accredited accounts can apply to job listings. Update your verification on your Profile.',
                              });
                              onNavigateView?.('profile');
                            }}
                            className="px-3.5 py-2 rounded-xl bg-neutral-900 border border-amber-500/30 text-amber-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Verified Pros Only</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => openApplyModal(job)}
                            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shadow-lg shadow-emerald-500/20 flex items-center gap-1.5 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Apply</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CLIENT JOB MANAGEMENT & PROPOSAL REVIEW */}
      {activeTab === 'posted' && (
        <div className="space-y-4">
          {!isAuthenticated ? (
            <div className="bg-[#181818] border border-neutral-800 rounded-2xl p-8 text-center space-y-3">
              <p className="text-sm font-bold text-white">Sign in to manage your posted jobs</p>
              <button
                onClick={() => onRequireLogin?.()}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs cursor-pointer"
              >
                Sign In
              </button>
            </div>
          ) : postedByMeJobs.length === 0 ? (
            <div className="bg-[#181818] border border-neutral-800 rounded-2xl p-8 text-center space-y-3">
              <p className="text-sm font-bold text-white">You haven&apos;t posted any jobs yet</p>
              <p className="text-xs text-neutral-400">
                Post a job brief and receive proposals exclusively from verified South African professionals.
              </p>
              {onPostJob && (
                <button
                  onClick={onPostJob}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs cursor-pointer"
                >
                  + Post Your First Job
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left Column: Jobs Posted by Client */}
              <div className="lg:col-span-5 space-y-3">
                {postedByMeJobs.map((job) => {
                  const isSelected = selectedPostedJob?.id === job.id;
                  return (
                    <button
                      key={job.id}
                      onClick={() => {
                        setSelectedPostedJobId(job.id);
                        loadProposalsForJob(job.id);
                      }}
                      className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                        isSelected
                          ? 'bg-[#1e2923] border-emerald-500/60 shadow-lg'
                          : 'bg-[#181818] border-neutral-800 hover:border-neutral-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-extrabold text-sm text-white leading-snug">
                          {job.title}
                        </h4>
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase shrink-0 ${
                            job.status === 'pending'
                              ? 'bg-amber-500/15 text-amber-300'
                              : job.status === 'in_progress'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-neutral-700 text-neutral-300'
                          }`}
                        >
                          {job.status.replace('_', ' ')}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs text-neutral-400">
                        <span className="font-bold text-emerald-400">
                          R{Number(job.amount || 0).toLocaleString()}
                        </span>
                        <span>{job.applications_count || 0} proposal(s)</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right Column: Proposals Review Panel */}
              <div className="lg:col-span-7">
                {selectedPostedJob && (
                  <div className="bg-[#181818] border border-neutral-800 rounded-3xl p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-800">
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400">
                          Proposal Review Desk
                        </span>
                        <h3 className="text-base font-black text-white mt-0.5">
                          {selectedPostedJob.title}
                        </h3>
                        <p className="text-xs text-neutral-400 mt-1">
                          Budget: <strong className="text-emerald-400">R{Number(selectedPostedJob.amount).toLocaleString()}</strong> · Status:{' '}
                          <strong className="text-white uppercase">{selectedPostedJob.status.replace('_', ' ')}</strong>
                        </p>
                      </div>

                      {selectedPostedJob.status === 'in_progress' && (
                        <button
                          onClick={() => handleCompleteJob(selectedPostedJob.id)}
                          disabled={completingJobId === selectedPostedJob.id}
                          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer shrink-0"
                        >
                          {completingJobId === selectedPostedJob.id
                            ? 'Completing...'
                            : 'Mark Job Completed'}
                        </button>
                      )}
                    </div>

                    {selectedPostedJob.freelancer && (
                      <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={selectedPostedJob.freelancer.avatar || DEFAULT_AVATAR}
                            alt={selectedPostedJob.freelancer.full_name}
                            className="w-9 h-9 rounded-xl object-cover"
                          />
                          <div className="text-xs">
                            <span className="text-[10px] font-black uppercase text-emerald-400 block">
                              Hired Professional
                            </span>
                            <strong className="text-white">
                              {selectedPostedJob.freelancer.full_name ||
                                selectedPostedJob.freelancer.username}
                            </strong>
                          </div>
                        </div>
                        {onOpenChat && (
                          <button
                            onClick={() =>
                              onOpenChat(
                                selectedPostedJob.freelancer!.full_name ||
                                  selectedPostedJob.freelancer!.username
                              )
                            }
                            className="px-3 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Message Pro</span>
                          </button>
                        )}
                      </div>
                    )}

                    {loadingProposalsFor === selectedPostedJob.id ? (
                      <p className="text-xs text-neutral-400 py-6 text-center">
                        Loading verified pro proposals...
                      </p>
                    ) : activeProposals.length === 0 ? (
                      <div className="py-8 text-center space-y-2">
                        <p className="text-xs font-bold text-neutral-300">
                          No proposals received yet
                        </p>
                        <p className="text-[11px] text-neutral-500">
                          Verified professionals browsing the Open Jobs Board can submit proposals here.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {activeProposals.map((proposal) => {
                          const pro = proposal.applicant;
                          const proName = pro.full_name || pro.username;
                          const isBusy = reviewingId === proposal.id;

                          return (
                            <div
                              key={proposal.id}
                              className="p-4 rounded-2xl bg-neutral-900/90 border border-neutral-800 space-y-3"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                  <img
                                    src={pro.avatar || DEFAULT_AVATAR}
                                    alt={proName}
                                    className="w-11 h-11 rounded-2xl object-cover border border-emerald-500/40"
                                  />
                                  <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <h5 className="text-sm font-black text-white">{proName}</h5>
                                      {(pro.verified || pro.is_verified) && (
                                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 flex items-center gap-1">
                                          <ShieldCheck className="w-3 h-3" /> Verified Pro
                                        </span>
                                      )}
                                      {pro.seta_verified && (
                                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 flex items-center gap-1">
                                          <Award className="w-3 h-3" /> SETA
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-3 text-[11px] text-neutral-400 mt-0.5">
                                      <span className="flex items-center gap-1 text-amber-400 font-bold">
                                        <Star className="w-3 h-3 fill-amber-400" />
                                        {Number(pro.rating || 4.9).toFixed(1)}
                                      </span>
                                      <span>{pro.jobs_completed || 0} jobs completed</span>
                                      {proposal.delivery_timeline && (
                                        <span>ETA: {proposal.delivery_timeline}</span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="text-left sm:text-right">
                                  <p className="text-base font-black text-emerald-400">
                                    {proposal.proposed_rate
                                      ? `R${Number(proposal.proposed_rate).toLocaleString()}`
                                      : `R${Number(selectedPostedJob.amount).toLocaleString()}`}
                                  </p>
                                  <span
                                    className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                                      proposal.status === 'accepted'
                                        ? 'bg-emerald-500/20 text-emerald-300'
                                        : proposal.status === 'shortlisted'
                                        ? 'bg-indigo-500/20 text-indigo-300'
                                        : proposal.status === 'rejected'
                                        ? 'bg-red-500/15 text-red-400'
                                        : 'bg-neutral-800 text-neutral-300'
                                    }`}
                                  >
                                    {proposal.status}
                                  </span>
                                </div>
                              </div>

                              <p className="text-xs text-neutral-300 leading-relaxed bg-black/25 p-3 rounded-xl border border-neutral-800/80">
                                {proposal.cover_note || 'No cover note attached.'}
                              </p>

                              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                                {onOpenChat && (
                                  <button
                                    onClick={() => onOpenChat(proName)}
                                    className="px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                    <span>Chat</span>
                                  </button>
                                )}

                                {(proposal.status === 'pending' || proposal.status === 'shortlisted') &&
                                  selectedPostedJob.status === 'pending' && (
                                    <>
                                      {proposal.status !== 'shortlisted' && (
                                        <button
                                          disabled={isBusy}
                                          onClick={() =>
                                            handleReviewProposal(
                                              selectedPostedJob.id,
                                              proposal.id,
                                              'shortlist'
                                            )
                                          }
                                          className="px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 font-bold text-xs flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                        >
                                          <BookmarkCheck className="w-3.5 h-3.5" />
                                          <span>Shortlist</span>
                                        </button>
                                      )}

                                      <button
                                        disabled={isBusy}
                                        onClick={() =>
                                          handleReviewProposal(
                                            selectedPostedJob.id,
                                            proposal.id,
                                            'reject'
                                          )
                                        }
                                        className="px-3 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300 font-bold text-xs flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                      >
                                        <XCircle className="w-3.5 h-3.5" />
                                        <span>Decline</span>
                                      </button>

                                      <button
                                        disabled={isBusy}
                                        onClick={() =>
                                          handleReviewProposal(
                                            selectedPostedJob.id,
                                            proposal.id,
                                            'accept'
                                          )
                                        }
                                        className="px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-md shadow-emerald-500/20 cursor-pointer disabled:opacity-50"
                                      >
                                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                        <span>{isBusy ? 'Processing...' : 'Accept & Hire Pro'}</span>
                                      </button>
                                    </>
                                  )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ACTIVE CONTRACTS & SUBMITTED APPLICATIONS */}
      {activeTab === 'contracts' && (
        <div className="space-y-6">
          <div className="space-y-3">
            <h3 className="text-sm font-black text-white uppercase tracking-wider">
              Active & Completed Contracts ({myContracts.length})
            </h3>
            {myContracts.length === 0 ? (
              <div className="bg-[#181818] border border-neutral-800 rounded-2xl p-6 text-xs text-neutral-400">
                No active or completed contracts yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {myContracts.map((job) => {
                  const isClient = job.client?.id === currentUser.id;
                  const counterparty = isClient ? job.freelancer : job.client;
                  const counterpartyName =
                    counterparty?.full_name || counterparty?.username || 'Assigned Pro';
                  return (
                    <div
                      key={job.id}
                      className="bg-[#181818] border border-neutral-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3.5">
                        <img
                          src={counterparty?.avatar || DEFAULT_AVATAR}
                          alt={counterpartyName}
                          className="w-11 h-11 rounded-2xl object-cover border border-emerald-500/30"
                        />
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="font-extrabold text-sm text-white">{job.title}</h4>
                            <span
                              className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase ${
                                job.status === 'in_progress'
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : 'bg-neutral-700 text-neutral-300'
                              }`}
                            >
                              {job.status.replace('_', ' ')}
                            </span>
                          </div>
                          <p className="text-xs text-neutral-400">
                            {isClient ? 'Hired Pro:' : 'Client:'}{' '}
                            <strong className="text-neutral-200">{counterpartyName}</strong>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-base font-black text-emerald-400">
                          R{Number(job.amount || 0).toLocaleString()}
                        </span>
                        {onOpenChat && counterparty && (
                          <button
                            onClick={() => onOpenChat(counterpartyName)}
                            className="p-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 cursor-pointer"
                            title={`Message ${counterpartyName}`}
                          >
                            <MessageSquare className="w-4 h-4" />
                          </button>
                        )}
                        {job.status === 'in_progress' && (
                          <button
                            onClick={() => handleCompleteJob(job.id)}
                            disabled={completingJobId === job.id}
                            className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer"
                          >
                            {completingJobId === job.id ? 'Completing...' : 'Mark Completed'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-black text-white uppercase tracking-wider">
              My Submitted Proposals ({submittedApplications.length})
            </h3>
            {submittedApplications.length === 0 ? (
              <div className="bg-[#181818] border border-neutral-800 rounded-2xl p-6 text-xs text-neutral-400">
                You haven&apos;t submitted any proposals yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {submittedApplications.map((app) => (
                  <div
                    key={app.id}
                    className="bg-[#181818] border border-neutral-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-bold text-sm text-white">
                          {app.opportunity_title || 'Job Proposal'}
                        </h4>
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase ${
                            app.status === 'accepted'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : app.status === 'shortlisted'
                              ? 'bg-indigo-500/20 text-indigo-300'
                              : app.status === 'rejected'
                              ? 'bg-red-500/15 text-red-400'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {app.status}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-400 line-clamp-2">{app.cover_note}</p>
                    </div>

                    <div className="text-right shrink-0">
                      {app.proposed_rate && (
                        <p className="text-sm font-black text-emerald-400">
                          R{Number(app.proposed_rate).toLocaleString()}
                        </p>
                      )}
                      {app.delivery_timeline && (
                        <p className="text-[11px] text-neutral-500">{app.delivery_timeline}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* APPLY PROPOSAL MODAL */}
      {applyTargetJob && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#18181b] border border-neutral-800 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-5 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase text-emerald-400 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Verified Pro Proposal
                </span>
                <h3 className="text-sm font-black text-white mt-0.5">{applyTargetJob.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setApplyTargetJob(null)}
                className="p-1.5 text-neutral-400 hover:text-white rounded-lg"
                aria-label="Close proposal modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitProposal} className="p-6 space-y-4">
              {proposalError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-semibold">
                  {proposalError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-extrabold text-neutral-300 block mb-1.5">
                    Your Quote (ZAR)
                  </label>
                  <input
                    type="number"
                    min={50}
                    step={50}
                    value={proposedRate}
                    onChange={(e) => setProposedRate(e.target.value)}
                    className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-extrabold text-neutral-300 block mb-1.5">
                    Delivery Timeline
                  </label>
                  <input
                    type="text"
                    value={deliveryTimeline}
                    onChange={(e) => setDeliveryTimeline(e.target.value)}
                    placeholder="e.g. 5 Days"
                    className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-extrabold text-neutral-300 block mb-1.5">
                  Proposal / Motivation
                </label>
                <textarea
                  rows={4}
                  required
                  value={coverNote}
                  onChange={(e) => setCoverNote(e.target.value)}
                  placeholder="Share relevant experience, certifications, and how you will deliver this project..."
                  className="w-full bg-neutral-900 border border-neutral-800 rounded-xl p-3.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setApplyTargetJob(null)}
                  className="px-4 py-2 rounded-xl border border-neutral-700 text-xs font-bold text-neutral-300 hover:bg-neutral-800 cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submittingProposal}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center gap-2 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submittingProposal ? 'Submitting...' : 'Submit Proposal'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default MyJobsOrdersView;
