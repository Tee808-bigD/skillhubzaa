import React, { useEffect, useState } from 'react';
import { User } from '../types';
import {
  submitCareerCoachTask,
  pollCareerCoachTask,
  fetchCareerCoachHistory,
  CareerCoachMode,
  CareerCoachTaskRecord,
  CareerCoachAdviceResult,
  CareerCoachCoverLetterResult,
  CareerCoachRoadmapResult,
  extractDjangoErrorMessage,
} from '../api/aiCoach';
import {
  Sparkles,
  FileText,
  Compass,
  Copy,
  Check,
  BookOpen,
  Briefcase,
  ShieldCheck,
  RefreshCw,
  Brain,
  AlertCircle,
  Lock,
  TrendingUp,
  CheckCircle2,
  Clock,
} from 'lucide-react';

interface AICareerAdvisorProps {
  currentUser: User;
  isAuthenticated?: boolean;
  onRequireLogin?: () => void;
  onNavigateView: (view: any) => void;
}

export const AICareerAdvisor: React.FC<AICareerAdvisorProps> = ({
  currentUser,
  isAuthenticated = false,
  onRequireLogin,
  onNavigateView,
}) => {
  const [activeTab, setActiveTab] = useState<CareerCoachMode>('career_advice');

  // Personalized Career Advice State
  const [adviceGoalRole, setAdviceGoalRole] = useState(
    currentUser.title ? `Senior ${currentUser.title}` : 'Senior Full Stack & Cloud Specialist'
  );
  const [adviceQuestion, setAdviceQuestion] = useState(
    'Analyze my profile and skills, identify high-ROI skill gaps in South Africa, and suggest concrete actions and hourly pricing in ZAR.'
  );
  const [adviceResult, setAdviceResult] = useState<CareerCoachAdviceResult | null>(null);

  // Tailored Cover Letter & CV State
  const [cvTargetRole, setCvTargetRole] = useState('Junior Systems Developer / SETA Learnership');
  const [cvTargetCompany, setCvTargetCompany] = useState('MICT SETA Partner Employer');
  const [cvJobDescription, setCvJobDescription] = useState('');
  const [cvResult, setCvResult] = useState<CareerCoachCoverLetterResult | null>(null);
  const [copiedCv, setCopiedCv] = useState(false);

  // Career Roadmap State
  const [careerField, setCareerField] = useState('Full Stack Software Engineering');
  const [roadmapNotes, setRoadmapNotes] = useState('');
  const [roadmapResult, setRoadmapResult] = useState<CareerCoachRoadmapResult | null>(null);

  // Async Task & History State
  const [runningMode, setRunningMode] = useState<CareerCoachMode | null>(null);
  const [taskStatusText, setTaskStatusText] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [history, setHistory] = useState<CareerCoachTaskRecord[]>([]);

  const profileSkills = currentUser.skills && currentUser.skills.length > 0
    ? currentUser.skills
    : [currentUser.primarySkill || 'Software Development', 'Problem Solving', 'Client Delivery'];

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    fetchCareerCoachHistory()
      .then((items) => {
        if (!active) return;
        setHistory(items);
        for (const item of items) {
          if (item.status === 'completed' && item.result) {
            if (item.mode === 'career_advice' && !adviceResult) {
              setAdviceResult(item.result);
            } else if (item.mode === 'cover_letter' && !cvResult) {
              setCvResult(item.result);
            } else if (item.mode === 'career_roadmap' && !roadmapResult) {
              setRoadmapResult(item.result);
            }
          }
        }
      })
      .catch(() => {
        // Non-fatal on initial load
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const executeCoachTask = async (
    mode: CareerCoachMode,
    payload: {
      target_role?: string;
      target_company?: string;
      job_description?: string;
      custom_prompt?: string;
    }
  ) => {
    if (!isAuthenticated) {
      setErrorMessage('Sign in first so the AI Career Coach can load your SkillHub profile & skills.');
      onRequireLogin?.();
      return;
    }

    setErrorMessage(null);
    setRunningMode(mode);
    setTaskStatusText('Queued in Celery background worker...');

    try {
      const queuedTask = await submitCareerCoachTask({ mode, ...payload });
      setTaskStatusText(`Worker task queued (${queuedTask.status}) — analyzing your skills with Gemini...`);

      const finished = await pollCareerCoachTask(queuedTask.id, {
        intervalMs: 850,
        maxAttempts: 45,
        onUpdate: (t) => {
          if (t.status === 'processing') {
            setTaskStatusText('Gemini is crafting personalized recommendations from your profile...');
          }
        },
      });

      if (finished.result) {
        if (mode === 'career_advice') setAdviceResult(finished.result);
        if (mode === 'cover_letter') setCvResult(finished.result);
        if (mode === 'career_roadmap') setRoadmapResult(finished.result);
        setHistory((prev) => [finished, ...prev.filter((p) => p.id !== finished.id)]);
      }
    } catch (err: any) {
      setErrorMessage(extractDjangoErrorMessage(err) || err?.message || 'AI Career Coach request failed.');
    } finally {
      setRunningMode(null);
      setTaskStatusText('');
    }
  };

  const handleCopyCvText = () => {
    if (!cvResult) return;
    const fullText = [
      `CURRICULUM VITAE - ${(currentUser.name || 'APPLICANT').toUpperCase()}`,
      `Location: ${currentUser.location || 'South Africa'}`,
      `Target Role: ${cvTargetRole}`,
      '',
      'EXECUTIVE SUMMARY:',
      cvResult.professionalSummary,
      '',
      'KEY COMPETENCIES:',
      ...(cvResult.keySkillsFormatted || []),
      '',
      'COVER LETTER:',
      cvResult.suggestedCoverLetter,
    ].join('\n');
    navigator.clipboard.writeText(fullText);
    setCopiedCv(true);
    setTimeout(() => setCopiedCv(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-slate-900 text-white rounded-3xl p-6 border border-slate-800 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-wrap items-center justify-between gap-4 relative z-10">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-bold mb-2">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>Gemini AI Career Coach</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white">SkillHub ZA AI Career Coach</h1>
            <p className="text-xs text-slate-300 font-medium max-w-xl mt-1">
              Runs asynchronously with your SkillHub profile, skills, and South African market context to deliver tailored career advice, cover letters, and SETA roadmaps.
            </p>
          </div>

          <div className="flex flex-wrap bg-slate-800/80 p-1 rounded-2xl border border-slate-700/80 text-xs font-bold gap-1">
            <button
              onClick={() => setActiveTab('career_advice')}
              className={`px-3.5 py-2 rounded-xl transition-all ${
                activeTab === 'career_advice' ? 'bg-emerald-500 text-slate-950 shadow-md font-black' : 'text-slate-300 hover:text-white'
              }`}
            >
              Career Advice
            </button>
            <button
              onClick={() => setActiveTab('cover_letter')}
              className={`px-3.5 py-2 rounded-xl transition-all ${
                activeTab === 'cover_letter' ? 'bg-emerald-500 text-slate-950 shadow-md font-black' : 'text-slate-300 hover:text-white'
              }`}
            >
              Cover Letter & CV
            </button>
            <button
              onClick={() => setActiveTab('career_roadmap')}
              className={`px-3.5 py-2 rounded-xl transition-all ${
                activeTab === 'career_roadmap' ? 'bg-emerald-500 text-slate-950 shadow-md font-black' : 'text-slate-300 hover:text-white'
              }`}
            >
              Career Roadmap
            </button>
          </div>
        </div>

        {/* Profile Context Strip */}
        <div className="mt-4 pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs relative z-10">
          <div className="flex flex-wrap items-center gap-2 text-slate-300">
            <span className="font-bold text-white">{currentUser.name}</span>
            <span>•</span>
            <span>{currentUser.title || currentUser.primarySkill || 'SkillHub Member'}</span>
            <span>•</span>
            <span>{currentUser.location || 'South Africa'}</span>
            {currentUser.setaVerified && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold text-[10px]">
                <ShieldCheck className="w-3 h-3" /> SETA Verified
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {profileSkills.slice(0, 5).map((skill) => (
              <span
                key={skill}
                className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-200"
              >
                {skill}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Auth Gate or Error Banner */}
      {!isAuthenticated && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-900 font-semibold">
            <Lock className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Sign in to run asynchronous AI Career Coach sessions using your saved profile & skills.</span>
          </div>
          <button
            onClick={() => onRequireLogin?.()}
            className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold rounded-xl transition-colors"
          >
            Sign In
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-start gap-2.5 text-xs text-rose-800 font-semibold">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-extrabold text-rose-900">AI Career Coach Error</p>
            <p className="mt-0.5">{errorMessage}</p>
          </div>
        </div>
      )}

      {runningMode && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center gap-3 text-xs text-emerald-900 font-bold">
          <RefreshCw className="w-4 h-4 text-emerald-600 animate-spin shrink-0" />
          <span>{taskStatusText || 'Running background AI Career Coach job...'}</span>
        </div>
      )}

      {/* TAB 1: Personalized Career Advice */}
      {activeTab === 'career_advice' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
              <Brain className="w-4 h-4 text-emerald-600" />
              <span>Personalized Profile & Skills Coaching</span>
            </h3>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                executeCoachTask('career_advice', {
                  target_role: adviceGoalRole,
                  custom_prompt: adviceQuestion,
                });
              }}
              className="space-y-3"
            >
              <div>
                <label className="text-xs font-extrabold text-slate-700 block mb-1">Target Role or Income Goal</label>
                <input
                  type="text"
                  required
                  value={adviceGoalRole}
                  onChange={(e) => setAdviceGoalRole(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
              </div>

              <div>
                <label className="text-xs font-extrabold text-slate-700 block mb-1">Ask Your Career Coach</label>
                <textarea
                  rows={4}
                  required
                  value={adviceQuestion}
                  onChange={(e) => setAdviceQuestion(e.target.value)}
                  placeholder="e.g., How can I transition from local repairs to commercial solar contracts in Gauteng?"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
              </div>

              <button
                type="submit"
                disabled={runningMode !== null}
                className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
              >
                {runningMode === 'career_advice' ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>{runningMode === 'career_advice' ? 'Analyzing Profile...' : 'Get Personalized Career Advice'}</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {adviceResult ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <span className="inline-block bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold text-[10px] px-2.5 py-0.5 rounded">
                      {adviceResult.recommendedSeta || 'South African Market Strategy'}
                    </span>
                    <h3 className="text-base font-black text-slate-900 mt-1.5">{adviceResult.headline}</h3>
                  </div>
                  {adviceResult.estimatedMarketRateZar && (
                    <div className="bg-slate-900 text-emerald-400 px-3 py-1.5 rounded-xl text-xs font-black">
                      {adviceResult.estimatedMarketRateZar}
                    </div>
                  )}
                </div>

                <p className="text-xs text-slate-700 font-medium leading-relaxed whitespace-pre-line bg-slate-50 p-4 rounded-xl border border-slate-100">
                  {adviceResult.careerAdvice}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-emerald-50/60 border border-emerald-100 rounded-xl p-3.5 space-y-2">
                    <h4 className="text-[11px] font-black text-emerald-900 uppercase tracking-wider flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Profile Strengths
                    </h4>
                    <ul className="space-y-1.5 text-xs text-slate-700 font-medium">
                      {(adviceResult.strengths || []).map((s, idx) => (
                        <li key={idx}>• {s}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="bg-amber-50/60 border border-amber-100 rounded-xl p-3.5 space-y-2">
                    <h4 className="text-[11px] font-black text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5 text-amber-600" /> High-ROI Skill Gaps
                    </h4>
                    <ul className="space-y-1.5 text-xs text-slate-700 font-medium">
                      {(adviceResult.skillGaps || []).map((g, idx) => (
                        <li key={idx}>• {g}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {adviceResult.recommendedActions && adviceResult.recommendedActions.length > 0 && (
                  <div className="space-y-2.5">
                    <h4 className="text-[11px] font-black text-slate-500 uppercase tracking-wider">Action Plan</h4>
                    {adviceResult.recommendedActions.map((act, idx) => (
                      <div key={idx} className="p-3.5 rounded-xl border border-slate-200 flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-extrabold text-slate-900">{act.title}</p>
                          <p className="text-xs text-slate-600 mt-0.5">{act.impact}</p>
                        </div>
                        <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-1 rounded">
                          <Clock className="w-3 h-3" /> {act.timeframe}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
                <Brain className="w-10 h-10 text-slate-300 mx-auto" />
                <h3 className="font-extrabold text-sm text-slate-800">Profile-Aware Career Coaching</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Your skills ({profileSkills.slice(0, 3).join(', ')}), rating, and province are automatically sent to Gemini to generate actionable career & pricing guidance.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Cover Letter & SETA CV */}
      {activeTab === 'cover_letter' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-600" />
              <span>Tailored Cover Letter & CV Generator</span>
            </h3>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                executeCoachTask('cover_letter', {
                  target_role: cvTargetRole,
                  target_company: cvTargetCompany,
                  job_description: cvJobDescription,
                });
              }}
              className="space-y-3"
            >
              <div>
                <label className="text-xs font-extrabold text-slate-700 block mb-1">Target Learnership / Role Title</label>
                <input
                  type="text"
                  required
                  value={cvTargetRole}
                  onChange={(e) => setCvTargetRole(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
              </div>

              <div>
                <label className="text-xs font-extrabold text-slate-700 block mb-1">Employer / SETA Organization</label>
                <input
                  type="text"
                  value={cvTargetCompany}
                  onChange={(e) => setCvTargetCompany(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
              </div>

              <div>
                <label className="text-xs font-extrabold text-slate-700 block mb-1">Job Brief or Proposal Context</label>
                <textarea
                  rows={3}
                  value={cvJobDescription}
                  onChange={(e) => setCvJobDescription(e.target.value)}
                  placeholder="Paste the job posting requirements or client project brief..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
              </div>

              <button
                type="submit"
                disabled={runningMode !== null}
                className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
              >
                {runningMode === 'cover_letter' ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>{runningMode === 'cover_letter' ? 'Drafting Cover Letter...' : 'Generate Cover Letter & CV'}</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {cvResult ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
                <div className="border-b border-slate-100 pb-3 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-black text-sm text-slate-900">{currentUser.name} — Tailored Application</h3>
                    <p className="text-xs text-emerald-600 font-bold">{cvTargetRole}</p>
                  </div>

                  <button
                    onClick={handleCopyCvText}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-extrabold text-xs rounded-xl transition-all"
                  >
                    {copiedCv ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCv ? 'Copied!' : 'Copy Full Text'}</span>
                  </button>
                </div>

                <div className="space-y-3 text-xs text-slate-800">
                  <div>
                    <h4 className="font-extrabold text-slate-400 uppercase text-[10px] tracking-wider mb-1">Executive Summary</h4>
                    <p className="p-3 bg-slate-50 rounded-xl border border-slate-100 leading-relaxed font-medium">
                      {cvResult.professionalSummary}
                    </p>
                  </div>

                  <div>
                    <h4 className="font-extrabold text-slate-400 uppercase text-[10px] tracking-wider mb-1">Key Competencies</h4>
                    <div className="grid grid-cols-2 gap-1.5 p-3 bg-slate-50 rounded-xl border border-slate-100 font-semibold">
                      {(cvResult.keySkillsFormatted || []).map((sk, i) => (
                        <span key={i} className="text-slate-700">{sk}</span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="font-extrabold text-slate-400 uppercase text-[10px] tracking-wider mb-1">Cover Letter Draft</h4>
                    <pre className="p-3 bg-slate-50 rounded-xl border border-slate-100 font-sans text-xs whitespace-pre-wrap leading-relaxed">
                      {cvResult.suggestedCoverLetter}
                    </pre>
                  </div>

                  {cvResult.tailoringTips && cvResult.tailoringTips.length > 0 && (
                    <div>
                      <h4 className="font-extrabold text-slate-400 uppercase text-[10px] tracking-wider mb-1">Coach Tips</h4>
                      <ul className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-100 space-y-1 text-slate-700 font-medium">
                        {cvResult.tailoringTips.map((tip, i) => (
                          <li key={i}>• {tip}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
                <FileText className="w-10 h-10 text-slate-300 mx-auto" />
                <h3 className="font-extrabold text-sm text-slate-800">Generate a Tailored Cover Letter & CV</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Enter the target role or paste a job brief to draft a cover letter backed by your verified SkillHub skills.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Career Roadmap */}
      {activeTab === 'career_roadmap' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
              <Compass className="w-4 h-4 text-emerald-600" />
              <span>SA & SETA Career Roadmap</span>
            </h3>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                executeCoachTask('career_roadmap', {
                  target_role: careerField,
                  custom_prompt: roadmapNotes,
                });
              }}
              className="space-y-3"
            >
              <div>
                <label className="text-xs font-extrabold text-slate-700 block mb-1">Target Career Field</label>
                <select
                  value={careerField}
                  onChange={(e) => setCareerField(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                >
                  <option value="Full Stack Software Engineering">Full Stack Software Engineering</option>
                  <option value="Solar PV & Backup Power Technician">Solar PV & Backup Power Technician</option>
                  <option value="Cyber Security & Cloud Support">Cyber Security & Cloud Support</option>
                  <option value="Digital Marketing & E-Commerce">Digital Marketing & E-Commerce</option>
                  <option value="Data Analytics & Python">Data Analytics & Python</option>
                  <option value="Agri-Tech & Hydroponic Farming">Agri-Tech & Hydroponic Farming</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-extrabold text-slate-700 block mb-1">Focus Notes (Optional)</label>
                <textarea
                  rows={3}
                  value={roadmapNotes}
                  onChange={(e) => setRoadmapNotes(e.target.value)}
                  placeholder="Any specific timeline, NQF level, or SETA learnership preference..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
              </div>

              <button
                type="submit"
                disabled={runningMode !== null}
                className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
              >
                {runningMode === 'career_roadmap' ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>{runningMode === 'career_roadmap' ? 'Building Pathway...' : 'Generate AI Roadmap'}</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {roadmapResult ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-5">
                <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                  <div>
                    <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold text-[10px] px-2.5 py-0.5 rounded">
                      SETA Focus: {roadmapResult.recommendedSeta}
                    </span>
                    <h3 className="text-base font-black text-slate-900 mt-1">{roadmapResult.field} Pathway</h3>
                  </div>
                </div>

                <p className="text-xs text-slate-600 font-medium leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
                  {roadmapResult.summary}
                </p>

                <div className="space-y-3">
                  {(roadmapResult.steps || []).map((step, idx) => (
                    <div key={idx} className="flex items-start gap-3 bg-white p-4 rounded-2xl border border-slate-200">
                      <div className="w-8 h-8 rounded-xl bg-slate-900 text-emerald-400 font-black text-xs flex items-center justify-center shrink-0">
                        {idx + 1}
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] font-black text-emerald-600 uppercase tracking-wider block">{step.phase}</span>
                        <h4 className="font-extrabold text-xs text-slate-900">{step.title}</h4>
                        <p className="text-xs text-slate-600 font-medium leading-relaxed">{step.description}</p>
                        {step.recommendedCourses && step.recommendedCourses.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {step.recommendedCourses.map((c) => (
                              <span key={c} className="text-[10px] font-bold bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded border border-emerald-200">
                                {c}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <button
                    onClick={() => onNavigateView('courses')}
                    className="flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white font-bold text-xs rounded-xl hover:bg-slate-800"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
                    <span>View SkillHub Courses</span>
                  </button>

                  <button
                    onClick={() => onNavigateView('learnerships')}
                    className="flex items-center gap-1.5 px-4 py-2 bg-emerald-500 text-slate-950 font-black text-xs rounded-xl hover:bg-emerald-400"
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    <span>Find SETA Learnerships</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
                <Compass className="w-10 h-10 text-slate-300 mx-auto" />
                <h3 className="font-extrabold text-sm text-slate-800">Generate Your Personalized SA Roadmap</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Select a career field to generate a 4-step SETA learnership & freelance growth roadmap aligned with your current skills.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Recent Async History */}
      {history.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
          <h4 className="text-[11px] font-black text-slate-500 uppercase tracking-wider">Recent Coaching Sessions</h4>
          <div className="flex flex-wrap gap-2">
            {history.slice(0, 6).map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.mode);
                  if (item.status === 'completed' && item.result) {
                    if (item.mode === 'career_advice') setAdviceResult(item.result);
                    if (item.mode === 'cover_letter') setCvResult(item.result);
                    if (item.mode === 'career_roadmap') setRoadmapResult(item.result);
                  }
                }}
                className="px-3 py-1.5 rounded-xl border border-slate-200 hover:border-emerald-400 bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
              >
                {item.mode === 'cover_letter' ? 'Cover Letter' : item.mode === 'career_roadmap' ? 'Roadmap' : 'Career Advice'}
                {item.target_role ? ` • ${item.target_role}` : ''}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
