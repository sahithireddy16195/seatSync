import React, { useState } from 'react';
import { AlertTriangle, PhoneCall, Share2, ShieldAlert, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface SafetySosModalProps {
  open: boolean;
  onClose: () => void;
  rideSummary?: string;
  reportedUserId?: string;
  reportedUserName?: string;
  rideId?: string;
}

export function SafetySosModal({
  open,
  onClose,
  rideSummary,
  reportedUserId,
  reportedUserName,
  rideId,
}: SafetySosModalProps) {
  const { user, apiFetch } = useAuth();
  const [tab, setTab] = useState<'sos' | 'report'>(reportedUserId ? 'report' : 'sos');
  const [copiedShare, setCopiedShare] = useState(false);
  const [category, setCategory] = useState<'behavior' | 'safety' | 'no_show' | 'pricing_dispute' | 'other'>('safety');
  const [description, setDescription] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const shareText = [
    'SeatSync Trip Safety Share',
    user ? `Participant: ${user.fullName}` : '',
    rideSummary ? `Trip: ${rideSummary}` : '',
    user?.emergencyContactName ? `Emergency Contact: ${user.emergencyContactName} (${user.emergencyContactPhone})` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 3000);
    } catch {
      setCopiedShare(true);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportedUserId) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          reportedUserId,
          rideId,
          category,
          description,
          alsoBlock,
        }),
      });
      setFeedback('Your safety report has been submitted to SeatSync administrators.');
      setDescription('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="safety-modal-title"
    >
      <div className="bg-white rounded-xl border border-stone-200 max-w-lg w-full overflow-hidden shadow-lg text-stone-900">
        <div className="px-5 py-4 bg-white border-b border-stone-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#0F766E]" />
            <h2 id="safety-modal-title" className="font-display text-base font-bold text-stone-900">
              Trip Safety &amp; Reporting Center
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close safety modal"
            onClick={onClose}
            className="p-1 rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pt-3 flex gap-2 border-b border-stone-200">
          <button
            type="button"
            onClick={() => setTab('sos')}
            className={`px-3 py-2 text-sm font-semibold border-b-2 cursor-pointer ${
              tab === 'sos' ? 'border-red-600 text-red-700' : 'border-transparent text-stone-600'
            }`}
          >
            Emergency SOS &amp; Share
          </button>
          {reportedUserId && (
            <button
              type="button"
              onClick={() => setTab('report')}
              className={`px-3 py-2 text-sm font-semibold border-b-2 cursor-pointer ${
                tab === 'report' ? 'border-[#0F766E] text-[#0F766E]' : 'border-transparent text-stone-600'
              }`}
            >
              Report {reportedUserName || 'User'}
            </button>
          )}
        </div>

        <div className="p-5">
          {tab === 'sos' ? (
            <div className="space-y-4">
              <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-900 space-y-1.5">
                <div className="font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  Emergency SOS Notice
                </div>
                <p className="text-xs leading-relaxed">
                  In this prototype environment, the SOS interface prepares your trip summary and emergency contact
                  details, and does <strong>not</strong> automatically dial police or emergency services unless a live
                  telecom integration is configured. In an active emergency, please dial local emergency services
                  (112 / 100 / 911) immediately.
                </p>
              </div>

              <div className="rounded-lg border border-stone-200 bg-[#FAFAF9] p-4 space-y-2 text-sm">
                <div className="font-bold text-stone-900">Your Emergency Contact on File</div>
                {user?.emergencyContactName ? (
                  <div className="flex items-center justify-between text-stone-700">
                    <span>{user.emergencyContactName}</span>
                    <span className="font-mono font-medium inline-flex items-center gap-1.5">
                      <PhoneCall className="w-3.5 h-3.5 text-[#0F766E]" />
                      {user.emergencyContactPhone}
                    </span>
                  </div>
                ) : (
                  <p className="text-xs text-stone-500">
                    No emergency contact saved yet. Add one in your Profile Settings so it appears here during trips.
                  </p>
                )}
              </div>

              {rideSummary && (
                <div className="rounded-lg border border-stone-200 p-3.5 text-xs text-stone-700 whitespace-pre-line">
                  {shareText}
                </div>
              )}

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={handleCopyShare}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg cursor-pointer transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                  {copiedShare ? 'Trip Details Copied' : 'Copy Trip Details to Share'}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitReport} className="space-y-4">
              {feedback && (
                <div className="rounded-lg bg-[#ECFDF5] border border-[#0F766E]/30 p-3 text-sm text-stone-900">
                  {feedback}
                </div>
              )}
              {error && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-800">
                  {error}
                </div>
              )}
              <div>
                <label htmlFor="report-category" className="block text-sm font-semibold text-stone-800 mb-1">
                  Incident Category
                </label>
                <select
                  id="report-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as typeof category)}
                  className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm bg-white"
                >
                  <option value="safety">Safety Concern</option>
                  <option value="behavior">Inappropriate Behaviour</option>
                  <option value="no_show">No-Show / Reliability Issue</option>
                  <option value="pricing_dispute">Cost-Sharing Dispute</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="report-desc" className="block text-sm font-semibold text-stone-800 mb-1">
                  Details
                </label>
                <textarea
                  id="report-desc"
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe what happened clearly so administrators can review..."
                  className="w-full rounded-lg border border-stone-300 focus:border-[#0F766E] focus:outline-none px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoBlock}
                  onChange={(e) => setAlsoBlock(e.target.checked)}
                  className="rounded border-stone-300"
                />
                Also block this user from future ride matches
              </label>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-stone-700 border border-stone-300 hover:bg-stone-50 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
