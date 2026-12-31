import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Crown,
  Download,
  Image as ImageIcon,
  Loader2,
  LogIn,
  MessageSquare,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from './AuthProvider';
import { generateImages } from '../utils/api';
import { formatCountdown } from '../utils/credits';
import { createId, formatRelativeTime } from '../utils/storage';
import type { ApiStatus, GeneratedImageItem, ImageAspectRatio } from '../types';

interface ImagesViewProps {
  images: GeneratedImageItem[];
  onAddImages: (items: GeneratedImageItem[]) => void;
  onDeleteImage: (id: string) => void;
  apiStatus: ApiStatus | null;
  onOpenSettings: () => void;
  onOpenChat: () => void;
  onOpenUpgrade: () => void;
}

const ASPECT_RATIOS: Array<{ value: ImageAspectRatio; label: string }> = [
  { value: '1:1', label: 'Square 1:1' },
  { value: '16:9', label: 'Wide 16:9' },
  { value: '9:16', label: 'Mobile 9:16' },
  { value: '4:3', label: 'Classic 4:3' },
  { value: '3:4', label: 'Portrait 3:4' },
];

const COUNTS = [1, 2, 3, 4];

const PROMPT_IDEAS = [
  'A beautiful futuristic city at sunset.',
  'Modern glass library overlooking Dar es Salaam coastline at golden hour, architectural photography',
  'Peaceful Mount Kilimanjaro sunrise above morning mist, crisp editorial landscape photograph',
  'Minimalist electric sports car inside a dark navy studio with subtle blue rim lighting',
];

