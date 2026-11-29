import React, { useState, useEffect } from 'react';
import { X, RefreshCw, AlertCircle, Plus, CheckCircle2 } from 'lucide-react';
import { User } from '../types';
import {
  updateCurrentUserProfile,
  mapUserSummaryToUser,
  extractDjangoErrorMessage,
} from '../api/auth';
import { useAuth } from '../contexts/AuthContext';
import { FileUpload } from './FileUpload';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  onSuccess: (updatedUser: User) => void;
}

const parseNumericRateInput = (rawRate?: string): string => {
  if (!rawRate) return '';
  const match = String(rawRate).match(/(\d+(?:\.\d+)?)/);
  return match ? match[1] : '';
};

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  isOpen,
  onClose,
  user,
  onSuccess,
}) => {
  const { updateUser } = useAuth();

  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [hourlyRate, setHourlyRate] = useState('');
  const [location, setLocation] = useState('');
  const [bio, setBio] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState('');
  const [availability, setAvailability] = useState('Available Now');
  const [yearsOfExperience, setYearsOfExperience] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(user.name || '');
    setTitle(user.title || user.primarySkill || '');
    setHourlyRate(parseNumericRateInput(user.hourlyRate));
    setLocation(user.location || '');
    setBio(user.bio || '');
    setSkills(Array.isArray(user.skills) ? user.skills : []);
    setSkillInput('');
    setAvailability(user.availability || 'Available Now');
    setYearsOfExperience(user.yearsOfExperience || '');
    setAvatarUrl(user.avatar || '');
    setIsUploadingAvatar(false);
    setErrorMessage(null);
  }, [isOpen, user]);

  if (!isOpen) return null;

  const handleAddSkill = () => {
    const parts = skillInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    setSkills((prev) => {
      const next = [...prev];
      for (const part of parts) {
        if (!next.some((s) => s.toLowerCase() === part.toLowerCase()) && next.length < 30) {
          next.push(part);
        }
      }
      return next;
    });
    setSkillInput('');
  };

  const handleSkillKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      handleAddSkill();
    }
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    setSkills((prev) => prev.filter((s) => s !== skillToRemove));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMessage('Please enter your display name.');
      return;
    }

    // Include any unsubmitted text sitting in the skill input
    const finalSkills = [...skills];
    if (skillInput.trim()) {
      for (const part of skillInput.split(',').map((s) => s.trim()).filter(Boolean)) {
        if (!finalSkills.some((s) => s.toLowerCase() === part.toLowerCase()) && finalSkills.length < 30) {
          finalSkills.push(part);
        }
      }
    }

    let parsedRate: number | null = null;
    if (hourlyRate.trim() !== '') {
      const num = Number(hourlyRate.trim());
      if (Number.isNaN(num) || num < 0) {
        setErrorMessage('Hourly rate must be a valid non-negative number.');
        return;
      }
      parsedRate = num;
    }

    const nameParts = trimmedName.split(/\s+/);
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ');

    setIsSaving(true);
    try {
      const updatedSummary = await updateCurrentUserProfile({
        full_name: trimmedName,
        first_name: firstName,
        last_name: lastName,
        title: title.trim(),
        hourly_rate: parsedRate,
        location: location.trim(),
        bio: bio.trim(),
        skills: finalSkills,
        availability: availability.trim() || 'Available Now',
        years_of_experience: yearsOfExperience.trim(),
        avatar_url: avatarUrl || null,
        avatar: avatarUrl || null,
      });

      updateUser(updatedSummary);
      const mapped = mapUserSummaryToUser(updatedSummary, user);
      onSuccess(mapped);
      onClose();
    } catch (err: any) {
      setErrorMessage(extractDjangoErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-lg bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200 flex flex-col max-h-[90vh]">
        <div className="p-5 px-6 border-b border-slate-100 flex items-center justify-between bg-slate-50 shrink-0">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Edit Profile</h3>
            <p className="text-xs text-slate-500">
              Update your public skills, hourly rate, and bio
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit profile modal"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-xl transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1.5">
              Profile Photo
            </label>
            <FileUpload
              folder="avatars"
              accept="image/jpeg,image/png,image/webp,image/gif"
              allowImages={true}
              allowVideos={false}
              maxSizeMB={10}
              variant="avatar"
              initialUrl={avatarUrl}
              fallbackInitial={name || user.name || 'U'}
              onUploadComplete={(url) => setAvatarUrl(url)}
              onClear={() => setAvatarUrl('')}
              onUploadStateChange={setIsUploadingAvatar}
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Thando Mzobe"
              className="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-800 block mb-1">
                Professional Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Full-Stack Developer"
                className="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-800 block mb-1">
                Hourly Rate (USD)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  $
                </span>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={hourlyRate}
                  onChange={(e) => setHourlyRate(e.target.value)}
                  placeholder="e.g. 45"
                  className="w-full pl-7 pr-10 py-2.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">
                  /hr
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-800 block mb-1">
                Location
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Johannesburg, South Africa"
                className="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-800 block mb-1">
                Experience
              </label>
              <input
                type="text"
                value={yearsOfExperience}
                onChange={(e) => setYearsOfExperience(e.target.value)}
                placeholder="e.g. 2+ years"
                className="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1">
              Availability
            </label>
            <select
              value={availability}
              onChange={(e) => setAvailability(e.target.value)}
              className="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            >
              <option value="Available Now">Available Now</option>
              <option value="Open to Part-Time">Open to Part-Time</option>
              <option value="Booked Until Next Month">Booked Until Next Month</option>
              <option value="Not Available">Not Available</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1">
              Bio
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell clients about your background, skills, and what services you provide..."
              className="w-full p-2.5 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-800 block mb-1">
              Skills
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={handleSkillKeyDown}
                placeholder="Add a skill and press Enter (e.g. React, Solar PV)"
                className="flex-1 p-2.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
              <button
                type="button"
                onClick={handleAddSkill}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            {skills.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-900 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg"
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill(skill)}
                      className="text-emerald-700 hover:text-rose-600 cursor-pointer"
                      aria-label={`Remove ${skill}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 mt-1.5">
                No skills added yet. Add skills so clients can discover your profile.
              </p>
            )}
          </div>

          <div className="pt-2 flex items-center gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || isUploadingAvatar}
              className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl shadow-md cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Save Profile</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditProfileModal;
