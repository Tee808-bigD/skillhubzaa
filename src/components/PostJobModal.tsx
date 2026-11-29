import React, { useState } from 'react';
import { Briefcase, ShieldCheck, X, Sparkles, MapPin, Clock } from 'lucide-react';
import { User } from '../types';
import { createJob } from '../api/jobs';
import { JobApiItem } from '../api/types';

interface PostJobModalProps {
  currentUser: User;
  isAuthenticated: boolean;
  targetPro?: { id: string; name: string; title?: string } | null;
  onRequireLogin: () => void;
  onClose: () => void;
  onJobCreated: (job: JobApiItem) => void;
}

const JOB_CATEGORIES = [
  'Engineering & UI',
  'Solar & Electrical',
  'Renewables & IoT',
  'Plumbing & Trades',
  'Design & Media',
  'Tutoring & Training',
  'General Tech & Trades',
];

export const PostJobModal: React.FC<PostJobModalProps> = ({
  currentUser,
  isAuthenticated,
  targetPro,
  onRequireLogin,
  onClose,
  onJobCreated,
}) => {
  const [title, setTitle] = useState(
    targetPro ? `Hire ${targetPro.name} — ${targetPro.title || 'Project Contract'}` : ''
  );
  const [category, setCategory] = useState('Engineering & UI');
  const [budgetZar, setBudgetZar] = useState<number>(3500);
  const [location, setLocation] = useState(currentUser.location || 'Johannesburg / Remote');
  const [deadline, setDeadline] = useState('7 Days');
  const [skillsText, setSkillsText] = useState('React, Django, Solar PV');
  const [description, setDescription] = useState('');
  const [verifiedProsOnly, setVerifiedProsOnly] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onClose();
      onRequireLogin();
      return;
    }
    if (!title.trim() || !description.trim()) {
      setError('Please enter both a job title and scope description.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const skillsRequired = skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const created = await createJob({
        title: title.trim(),
        description: description.trim(),
        category,
        location: location.trim() || 'Remote / South Africa',
        deadline: deadline.trim() || 'Flexible',
        skills_required: skillsRequired,
        verified_pros_only: verifiedProsOnly,
        amount: Number(budgetZar) || 0,
        freelancer_id: targetPro?.id || null,
      });

      onJobCreated(created);
      onClose();
    } catch (err: any) {
      const detail =
        err?.response?.data?.detail ||
        err?.response?.data?.title?.[0] ||
        err?.message ||
        'Could not post job. Please try again.';
      setError(String(detail));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-[#18181b] border border-neutral-800 rounded-3xl max-w-xl w-full shadow-2xl overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
        <div className="p-5 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400">
              <Briefcase className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-black text-sm text-white">
                {targetPro ? `Hire ${targetPro.name}` : 'Post a Job / Hire a Pro'}
              </h3>
              <p className="text-[11px] text-neutral-400">
                Receive proposals from verified South African professionals
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-white rounded-lg"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {!isAuthenticated && (
            <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs font-semibold flex items-center justify-between gap-3">
              <span>Sign in to publish your job and review pro proposals.</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequireLogin();
                }}
                className="px-3 py-1 rounded-lg bg-amber-400 text-slate-950 font-black text-xs shrink-0 cursor-pointer"
              >
                Sign In
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-semibold">
              {error}
            </div>
          )}

          <div>
            <label className="text-xs font-extrabold text-neutral-300 block mb-1.5">
              Job Title
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Build Solar Quoting App or Rewire 5kVA Inverter"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-extrabold text-neutral-300 block mb-1.5">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-emerald-500"
              >
                {JOB_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-extrabold text-neutral-300 block mb-1.5">
                Escrow Budget (ZAR)
              </label>
              <input
                type="number"
                required
                min={100}
                step={50}
                value={budgetZar}
                onChange={(e) => setBudgetZar(Number(e.target.value))}
                className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-extrabold text-neutral-300 block mb-1.5">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400" /> Location / Remote
                </span>
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs font-extrabold text-neutral-300 block mb-1.5">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-emerald-400" /> Target Timeline
                </span>
              </label>
              <input
                type="text"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                placeholder="e.g. 7 Days"
                className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-extrabold text-neutral-300 block mb-1.5">
              Required Skills (comma separated)
            </label>
            <input
              type="text"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="React, Django, Solar PV, Plumbing"
              className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="text-xs font-extrabold text-neutral-300 block mb-1.5">
              Project Scope & Deliverables
            </label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe deliverables, quality criteria, and any site or technical requirements..."
              className="w-full bg-neutral-900 border border-neutral-800 rounded-xl p-3.5 text-xs font-medium text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          {!targetPro && (
            <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 cursor-pointer">
              <input
                type="checkbox"
                checked={verifiedProsOnly}
                onChange={(e) => setVerifiedProsOnly(e.target.checked)}
                className="mt-0.5 accent-emerald-500 w-4 h-4 rounded"
              />
              <div className="text-xs">
                <span className="font-extrabold text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  Verified Pros Only
                </span>
                <p className="text-[11px] text-neutral-400 mt-0.5">
                  Only professionals with Verified Pro or SETA Accreditation badges can submit proposals to this job.
                </p>
              </div>
            </label>
          )}

          <div className="pt-3 border-t border-neutral-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-neutral-700 text-xs font-bold text-neutral-300 hover:bg-neutral-800 cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs shadow-lg shadow-emerald-500/20 flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{submitting ? 'Publishing...' : targetPro ? 'Send Direct Hire Offer' : 'Publish Job'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