export function ImagesView({
  images,
  onAddImages,
  onDeleteImage,
  apiStatus,
  onOpenSettings,
  onOpenChat,
  onOpenUpgrade,
}: ImagesViewProps) {
  const {
    user,
    authReady,
    signingIn,
    authError,
    signInWithGoogle,
    getIdToken,
    account,
    serverClock,
    getAuthoritativeNowMs,
    refreshAccount,
    applyServerCredits,
    recordCharge,
  } = useAuth();

  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<ImageAspectRatio>('1:1');
  const [count] = useState(1);
  const [isGenerating, setIsGenerating] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorScope, setErrorScope] = useState<'provider_billing' | 'provider_quota' | 'app_credits' | 'upstream' | null>(null);
  const [partialNotice, setPartialNotice] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<GeneratedImageItem | null>(null);
  const [countdownText, setCountdownText] = useState(() =>
    formatCountdown(serverClock.nextResetMs - getAuthoritativeNowMs()),
  );

  // Sync cooldown reported by server API status
  useEffect(() => {
    const serverCooldown = apiStatus?.imageCooldownSeconds ?? 0;
    if (serverCooldown > 0) {
      setCooldownSeconds((prev) => Math.max(prev, Math.ceil(serverCooldown)));
    }
  }, [apiStatus?.imageCooldownSeconds]);

  // Live 45s Pollinations Classic rate-limit countdown
  const inCooldown = cooldownSeconds > 0;
  useEffect(() => {
    if (!inCooldown) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [inCooldown]);

  // Live countdown driven strictly by server-synced Tanzania midnight timestamp
  useEffect(() => {
    const update = () => {
      setCountdownText(formatCountdown(serverClock.nextResetMs - getAuthoritativeNowMs()));
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [serverClock.nextResetMs, getAuthoritativeNowMs]);

  useEffect(() => {
    if (!isGenerating) {
      setElapsedSeconds(0);
      return;
    }
    const start = Date.now();
    const interval = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - start) / 1000));
    }, 500);
    return () => clearInterval(interval);
  }, [isGenerating]);

  const creditsExhausted = Boolean(user) && account.remaining === 0;
  // Never link Generate Image to Gemini free-tier quota or lock it behind server cooldown.
  // Only disable HTML button while a request is actively running or when the 4/day Free Plan is exhausted.
  const generateDisabled = isGenerating || creditsExhausted;

  const runGeneration = async (
    targetPrompt: string,
    targetRatio: ImageAspectRatio,
    targetCount = 1,
  ) => {
    if (isGenerating) return;

    const trimmed = targetPrompt.trim();
    if (!trimmed) {
      setErrorScope('upstream');
      setErrorMessage('Please describe the image you want to create above, then tap Generate Image.');
      const inputEl = document.getElementById('image-prompt-input');
      if (inputEl instanceof HTMLTextAreaElement) {
        inputEl.focus();
      }
      return;
    }

    if (cooldownSeconds > 0) {
      setErrorScope('provider_quota');
      setErrorMessage(
        `Please wait ${cooldownSeconds}s before generating another image. Pollinations Classic allows 1 free image every 45 seconds.`,
      );
      return;
    }

    if (!user) {
      setErrorScope('upstream');
      setErrorMessage(
        'Please sign in with Google to generate images and track your 4 free daily credits (resets midnight Tanzania time).',
      );
      return;
    }

    if (account.loading) {
      setErrorScope('upstream');
      setErrorMessage('Your daily image credit balance is still syncing. Please try again in a moment.');
      return;
    }

    const safeCount = 1;
    if (account.remaining < safeCount) {
      setErrorScope('app_credits');
      setErrorMessage(
        'You have no image credits left today. Credits reset at midnight Tanzania time (EAT), or upgrade to Pro for higher limits.',
      );
      return;
    }

    const idToken = await getIdToken();
    if (!idToken) {
      setErrorScope('upstream');
      setErrorMessage('Your sign-in session expired. Please sign in again.');
      return;
    }

    setIsGenerating(true);
    setErrorMessage(null);
    setErrorScope(null);
    setPartialNotice(null);

    try {
      const result = await generateImages({
        prompt: trimmed,
        aspectRatio: targetRatio,
        count: Math.min(safeCount, targetCount),
        idToken,
      });

      // Only add image and deduct credit if a valid image was returned
      if (result.images.length === safeCount) {
        const created: GeneratedImageItem[] = result.images.map((img) => ({
          id: createId('img'),
          prompt: trimmed,
          url: img.url,
          aspectRatio: targetRatio,
          createdAt: Date.now(),
        }));
        onAddImages(created);

        setCooldownSeconds(Math.max(0, Math.ceil(result.cooldownSeconds ?? 45)));

        if (result.credits) {
          applyServerCredits(result.credits);
        }

        // Persist authoritative deduction + immutable audit entry in Firestore
        try {
          await recordCharge({
            creditsUsed: safeCount,
            aspectRatio: targetRatio,
            model: result.model || apiStatus?.imageModel || 'pollinations-classic',
          });
        } catch (chargeErr) {
          console.error('Could not persist credit charge to Firestore:', chargeErr);
        }
      } else {
        setErrorScope('upstream');
        setErrorMessage(
          'No valid image was returned, so your ELVIS AI daily credits were NOT used. Please try again.',
        );
      }
    } catch (err) {
      const typedErr = err as Error & {
        code?: string;
        errorScope?: 'provider_billing' | 'provider_quota' | 'app_credits' | 'upstream';
        retryAfterSeconds?: number;
        credits?: Parameters<typeof applyServerCredits>[0];
      };
      if (typedErr.credits) {
        applyServerCredits(typedErr.credits);
      }
      if (typedErr.retryAfterSeconds && typedErr.retryAfterSeconds > 0) {
        setCooldownSeconds(Math.ceil(typedErr.retryAfterSeconds));
      }
      setErrorScope(
        typedErr.errorScope ||
          (typedErr.code === 'CREDITS_EXHAUSTED'
            ? 'app_credits'
            : typedErr.code === 'PROVIDER_QUOTA_ZERO' || typedErr.code === 'PROVIDER_BILLING_REQUIRED'
              ? 'provider_billing'
              : typedErr.code === 'PROVIDER_RATE_LIMIT' ||
                  typedErr.code === 'PROVIDER_COOLDOWN' ||
                  typedErr.code === 'RATE_LIMIT_SINGLE_IMAGE'
                ? 'provider_quota'
                : 'upstream'),
      );
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not generate an image right now. Your ELVIS AI daily credits were NOT used.',
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerate = () => {
    void runGeneration(prompt, aspectRatio, 1);
  };

  const handleRegenerate = (item: GeneratedImageItem) => {
    if (!user || account.remaining < 1) {
      onOpenUpgrade();
      return;
    }
    if (cooldownSeconds > 0) {
      setErrorScope('provider_quota');
      setErrorMessage(
        `Please wait ${cooldownSeconds}s before regenerating. Pollinations Classic allows 1 free image every 45 seconds.`,
      );
      setPreviewImage(null);
      return;
    }
    setPrompt(item.prompt);
    setAspectRatio(item.aspectRatio);
    setPreviewImage(null);
    void runGeneration(item.prompt, item.aspectRatio, 1);
  };

  const handleDownload = (item: GeneratedImageItem) => {
    const link = document.createElement('a');
    link.href = item.url;
    const slug = item.prompt
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    const ext = item.url.startsWith('data:image/jpeg')
      ? 'jpg'
      : item.url.startsWith('data:image/webp')
        ? 'webp'
        : item.url.startsWith('data:image/gif')
          ? 'gif'
          : 'png';
    link.download = `elvis-ai-${slug || 'image'}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const progressPct = Math.min(92, Math.max(10, Math.round((elapsedSeconds / 18) * 85) + 10));
  const usedRatio =
    account.limit > 0 ? Math.min(100, Math.round((account.remaining / account.limit) * 100)) : 0;

  return (
    <div className="flex-1 overflow-y-auto elvis-scroll elvis-ambient-canvas">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8">
        {/* Heading */}
        <header className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Create Images
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl">
            Describe any scene, product, illustration, or poster to generate real AI images via Pollinations Classic (free tier: 1 image every 45 seconds, up to 4/day on Free Plan).
          </p>
        </header>

        {/* Account / Plan / Daily Credits Panel */}
        {authReady && !user ? (
          <section className="p-5 rounded-3xl bg-white dark:bg-[#0D1426] border border-indigo-200 dark:border-indigo-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Sign in to claim your 4 daily image credits
              </p>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Every registered Free account receives {serverClock.freeDailyLimit} successful image generations per day, automatically resetting at midnight Tanzania time (EAT). Failed generations never deduct credits.
              </p>
              {authError && (
                <p className="text-xs text-rose-600 dark:text-rose-400 pt-1">{authError}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                void signInWithGoogle();
              }}
              disabled={signingIn}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 hover:from-violet-500 hover:via-indigo-500 hover:to-blue-500 disabled:opacity-50 text-white text-sm font-semibold shadow-md shadow-indigo-500/20 whitespace-nowrap shrink-0"
            >
              {signingIn ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>
          </section>
        ) : (
          <section className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/80 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                    {account.plan === 'pro' && <Crown className="h-4 w-4 text-violet-500" />}
                    <span>{account.plan === 'pro' ? 'Pro Membership' : 'Free Plan'}</span>
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="text-sm font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                    {account.loading ? 'Syncing...' : `${account.remaining} / ${account.limit} credits left today`}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 tabular-nums">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>Resets in {countdownText} (midnight EAT · Africa/Dar_es_Salaam)</span>
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    void refreshAccount();
                  }}
                  disabled={account.loading}
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
                  aria-label="Refresh credit balance"
                  title="Refresh credits"
                >
                  <RefreshCw className={`h-4 w-4 ${account.loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={onOpenUpgrade}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <Crown className="h-3.5 w-3.5" />
                  <span>{account.plan === 'pro' ? 'Manage Plan' : 'Upgrade to Pro'}</span>
                </button>
              </div>
            </div>

            {/* Credit progress bar */}
            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  creditsExhausted
                    ? 'bg-rose-500'
                    : account.plan === 'pro'
                      ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500'
                      : 'bg-gradient-to-r from-indigo-500 to-blue-500'
                }`}
                style={{ width: `${usedRatio}%` }}
              />
            </div>

            {account.error && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{account.error}</p>
            )}
          </section>
        )}

        {/* Zero-credits exhausted banner */}
        {creditsExhausted && (
          <section
            role="status"
            className="p-5 rounded-3xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-sm text-amber-950 dark:text-amber-100 space-y-1">
                <p className="font-semibold">Daily image limit reached (0 credits remaining)</p>
                <p className="text-xs sm:text-sm leading-relaxed text-amber-900/90 dark:text-amber-200/90">
                  Your free credits automatically reset in <span className="font-mono font-semibold tabular-nums">{countdownText}</span> (midnight Tanzania time). Upgrade to Pro for {serverClock.proDailyLimit} images/day, or continue using AI text chat anytime.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={onOpenChat}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-100 text-xs font-semibold hover:bg-amber-100/70 dark:hover:bg-amber-900/40 transition-colors whitespace-nowrap"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Open AI Chat</span>
              </button>
              <button
                type="button"
                onClick={onOpenUpgrade}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Crown className="h-3.5 w-3.5" />
                <span>Upgrade to Pro</span>
              </button>
            </div>
          </section>
        )}

        {/* Pollinations Classic does not require GEMINI_API_KEY */}

        {/* Prompt Studio Card */}
        <section className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/80 space-y-5">
          <div>
            <label
              htmlFor="image-prompt-input"
              className="block text-sm font-semibold text-slate-900 dark:text-white mb-2"
            >
              Image description
            </label>
            <textarea
              id="image-prompt-input"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={4}
              placeholder="Describe the subject, setting, lighting, style, and mood..."
              className="w-full rounded-2xl px-4 py-3 text-[15px] leading-relaxed bg-slate-50 dark:bg-[#070C18] border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none resize-y"
            />
          </div>

          {/* Sample prompts */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Try a sample description
            </span>
            <div className="flex flex-wrap gap-2">
              {PROMPT_IDEAS.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => {
                    setPrompt(idea);
                    setErrorMessage(null);
                  }}
                  className="text-left text-xs px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/70 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 text-slate-700 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors max-w-full truncate min-h-[44px]"
                >
                  {idea}
                </button>
              ))}
            </div>
          </div>

          {/* Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-slate-200/80 dark:border-slate-800/70">
            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Aspect ratio
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ASPECT_RATIOS.map((ratio) => {
                  const active = aspectRatio === ratio.value;
                  return (
                    <button
                      key={ratio.value}
                      type="button"
                      onClick={() => setAspectRatio(ratio.value)}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {ratio.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Number of images (1 credit per image)
              </span>
              <div className="inline-flex items-center gap-1.5">
                {COUNTS.map((num) => {
                  const locked = num > 1;
                  const active = count === num;
                  return (
                    <button
                      key={num}
                      type="button"
                      disabled={locked}
                      title={locked ? 'Pollinations Classic allows 1 free image every 45 seconds' : 'Generate 1 image'}
                      aria-label={locked ? `${num} images unavailable on free 45s rate limit` : '1 image'}
                      className={`min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl text-xs font-semibold tabular-nums transition-colors ${
                        active
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800/80 text-slate-400 dark:text-slate-600 cursor-not-allowed opacity-55'
                      }`}
                    >
                      {num}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Free Pollinations Classic supports 1 image per 45 seconds.
              </p>
            </div>
          </div>

          {/* Generate CTA */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {apiStatus?.imageModelLabel || 'Pollinations Classic (Free)'} · {aspectRatio} · 1 credit on success · 1 img / 45s ·{' '}
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="underline underline-offset-2 hover:text-indigo-500 dark:hover:text-indigo-400 transition-colors"
                >
                  API status
                </button>
              </p>
              {inCooldown && (
                <p className="text-xs font-medium text-amber-600 dark:text-amber-400 tabular-nums flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>Pollinations free-tier cooldown: ready in {cooldownSeconds}s</span>
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generateDisabled}
              className="min-h-[48px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 hover:from-violet-500 hover:via-indigo-500 hover:to-blue-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-lg shadow-indigo-500/20 active:scale-[0.99] transition-all whitespace-nowrap tabular-nums"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <ImageIcon className="h-4 w-4" />
                  <span>Generate Image</span>
                </>
              )}
            </button>
          </div>

          {/* Partial notice */}
          {partialNotice && (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 text-xs sm:text-sm text-amber-900 dark:text-amber-100">
              {partialNotice}
            </div>
          )}

          {/* Error Display (explicitly separates provider billing/quota from ELVIS AI daily credits) */}
          {errorMessage && (
            <div
              role="alert"
              className={`p-4 rounded-2xl border flex items-start gap-3 animate-elvis-in ${
                errorScope === 'provider_billing' || errorScope === 'provider_quota' || !user
                  ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/60'
                  : 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-800/60'
              }`}
            >
              <AlertTriangle
                className={`h-5 w-5 shrink-0 mt-0.5 ${
                  errorScope === 'provider_billing' || errorScope === 'provider_quota' || !user
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              />
              <div
                className={`text-sm leading-relaxed space-y-2 flex-1 min-w-0 ${
                  errorScope === 'provider_billing' || errorScope === 'provider_quota' || !user
                    ? 'text-amber-950 dark:text-amber-100'
                    : 'text-rose-900 dark:text-rose-100'
                }`}
              >
                <p className="font-semibold">
                  {!user && prompt.trim().length > 0
                    ? 'Sign in required to track your 4 daily credits'
                    : errorScope === 'provider_billing'
                      ? 'Image provider billing / quota limit'
                      : errorScope === 'provider_quota'
                        ? 'Rate limit cooldown (1 image / 45s)'
                        : errorScope === 'app_credits'
                          ? 'ELVIS AI daily image credits reached'
                          : 'Unable to generate image'}
                </p>
                <p className="break-words">{errorMessage}</p>
                {(errorScope === 'provider_billing' || errorScope === 'provider_quota') && (
                  <p className="text-xs opacity-90 tabular-nums">
                    Your ELVIS AI daily credits remain intact: <strong>{account.remaining} / {account.limit} remaining today</strong>. AI text chat continues to work normally.
                  </p>
                )}
                {!user && (
                  <button
                    type="button"
                    onClick={() => {
                      void signInWithGoogle();
                    }}
                    disabled={signingIn}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white transition-colors min-h-[44px]"
                  >
                    {signingIn ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <LogIn className="h-3.5 w-3.5" />
                    )}
                    <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
                  </button>
                )}
                {prompt.trim().length > 0 && !creditsExhausted && user && errorScope !== 'provider_billing' && (
                  <button
                    type="button"
                    onClick={handleGenerate}
                    disabled={isGenerating}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white transition-colors min-h-[44px]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{inCooldown ? `Try again (${cooldownSeconds}s)` : 'Try again'}</span>
                  </button>
                )}
                {errorScope === 'provider_billing' && (
                  <button
                    type="button"
                    onClick={onOpenChat}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white transition-colors min-h-[44px]"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Continue in AI Chat</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Loading Progress & Shimmer Grid */}
        {isGenerating && (
          <section className="space-y-3" aria-live="polite">
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Generating image with Pollinations Classic...
              </span>
              <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                {elapsedSeconds}s elapsed
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-violet-500 via-indigo-500 to-blue-500 transition-all duration-500 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
              {Array.from({ length: count }).map((_, i) => (
                <div
                  key={i}
                  className="relative aspect-square overflow-hidden rounded-2xl bg-slate-200 dark:bg-slate-900 border border-slate-300/60 dark:border-slate-800 flex items-center justify-center"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/25 dark:via-indigo-400/15 to-transparent animate-elvis-shimmer" />
                  <ImageIcon className="h-7 w-7 text-slate-400 dark:text-slate-600" />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Gallery */}
        <section aria-labelledby="gallery-heading" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2
              id="gallery-heading"
              className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-white"
            >
              Your gallery
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {images.length} {images.length === 1 ? 'image' : 'images'}
            </span>
          </div>

          {images.length === 0 ? (
            <div className="p-10 rounded-3xl border border-dashed border-slate-300 dark:border-slate-700/80 text-center space-y-2">
              <ImageIcon className="h-8 w-8 mx-auto text-slate-400 dark:text-slate-500" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No generated images yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                Describe an image above and tap Generate Image. Your real AI creations will appear here with preview, regenerate, and download buttons.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {images.map((item) => (
                <article
                  key={item.id}
                  className="overflow-hidden rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/80 flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewImage(item)}
                    className="relative aspect-square w-full overflow-hidden bg-slate-900 block"
                    aria-label={`Preview image: ${item.prompt}`}
                  >
                    <img
                      src={item.url}
                      alt={item.prompt}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-200"
                    />
                  </button>
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-sm text-slate-800 dark:text-slate-200 line-clamp-2 leading-snug">
                        {item.prompt}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {item.aspectRatio} · {formatRelativeTime(item.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDownload(item)}
                        className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-800 dark:text-slate-200 text-xs font-medium transition-colors"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRegenerate(item)}
                        disabled={isGenerating || creditsExhausted}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-violet-600 hover:text-white disabled:opacity-45 text-slate-700 dark:text-slate-200 transition-colors"
                        aria-label="Regenerate image"
                        title={
                          inCooldown
                            ? `Pollinations cooldown: ${cooldownSeconds}s remaining`
                            : 'Regenerate this image (1 credit on success)'
                        }
                      >
                        <RefreshCw className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteImage(item.id)}
                        className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                        aria-label="Delete image"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Preview Modal */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
        >
          <div
            className="max-w-3xl w-full rounded-3xl overflow-hidden bg-[#0D1426] border border-slate-700/80 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
              <p className="text-xs text-slate-400 tabular-nums">
                {previewImage.aspectRatio} · {formatRelativeTime(previewImage.createdAt)}
              </p>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Close preview"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center max-h-[65vh] overflow-hidden">
              <img
                src={previewImage.url}
                alt={previewImage.prompt}
                referrerPolicy="no-referrer"
                className="max-h-[65vh] w-auto object-contain"
              />
            </div>
            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-slate-200 leading-relaxed">{previewImage.prompt}</p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleRegenerate(previewImage)}
                  disabled={isGenerating || creditsExhausted}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium disabled:opacity-45 tabular-nums"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>{inCooldown ? `Regenerate (${cooldownSeconds}s)` : 'Regenerate'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(previewImage)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
                >
                  <Download className="h-4 w-4" />
                  <span>Download</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
