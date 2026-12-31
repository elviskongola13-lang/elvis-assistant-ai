import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Moon,
  Sun,
  RefreshCw,
  Trash2,
  Info,
  ArrowRight,
  Cpu,
  Clock,
  Crown,
  LogIn,
  LogOut,
  Mic,
  Volume2,
  Square,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from './AuthProvider';
import { formatCountdown } from '../utils/credits';
import {
  diagnoseVoiceEnvironment,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  pickBestVoice,
  probeMicrophoneAccess,
  type VoiceDiagnosticReport,
} from '../utils/voice';
import type {
  ApiStatus,
  LanguagePreference,
  ThemeMode,
  VoiceLanguagePreference,
  VoiceSettings,
} from '../types';

interface SettingsViewProps {
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  language: LanguagePreference;
  onLanguageChange: (lang: LanguagePreference) => void;
  voiceSettings: VoiceSettings;
  onVoiceSettingsChange: (next: VoiceSettings) => void;
  conversationCount: number;
  imageCount: number;
  onClearHistory: () => void;
  onClearImages: () => void;
  apiStatus: ApiStatus | null;
  statusLoading: boolean;
  onRefreshStatus: () => void;
  onOpenAbout: () => void;
  onOpenUpgrade: () => void;
}

export function SettingsView({
  theme,
  onThemeChange,
  language,
  onLanguageChange,
  voiceSettings,
  onVoiceSettingsChange,
  conversationCount,
  imageCount,
  onClearHistory,
  onClearImages,
  apiStatus,
  statusLoading,
  onRefreshStatus,
  onOpenAbout,
  onOpenUpgrade,
}: SettingsViewProps) {
  const { user, signingIn, signInWithGoogle, signOutUser, account, serverClock, getAuthoritativeNowMs } =
    useAuth();
  const [confirmHistory, setConfirmHistory] = useState(false);
  const [confirmImages, setConfirmImages] = useState(false);
  const [clearedNotice, setClearedNotice] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [testingVoice, setTestingVoice] = useState(false);
  const [micCheck, setMicCheck] = useState<{
    checking: boolean;
    report: VoiceDiagnosticReport | null;
    result: string | null;
    ok: boolean | null;
  }>({ checking: false, report: null, result: null, ok: null });
  const [countdownText, setCountdownText] = useState(() =>
    formatCountdown(serverClock.nextResetMs - getAuthoritativeNowMs()),
  );

  const micSupported = isSpeechRecognitionSupported();
  const ttsSupported = isSpeechSynthesisSupported();

  useEffect(() => {
    let active = true;
    void diagnoseVoiceEnvironment().then((report) => {
      if (active) {
        setMicCheck((prev) => ({ ...prev, report }));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleCheckMic = async () => {
    setMicCheck((prev) => ({ ...prev, checking: true, result: null, ok: null }));
    const report = await diagnoseVoiceEnvironment();
    if (report.blockerMessage) {
      setMicCheck({ checking: false, report, result: report.blockerMessage, ok: false });
      return;
    }
    const probe = await probeMicrophoneAccess(report);
    const updatedReport = await diagnoseVoiceEnvironment();
    if (!probe.ok) {
      setMicCheck({
        checking: false,
        report: updatedReport,
        result: probe.error || 'Could not access the microphone.',
        ok: false,
      });
      return;
    }
    setMicCheck({
      checking: false,
      report: updatedReport,
      result: updatedReport.getUserMediaSupported
        ? 'Microphone access verified! SpeechRecognition is available and ready.'
        : 'SpeechRecognition is available (this browser does not expose getUserMedia).',
      ok: true,
    });
  };

  useEffect(() => {
    if (!ttsSupported) return;
    const syncVoices = () => setVoices(window.speechSynthesis.getVoices());
    syncVoices();
    window.speechSynthesis.addEventListener('voiceschanged', syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', syncVoices);
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    };
  }, [ttsSupported]);

  useEffect(() => {
    const tick = () => {
      setCountdownText(formatCountdown(serverClock.nextResetMs - getAuthoritativeNowMs()));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [serverClock.nextResetMs, getAuthoritativeNowMs]);

  const handleTestVoice = () => {
    if (!ttsSupported) return;
    if (testingVoice) {
      window.speechSynthesis.cancel();
      setTestingVoice(false);
      return;
    }
    window.speechSynthesis.cancel();
    const targetLang =
      voiceSettings.language === 'sw-TZ'
        ? 'sw-TZ'
        : voiceSettings.language === 'en-US'
          ? 'en-US'
          : language === 'sw'
            ? 'sw-TZ'
            : 'en-US';
    const picked = pickBestVoice(window.speechSynthesis.getVoices(), targetLang);
    const sample =
      targetLang === 'sw-TZ'
        ? 'Habari! Mimi ni ELVIS AI. Sauti yangu iko tayari kukusaidia.'
        : 'Hello! I am ELVIS AI. Voice responses are ready to assist you.';
    const u = new SpeechSynthesisUtterance(sample);
    u.lang = picked.voice?.lang || targetLang;
    if (picked.voice) u.voice = picked.voice;
    u.onstart = () => setTestingVoice(true);
    u.onend = () => setTestingVoice(false);
    u.onerror = () => setTestingVoice(false);
    setTestingVoice(true);
    window.speechSynthesis.speak(u);
  };

  const swVoiceCount = voices.filter((v) => v.lang.toLowerCase().startsWith('sw')).length;
  const enVoiceCount = voices.filter((v) => v.lang.toLowerCase().startsWith('en')).length;

  const showNotice = (text: string) => {
    setClearedNotice(text);
    setTimeout(() => setClearedNotice((curr) => (curr === text ? null : curr)), 2800);
  };

  return (
    <div className="flex-1 overflow-y-auto elvis-scroll elvis-ambient-canvas">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <header>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Personalize appearance, language defaults, local history, and review AI service status.
          </p>
        </header>

        {clearedNotice && (
          <div
            role="status"
            className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-sm text-emerald-900 dark:text-emerald-200 flex items-center gap-2.5 animate-elvis-in"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{clearedNotice}</span>
          </div>
        )}

        {/* Subscription & Daily Credits */}
        <section className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/80 space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Account &amp; subscription
              </h2>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                Free accounts get {serverClock.freeDailyLimit} image credits per day, resetting at midnight Tanzania time (EAT).
              </p>
            </div>
            {user ? (
              <button
                type="button"
                onClick={() => {
                  void signOutUser();
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-rose-500 hover:border-rose-300 dark:hover:border-rose-800 transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  void signInWithGoogle();
                }}
                disabled={signingIn}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800/80 border-t border-slate-200 dark:border-slate-800/80">
            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-sm text-slate-600 dark:text-slate-400">Current plan</span>
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                {account.plan === 'pro' && <Crown className="h-4 w-4 text-violet-500" />}
                <span>{account.plan === 'pro' ? 'Pro Membership' : 'Free Plan'}</span>
              </span>
            </div>

            {user && (
              <>
                <div className="py-3 flex items-center justify-between gap-4">
                  <span className="text-sm text-slate-600 dark:text-slate-400">Signed in as</span>
                  <span className="text-sm font-medium text-slate-900 dark:text-white truncate max-w-[220px]">
                    {user.email || user.displayName}
                  </span>
                </div>
                <div className="py-3 flex items-center justify-between gap-4">
                  <span className="text-sm text-slate-600 dark:text-slate-400">Image credits today</span>
                  <span className="text-sm font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                    {account.remaining} / {account.limit} remaining
                  </span>
                </div>
              </>
            )}

            <div className="py-3 flex items-center justify-between gap-4">
              <span className="text-sm text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <Clock className="h-4 w-4 shrink-0" />
                <span>Next reset (EAT)</span>
              </span>
              <span className="text-sm font-mono font-medium tabular-nums text-slate-900 dark:text-white">
                {countdownText}
              </span>
            </div>
          </div>

          <div className="pt-1 flex justify-end">
            <button
              type="button"
              onClick={onOpenUpgrade}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 hover:from-violet-500 hover:via-indigo-500 hover:to-blue-500 text-white text-xs sm:text-sm font-semibold transition-all"
            >
              <Crown className="h-4 w-4" />
              <span>{account.plan === 'pro' ? 'View Pro Membership' : 'Compare Plans & Upgrade'}</span>
            </button>
          </div>
        </section>

        {/* Appearance */}
        <section className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/80 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Appearance
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Switch between dark mode and light mode anytime.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3" role="group" aria-label="Theme mode">
            <button
              type="button"
              onClick={() => onThemeChange('dark')}
              className={`min-h-[52px] flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl border text-sm font-medium transition-all ${
                theme === 'dark'
                  ? 'bg-indigo-600 border-indigo-600 text-white shadow-md shadow-indigo-500/20'
                  : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
              }`}
              aria-pressed={theme === 'dark'}
            >
              <Moon className="h-4 w-4" />
              <span>Dark mode</span>
            </button>

            <button
              type="button"
              onClick={() => onThemeChange('light')}
              className={`min-h-[52px] flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl border text-sm font-medium transition-all ${
                theme === 'light'
                  ? 'bg-indigo-600 border-indigo-600 text-white shadow-md shadow-indigo-500/20'
                  : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
              }`}
              aria-pressed={theme === 'light'}
            >
              <Sun className="h-4 w-4" />
              <span>Light mode</span>
            </button>
          </div>
        </section>

        {/* Language */}
        <section className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/80 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Preferred chat language
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              ELVIS AI automatically matches your language or follows your default preference.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: 'auto', label: 'Auto detect' },
                { value: 'en', label: 'English' },
                { value: 'sw', label: 'Kiswahili' },
              ] as Array<{ value: LanguagePreference; label: string }>
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onLanguageChange(opt.value)}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                  language === opt.value
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-700 dark:bg-indigo-500/15 dark:border-indigo-400 dark:text-indigo-200'
                    : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        {/* Voice Assistant Settings */}
        <section className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/80 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Mic className="h-4 w-4 text-indigo-500 shrink-0" />
              <span>Voice settings</span>
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Control microphone voice input and spoken AI answers using your device&apos;s built-in Web Speech API (no extra paid API required).
            </p>
          </div>

          {/* Auto Speak toggle */}
          <div className="flex items-center justify-between gap-4 py-3 border-t border-b border-slate-200/80 dark:border-slate-800/80">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Auto Speak
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Automatically read each new ELVIS AI response aloud when it finishes.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={voiceSettings.autoSpeak}
              aria-label="Toggle Auto Speak"
              onClick={() =>
                onVoiceSettingsChange({
                  ...voiceSettings,
                  autoSpeak: !voiceSettings.autoSpeak,
                })
              }
              className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold transition-colors shrink-0 border ${
                voiceSettings.autoSpeak
                  ? 'bg-indigo-600 border-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {voiceSettings.autoSpeak ? 'ON' : 'OFF'}
            </button>
          </div>

          {/* Voice Language selector */}
          <div className="space-y-2.5">
            <span className="block text-sm font-medium text-slate-900 dark:text-white">
              Voice language
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="group" aria-label="Voice language">
              {(
                [
                  { value: 'auto', label: 'Automatic' },
                  { value: 'sw-TZ', label: 'Kiswahili (sw-TZ)' },
                  { value: 'en-US', label: 'English (en-US)' },
                ] as Array<{ value: VoiceLanguagePreference; label: string }>
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    onVoiceSettingsChange({
                      ...voiceSettings,
                      language: opt.value,
                    })
                  }
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                    voiceSettings.language === opt.value
                      ? 'bg-indigo-50 border-indigo-500 text-indigo-700 dark:bg-indigo-500/15 dark:border-indigo-400 dark:text-indigo-200'
                      : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Browser support, mic diagnostics & test voice */}
          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
                <p className="text-slate-500 dark:text-slate-400">HTTPS context</p>
                <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  {micCheck.report ? (micCheck.report.secureContext ? 'Secure' : 'Insecure') : 'Checking...'}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
                <p className="text-slate-500 dark:text-slate-400">Frame mode</p>
                <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  {micCheck.report ? (micCheck.report.inIframe ? 'Embedded iframe' : 'Standalone tab') : 'Checking...'}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
                <p className="text-slate-500 dark:text-slate-400">Mic policy</p>
                <p className="font-semibold text-slate-900 dark:text-white mt-0.5">
                  {micCheck.report
                    ? micCheck.report.policyAllowsMic === true
                      ? 'Allowed'
                      : micCheck.report.policyAllowsMic === false
                        ? 'Blocked'
                        : 'Browser-managed'
                    : 'Checking...'}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
                <p className="text-slate-500 dark:text-slate-400">Permission</p>
                <p className="font-semibold text-slate-900 dark:text-white mt-0.5 capitalize">
                  {micCheck.report ? micCheck.report.permissionState : 'Checking...'}
                </p>
              </div>
            </div>

            {micCheck.result && (
              <div
                role="status"
                className={`p-3 rounded-xl border text-xs leading-relaxed flex flex-col gap-2 ${
                  micCheck.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-100'
                    : 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-100'
                }`}
              >
                <p>{micCheck.result}</p>
                {!micCheck.ok && micCheck.report?.suggestStandalone && typeof window !== 'undefined' && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold min-h-[36px]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open in Chrome tab</span>
                  </a>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed tabular-nums">
                SpeechRecognition: <strong>{micSupported ? 'Available' : 'Unavailable'}</strong> · getUserMedia:{' '}
                <strong>{micCheck.report?.getUserMediaSupported ? 'Available' : 'Unavailable'}</strong> · Speech output:{' '}
                <strong>{ttsSupported ? 'Available' : 'Unavailable'}</strong>
                {ttsSupported && voices.length > 0
                  ? ` (${swVoiceCount} Kiswahili, ${enVoiceCount} English voices)`
                  : ''}
              </p>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    void handleCheckMic();
                  }}
                  disabled={micCheck.checking}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 transition-colors whitespace-nowrap"
                >
                  <Mic className={`h-4 w-4 text-indigo-500 ${micCheck.checking ? 'animate-pulse' : ''}`} />
                  <span>{micCheck.checking ? 'Checking...' : 'Check mic'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleTestVoice}
                  disabled={!ttsSupported}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 transition-colors whitespace-nowrap"
                >
                  {testingVoice ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current text-rose-500" />
                      <span>Stop test</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-4 w-4 text-indigo-500" />
                      <span>Test voice</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* API Configuration Status */}
        <section className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/80 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                API configuration status
              </h2>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                Server-side status only. Secret API keys stay on the server and are never exposed in the browser.
              </p>
            </div>
            <button
              type="button"
              onClick={onRefreshStatus}
              disabled={statusLoading}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors shrink-0"
              aria-label="Refresh API status"
            >
              <RefreshCw className={`h-4 w-4 ${statusLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800/80 border-t border-slate-200 dark:border-slate-800/80 pt-1">
            <div className="py-3.5 flex items-center justify-between gap-4">
              <span className="text-sm text-slate-600 dark:text-slate-400">Server API key</span>
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 dark:text-white">
                {apiStatus?.configured ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span>Configured</span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="h-4 w-4 text-amber-500 shrink-0" />
                    <span>Not detected</span>
                  </>
                )}
              </span>
            </div>

            <div className="py-3.5 flex items-center justify-between gap-4">
              <span className="text-sm text-slate-600 dark:text-slate-400">Chat model</span>
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 dark:text-white">
                <Cpu className="h-4 w-4 text-indigo-500 shrink-0" />
                <span>{apiStatus?.textModelLabel || 'Gemini 3.5 Flash Lite'}</span>
              </span>
            </div>

            <div className="py-3.5 flex items-center justify-between gap-4">
              <span className="text-sm text-slate-600 dark:text-slate-400">Image generation</span>
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300 text-right">
                {apiStatus?.imageEnabled
                  ? `${apiStatus.imageModelLabel || 'Pollinations Classic (Free)'} · 1 / 45s`
                  : 'Pollinations Classic (Free · 1 / 45s)'}
              </span>
            </div>
          </div>

          {apiStatus && (
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
              {apiStatus.configured
                ? 'GEMINI_API_KEY powers AI chat (manage it in AI Studio under Settings > Secrets). Images use the free Pollinations Classic endpoint.'
                : 'To connect AI chat, open Settings > Secrets in AI Studio and set GEMINI_API_KEY, then tap refresh above. Images use the free Pollinations Classic endpoint.'}
            </p>
          )}
        </section>

        {/* Data & History */}
        <section className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/80 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Storage &amp; privacy
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Conversations and saved gallery items are stored locally in your browser.
            </p>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800/80 border-t border-slate-200 dark:border-slate-800/80">
            <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  Chat history
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {conversationCount} saved {conversationCount === 1 ? 'conversation' : 'conversations'}
                </p>
              </div>

              {confirmHistory ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmHistory(false)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearHistory();
                      setConfirmHistory(false);
                      showNotice('Chat history cleared.');
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white"
                  >
                    Confirm delete
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={conversationCount === 0}
                  onClick={() => setConfirmHistory(true)}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-300 dark:hover:border-rose-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Clear chat history</span>
                </button>
              )}
            </div>

            <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  Image gallery
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {imageCount} saved {imageCount === 1 ? 'image' : 'images'}
                </p>
              </div>

              {confirmImages ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmImages(false)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearImages();
                      setConfirmImages(false);
                      showNotice('Saved image gallery cleared.');
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white"
                  >
                    Confirm delete
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={imageCount === 0}
                  onClick={() => setConfirmImages(true)}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-300 dark:hover:border-rose-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Clear gallery</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* About link card */}
        <button
          type="button"
          onClick={onOpenAbout}
          className="w-full p-5 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/80 hover:border-indigo-400/60 dark:hover:border-indigo-500/50 flex items-center justify-between gap-4 text-left transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Info className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
                About ELVIS AI
              </p>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Learn more about capabilities, languages, and how ELVIS AI works.
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
        </button>
      </div>
    </div>
  );
}
