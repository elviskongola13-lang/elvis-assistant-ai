import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Crown,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from './AuthProvider';
import { verifyProUpgrade } from '../utils/api';

interface UpgradeModalProps {
  open: boolean;
  onClose: () => void;
}

export function UpgradeModal({ open, onClose }: UpgradeModalProps) {
  const { user, account, serverClock, getIdToken, signInWithGoogle, signingIn } = useAuth();
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (!open) return null;

  const isPro = account.plan === 'pro';

  const handleUpgradeClick = async () => {
    setNotice(null);
    if (!user) {
      await signInWithGoogle();
      return;
    }
    const token = await getIdToken();
    if (!token) {
      setNotice('Please sign in again to verify your account before upgrading.');
      return;
    }
    setChecking(true);
    try {
      const result = await verifyProUpgrade(token);
      setNotice(result.message);
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : 'Could not reach the payment verification service. Pro was not activated.',
      );
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-modal-title"
    >
      <div
        className="w-full max-w-xl rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shrink-0">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="upgrade-modal-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-white leading-tight"
              >
                ELVIS AI Plans
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Daily credits reset at midnight Tanzania time (EAT)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close plans dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Free plan */}
            <div
              className={`p-4 rounded-2xl border space-y-3 ${
                !isPro
                  ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-500/10'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#080D1A]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Free
                </span>
                {!isPro && (
                  <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    Current
                  </span>
                )}
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {serverClock.freeDailyLimit}{' '}
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                  images / day
                </span>
              </p>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span>Full AI text chat (English &amp; Kiswahili)</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span>Auto-resets at 00:00 EAT daily</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span>0 credits deducted on failed images</span>
                </li>
              </ul>
            </div>

            {/* Pro plan */}
            <div
              className={`p-4 rounded-2xl border space-y-3 ${
                isPro
                  ? 'border-violet-500 bg-violet-50/60 dark:bg-violet-500/10'
                  : 'border-violet-300 dark:border-violet-500/40 bg-gradient-to-br from-violet-500/5 to-indigo-500/5'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Pro
                </span>
                {isPro && (
                  <span className="text-xs font-semibold text-violet-600 dark:text-violet-400">
                    Active
                  </span>
                )}
              </div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {serverClock.proDailyLimit}{' '}
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                  images / day
                </span>
              </p>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 text-violet-500 shrink-0 mt-0.5" />
                  <span>Higher daily image generation limit</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 text-violet-500 shrink-0 mt-0.5" />
                  <span>Pro membership status across devices</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 text-violet-500 shrink-0 mt-0.5" />
                  <span>Priority access after verified payment</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800/60 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              Security guarantee: Pro membership is activated only after server-verified payment confirmation. Failed image generations never deduct credits.
            </span>
          </div>

          {notice && (
            <div
              role="status"
              className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-100 leading-relaxed"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>{notice}</span>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Close
            </button>
            {!isPro && (
              <button
                type="button"
                onClick={() => {
                  void handleUpgradeClick();
                }}
                disabled={checking || signingIn}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 hover:from-violet-500 hover:via-indigo-500 hover:to-blue-500 disabled:opacity-50 text-white text-sm font-semibold shadow-md shadow-indigo-500/20 transition-all"
              >
                {checking || signingIn ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Checking payment...</span>
                  </>
                ) : (
                  <>
                    <Crown className="h-4 w-4" />
                    <span>{user ? 'Verify & Upgrade to Pro' : 'Sign in to Upgrade'}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
