import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Plus,
  Send,
  Square,
  Trash2,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { ElvisLogo } from './ElvisLogo';
import { MarkdownMessage } from './MarkdownMessage';
import {
  detectSpeechLang,
  diagnoseVoiceEnvironment,
  formatRecognitionError,
  getSpeechRecognitionConstructor,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  pickBestVoice,
  probeMicrophoneAccess,
  resolveRecognitionLang,
  stripMarkdownForSpeech,
  type RecognitionErrorContext,
  type SpeechRecognitionLike,
} from '../utils/voice';
import type { ApiStatus, ChatMessage, LanguagePreference, VoiceSettings } from '../types';

interface ChatViewProps {
  messages: ChatMessage[];
  isGenerating: boolean;
  language: LanguagePreference;
  onLanguageChange: (lang: LanguagePreference) => void;
  voiceSettings: VoiceSettings;
  useSearch: boolean;
  onUseSearchChange: (enabled: boolean) => void;
  apiStatus: ApiStatus | null;
  onSendMessage: (text: string) => void;
  onStopGenerating: () => void;
  onNewChat: () => void;
  onClearConversation: () => void;
  onOpenSettings: () => void;
}

const STARTER_PROMPTS = [
  'Explain photosynthesis in simple terms for a secondary school student.',
  'Andika ujumbe mzuri wa kumpongeza rafiki aliyefaulu mtihani.',
  'Write a responsive HTML + CSS navbar with mobile menu code.',
  'Solve: If 2x + 5 = 19, what is the value of 3x - 4?',
];

const LANGUAGE_OPTIONS: Array<{ value: LanguagePreference; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'en', label: 'English' },
  { value: 'sw', label: 'Kiswahili' },
];

export function ChatView({
  messages,
  isGenerating,
  language,
  onLanguageChange,
  voiceSettings,
  useSearch,
  onUseSearchChange,
  apiStatus,
  onSendMessage,
  onStopGenerating,
  onNewChat,
  onClearConversation,
  onOpenSettings,
}: ChatViewProps) {
  const [input, setInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  // Voice input (Web Speech Recognition) state
  const [isListening, setIsListening] = useState(false);
  const [isRequestingMic, setIsRequestingMic] = useState(false);
  const [listeningLang, setListeningLang] = useState<'sw-TZ' | 'en-US'>(() =>
    resolveRecognitionLang(voiceSettings.language, language),
  );
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [voiceSuggestStandalone, setVoiceSuggestStandalone] = useState(false);

  // Voice output (Speech Synthesis) state
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [speechState, setSpeechState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [speakingLang, setSpeakingLang] = useState<'sw-TZ' | 'en-US' | null>(null);
  const [voiceFallbackNote, setVoiceFallbackNote] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const inputBaseRef = useRef('');
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const spokenAutoIdsRef = useRef<Set<string>>(new Set());
  const prevGeneratingRef = useRef(isGenerating);
  const recognitionSupported = isSpeechRecognitionSupported();
  const synthesisSupported = isSpeechSynthesisSupported();

  // Keep loaded device voices fresh (Android Chrome populates voices asynchronously)
  useEffect(() => {
    if (!synthesisSupported) return;
    const loadVoices = () => {
      setVoices(window.speechSynthesis.getVoices());
    };
    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, [synthesisSupported]);

  // Seed existing assistant messages on mount so historical replies are never auto-spoken
  useEffect(() => {
    for (const m of messages) {
      if (m.role === 'assistant' && m.content.trim().length > 0) {
        spokenAutoIdsRef.current.add(m.id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopSpeaking = useCallback(() => {
    if (synthesisSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors on browsers with idle queue
      }
    }
    utteranceRef.current = null;
    setSpeakingId(null);
    setSpeechState('idle');
    setSpeakingLang(null);
    setVoiceFallbackNote(null);
  }, [synthesisSupported]);

  const stopListening = useCallback(() => {
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        try {
          rec.abort();
        } catch {
          // Ignore teardown errors
        }
      }
    }
    setIsListening(false);
    setInterimTranscript('');
  }, []);

  // Clean up mic and speech synthesis on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }
      if (isSpeechSynthesisSupported()) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  const speakMessage = useCallback(
    (msgId: string, rawText: string) => {
      if (!synthesisSupported) {
        setVoiceNotice(
          'Text-to-speech is not supported in this browser. Normal text chat still works normally.',
        );
        return;
      }

      const cleaned = stripMarkdownForSpeech(rawText);
      if (!cleaned) {
        setVoiceNotice('There is no readable text in this response to speak.');
        return;
      }

      // If resuming the currently paused message, simply resume instead of restarting
      if (speakingId === msgId && speechState === 'paused') {
        try {
          window.speechSynthesis.resume();
          setSpeechState('playing');
          return;
        } catch {
          // Fall through to restart cleanly
        }
      }

      stopSpeaking();
      setVoiceNotice(null);

      const targetLang = detectSpeechLang(cleaned, voiceSettings.language, language);
      const currentVoices = window.speechSynthesis.getVoices().length > 0
        ? window.speechSynthesis.getVoices()
        : voices;
      const picked = pickBestVoice(currentVoices, targetLang);

      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang = picked.voice?.lang || targetLang;
      if (picked.voice) {
        utterance.voice = picked.voice;
      }
      utterance.rate = 0.98;
      utterance.pitch = 1;

      if (targetLang === 'sw-TZ' && !picked.exactLangMatch) {
        setVoiceFallbackNote(
          'No dedicated Kiswahili voice is installed on this device; reading with the default browser voice.',
        );
      } else {
        setVoiceFallbackNote(null);
      }

      utterance.onstart = () => {
        if (utteranceRef.current === utterance) {
          setSpeakingId(msgId);
          setSpeechState('playing');
          setSpeakingLang(targetLang);
        }
      };
      utterance.onpause = () => {
        if (utteranceRef.current === utterance) {
          setSpeechState('paused');
        }
      };
      utterance.onresume = () => {
        if (utteranceRef.current === utterance) {
          setSpeechState('playing');
        }
      };
      utterance.onend = () => {
        if (utteranceRef.current === utterance) {
          utteranceRef.current = null;
          setSpeakingId(null);
          setSpeechState('idle');
          setSpeakingLang(null);
          setVoiceFallbackNote(null);
        }
      };
      utterance.onerror = (evt) => {
        if (utteranceRef.current === utterance) {
          utteranceRef.current = null;
          setSpeakingId(null);
          setSpeechState('idle');
          setSpeakingLang(null);
          setVoiceFallbackNote(null);
          if (evt.error !== 'interrupted' && evt.error !== 'canceled') {
            setVoiceNotice('Could not read that response aloud on this device.');
          }
        }
      };

      utteranceRef.current = utterance;
      setSpeakingId(msgId);
      setSpeechState('playing');
      setSpeakingLang(targetLang);

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        stopSpeaking();
        setVoiceNotice('Could not start voice playback on this device.');
      }
    },
    [language, speechState, speakingId, stopSpeaking, synthesisSupported, voiceSettings.language, voices],
  );

  const pauseSpeaking = useCallback(() => {
    if (!synthesisSupported) return;
    try {
      window.speechSynthesis.pause();
      setSpeechState('paused');
    } catch {
      // Ignore pause errors
    }
  }, [synthesisSupported]);

  // Auto Speak strictly for newly completed assistant replies when Auto Speak is ON
  useEffect(() => {
    const justFinished = prevGeneratingRef.current && !isGenerating;
    prevGeneratingRef.current = isGenerating;

    if (!justFinished || !voiceSettings.autoSpeak || !synthesisSupported) return;
    const last = messages[messages.length - 1];
    if (
      last &&
      last.role === 'assistant' &&
      !last.error &&
      !last.stopped &&
      last.content.trim().length > 0 &&
      !spokenAutoIdsRef.current.has(last.id)
    ) {
      spokenAutoIdsRef.current.add(last.id);
      speakMessage(last.id, last.content);
    }
  }, [isGenerating, messages, speakMessage, synthesisSupported, voiceSettings.autoSpeak]);

  const startListening = useCallback(
    async (overrideLang?: 'sw-TZ' | 'en-US') => {
      if (isRequestingMic) return;

      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }

      stopSpeaking();
      setVoiceNotice(null);
      setVoiceSuggestStandalone(false);
      setInterimTranscript('');
      setIsRequestingMic(true);

      let env;
      try {
        env = await diagnoseVoiceEnvironment();
      } catch {
        setIsRequestingMic(false);
        setVoiceNotice('Could not check microphone capabilities in this browser.');
        return;
      }

      if (env.blockerMessage) {
        setIsRequestingMic(false);
        setVoiceNotice(env.blockerMessage);
        setVoiceSuggestStandalone(env.suggestStandalone);
        return;
      }

      let getUserMediaVerified = env.permissionState === 'granted';
      if (env.getUserMediaSupported && env.permissionState !== 'granted') {
        const probe = await probeMicrophoneAccess(env);
        if (!probe.ok) {
          setIsRequestingMic(false);
          setVoiceNotice(probe.error || 'Could not access the microphone.');
          setVoiceSuggestStandalone(Boolean(probe.suggestStandalone));
          return;
        }
        getUserMediaVerified = true;
      }

      const Ctor = getSpeechRecognitionConstructor();
      if (!Ctor) {
        setIsRequestingMic(false);
        setVoiceNotice(
          'Speech recognition is not supported in this browser. On Android, open ELVIS AI in Google Chrome — normal text chat continues to work.',
        );
        setVoiceSuggestStandalone(env.inIframe);
        return;
      }

      const targetLang = overrideLang || resolveRecognitionLang(voiceSettings.language, language);
      setListeningLang(targetLang);
      inputBaseRef.current = input.trim();

      const errorContext: RecognitionErrorContext = {
        secureContext: env.secureContext,
        inIframe: env.inIframe,
        policyAllowsMic: env.policyAllowsMic,
        permissionState: env.permissionState,
        getUserMediaVerified,
      };

      let recognition: SpeechRecognitionLike;
      try {
        recognition = new Ctor();
      } catch {
        setIsRequestingMic(false);
        setVoiceNotice('Could not initialize speech recognition on this device.');
        return;
      }

      recognition.lang = targetLang;
      recognition.continuous = false; // Most reliable mode on Android Chrome
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      let committedFinal = '';

      recognition.onstart = () => {
        setIsRequestingMic(false);
        setIsListening(true);
        setInterimTranscript('');
      };

      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result?.[0]?.transcript || '';
          if (result.isFinal) {
            committedFinal += `${text} `;
          } else {
            interim += text;
          }
        }
        const combined = [inputBaseRef.current, committedFinal.trim(), interim.trim()]
          .filter(Boolean)
          .join(' ');
        setInput(combined);
        setInterimTranscript(interim.trim());
      };

      recognition.onerror = (event) => {
        const msg = formatRecognitionError(event.error, errorContext);
        if (msg) {
          setVoiceNotice(msg);
          setVoiceSuggestStandalone(
            Boolean(
              env.inIframe &&
                (event.error === 'not-allowed' || event.error === 'service-not-allowed'),
            ),
          );
        }
        setIsRequestingMic(false);
        setIsListening(false);
        setInterimTranscript('');
        recognitionRef.current = null;
      };

      recognition.onend = () => {
        setIsRequestingMic(false);
        setIsListening(false);
        setInterimTranscript('');
        recognitionRef.current = null;
        textareaRef.current?.focus();
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch (err) {
        recognitionRef.current = null;
        setIsRequestingMic(false);
        setIsListening(false);
        const detail = err instanceof Error ? err.message : '';
        setVoiceNotice(
          detail
            ? `Could not start speech recognition: ${detail}`
            : 'Could not start speech recognition. Please try again or type your message.',
        );
      }
    },
    [input, isRequestingMic, language, stopSpeaking, voiceSettings.language],
  );

  const toggleMicrophone = () => {
    if (isListening) {
      stopListening();
    } else if (!isRequestingMic) {
      void startListening();
    }
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isGenerating]);

  // Auto-resize composer textarea cleanly on mobile and desktop
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  const handleSubmit = () => {
    const trimmed = input.trim();
    if (!trimmed || isGenerating) return;
    if (isListening) {
      stopListening();
    }
    stopSpeaking();
    setInput('');
    setInterimTranscript('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    onSendMessage(trimmed);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      // ignore clipboard errors gracefully
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col elvis-ambient-canvas">
      {/* Sub-toolbar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-2.5 border-b border-slate-200/80 dark:border-slate-800/70 bg-white/70 dark:bg-[#080D1A]/70 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-2">
          {/* Language segmented control */}
          <div
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800"
            role="group"
            aria-label="Response language preference"
          >
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = language === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onLanguageChange(opt.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap min-h-[32px] ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Google Search grounding toggle */}
          <button
            type="button"
            onClick={() => onUseSearchChange(!useSearch)}
            aria-pressed={useSearch}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
              useSearch
                ? 'bg-indigo-50 border-indigo-300 text-indigo-700 dark:bg-indigo-500/15 dark:border-indigo-500/40 dark:text-indigo-300'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
            title="Use Google Search grounding for recent events and web facts"
          >
            <Globe className="h-3.5 w-3.5 shrink-0" />
            <span>Web search</span>
          </button>
        </div>

        {/* Conversation controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              stopListening();
              onNewChat();
            }}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New Chat</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors whitespace-nowrap"
              aria-label="Clear conversation"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline confirm clear banner */}
      {confirmClear && (
        <div className="shrink-0 px-4 sm:px-6 py-3 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-900/60 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-rose-900 dark:text-rose-200">
            Clear all messages in this conversation?
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                stopListening();
                onClearConversation();
                setConfirmClear(false);
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium text-white bg-rose-600 hover:bg-rose-500 transition-colors"
            >
              Clear messages
            </button>
          </div>
        </div>
      )}

      {/* Messages Viewport */}
      <div className="flex-1 min-h-0 overflow-y-auto elvis-scroll px-4 sm:px-6 py-6">
        <div className="max-w-3xl mx-auto space-y-6">
          {apiStatus && !apiStatus.configured && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-sm text-amber-900 dark:text-amber-100 leading-relaxed">
                <p className="font-semibold">Gemini API key not detected</p>
                <p className="mt-1 text-amber-800 dark:text-amber-200/90">
                  Add <code className="font-mono text-xs px-1 py-0.5 rounded bg-amber-200/60 dark:bg-amber-900/60">GEMINI_API_KEY</code> in{' '}
                  <strong>Settings &gt; Secrets</strong> in AI Studio to receive real AI responses.{' '}
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="underline font-medium hover:text-amber-950 dark:hover:text-white"
                  >
                    View API status
                  </button>
                </p>
              </div>
            </div>
          )}

          {messages.length === 0 ? (
            <div className="py-8 sm:py-14 flex flex-col items-center text-center animate-elvis-in">
              <ElvisLogo size="lg" showWordmark={false} className="mb-5" />
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
                How can ELVIS AI help you today?
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
                Ask in English or Kiswahili — schoolwork, coding, math, translations, stories, and everyday questions.
              </p>

              <div className="mt-8 w-full grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => onSendMessage(prompt)}
                    className="p-4 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/80 hover:border-indigo-400/70 dark:hover:border-indigo-500/50 text-sm text-slate-700 dark:text-slate-200 leading-snug transition-all min-h-[64px]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const isLast = idx === messages.length - 1;
              const waitingFirstToken = !isUser && isLast && isGenerating && msg.content.length === 0;

              return (
                <article
                  key={msg.id}
                  className={`flex gap-3 sm:gap-4 animate-elvis-in ${
                    isUser ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {!isUser && (
                    <div className="shrink-0 mt-0.5">
                      <ElvisLogo size="sm" showWordmark={false} />
                    </div>
                  )}

                  <div
                    className={`min-w-0 ${
                      isUser
                        ? 'max-w-[85%] sm:max-w-[78%] rounded-2xl rounded-tr-sm px-4 py-3 bg-gradient-to-br from-violet-600 via-indigo-600 to-blue-600 text-white shadow-md shadow-indigo-500/15'
                        : 'flex-1 max-w-full'
                    }`}
                  >
                    {isUser ? (
                      <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                    ) : waitingFirstToken ? (
                      <div className="py-2 flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400" role="status" aria-live="polite">
                        <span className="inline-flex items-end gap-1 h-4" aria-hidden="true">
                          <span className="w-1 h-3 rounded-full bg-indigo-500 typing-dot" />
                          <span className="w-1 h-4 rounded-full bg-violet-500 typing-dot" style={{ animationDelay: '150ms' }} />
                          <span className="w-1 h-3 rounded-full bg-blue-500 typing-dot" style={{ animationDelay: '300ms' }} />
                        </span>
                        <span>ELVIS AI is thinking...</span>
                      </div>
                    ) : msg.error || msg.content.trim().length === 0 ? (
                      <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/60 flex items-start gap-3">
                        <AlertCircle className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                        <div className="text-sm text-rose-900 dark:text-rose-100 leading-relaxed space-y-2">
                          <p>
                            {msg.content.trim().length > 0
                              ? msg.content
                              : 'No response was received for this message. Please send your question again.'}
                          </p>
                          {idx > 0 && messages[idx - 1]?.role === 'user' && (
                            <button
                              type="button"
                              onClick={() => onSendMessage(messages[idx - 1].content)}
                              className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors"
                            >
                              Retry
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <MarkdownMessage content={msg.content} />

                        {msg.stopped && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                            Generation stopped.
                          </p>
                        )}

                        {msg.sources && msg.sources.length > 0 && (
                          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/70 space-y-1.5">
                            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              Sources
                            </p>
                            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                              {msg.sources.map((src) => (
                                <a
                                  key={src.url}
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-xs text-indigo-600 dark:text-indigo-400 hover:underline max-w-full"
                                >
                                  <Globe className="h-3 w-3 shrink-0" />
                                  <span className="truncate max-w-[220px] sm:max-w-[280px]">
                                    {src.title}
                                  </span>
                                  <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}

                        {msg.content.trim().length > 0 && !(isLast && isGenerating) && (
                          <div className="space-y-1.5 pt-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {/* Play / Pause / Resume voice controls */}
                              {speakingId === msg.id && speechState === 'playing' ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={pauseSpeaking}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors min-h-[36px]"
                                    aria-label="Pause voice response"
                                  >
                                    <Pause className="h-3.5 w-3.5" />
                                    <span>Pause</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={stopSpeaking}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors min-h-[36px]"
                                    aria-label="Stop voice response"
                                  >
                                    <Square className="h-3 w-3 fill-current" />
                                    <span>Stop</span>
                                  </button>
                                  <span className="inline-flex items-center gap-1 text-[11px] text-indigo-600 dark:text-indigo-400 pl-1">
                                    <Volume2 className="h-3.5 w-3.5 animate-pulse" />
                                    <span>{speakingLang === 'sw-TZ' ? 'Kiswahili' : 'English'}</span>
                                  </span>
                                </>
                              ) : speakingId === msg.id && speechState === 'paused' ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => speakMessage(msg.id, msg.content)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors min-h-[36px]"
                                    aria-label="Resume voice response"
                                  >
                                    <Play className="h-3.5 w-3.5 fill-current" />
                                    <span>Play</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={stopSpeaking}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors min-h-[36px]"
                                    aria-label="Stop voice response"
                                  >
                                    <Square className="h-3 w-3 fill-current" />
                                    <span>Stop</span>
                                  </button>
                                  <span className="text-[11px] text-slate-500 dark:text-slate-400 pl-1">
                                    Paused
                                  </span>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => speakMessage(msg.id, msg.content)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 transition-colors min-h-[36px]"
                                  aria-label="Play voice response"
                                  title={
                                    synthesisSupported
                                      ? 'Listen to this response aloud'
                                      : 'Text-to-speech not supported in this browser'
                                  }
                                >
                                  <Volume2 className="h-3.5 w-3.5" />
                                  <span>Listen</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleCopy(msg.id, msg.content)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800/70 transition-colors min-h-[36px]"
                                aria-label="Copy response"
                              >
                                {copiedId === msg.id ? (
                                  <>
                                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" />
                                    <span>Copy response</span>
                                  </>
                                )}
                              </button>
                            </div>

                            {speakingId === msg.id && voiceFallbackNote && (
                              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                                {voiceFallbackNote}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {isUser && (
                    <div
                      className="shrink-0 mt-0.5 h-8 w-8 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center"
                      aria-hidden="true"
                    >
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </article>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="shrink-0 px-3 sm:px-6 pt-2 pb-3 sm:pb-5 bg-gradient-to-t from-slate-50 via-slate-50/95 to-transparent dark:from-[#060913] dark:via-[#060913]/95 dark:to-transparent">
        <div className="max-w-3xl mx-auto space-y-2">
          {/* Voice permission / availability notice */}
          {voiceNotice && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-100 leading-relaxed animate-elvis-in"
            >
              <MicOff className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0 space-y-2">
                <p>{voiceNotice}</p>
                {voiceSuggestStandalone && typeof window !== 'undefined' && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold transition-colors min-h-[36px]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open in Chrome tab</span>
                  </a>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setVoiceNotice(null);
                  setVoiceSuggestStandalone(false);
                }}
                className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-md hover:bg-amber-200/60 dark:hover:bg-amber-900/60 shrink-0"
                aria-label="Dismiss voice message"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Live listening indicator */}
          {isListening && (
            <div
              role="status"
              aria-live="polite"
              className="px-3.5 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/35 flex flex-wrap items-center justify-between gap-2 animate-elvis-in"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500" />
                </span>
                <span className="text-xs font-semibold text-indigo-900 dark:text-indigo-200 truncate">
                  {listeningLang === 'sw-TZ'
                    ? 'Listening (Kiswahili · sw-TZ)...'
                    : 'Listening (English · en-US)...'}
                </span>
                {interimTranscript && (
                  <span className="text-xs text-indigo-700/80 dark:text-indigo-300/80 truncate max-w-[160px] sm:max-w-[240px]">
                    “{interimTranscript}”
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => startListening(listeningLang === 'sw-TZ' ? 'en-US' : 'sw-TZ')}
                  className="min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 transition-colors"
                  title="Switch listening language"
                >
                  {listeningLang === 'sw-TZ' ? 'Switch EN' : 'Switch SW'}
                </button>
                <button
                  type="button"
                  onClick={stopListening}
                  className="min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-lg text-[11px] font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors"
                >
                  <Square className="h-2.5 w-2.5 fill-current" />
                  <span>Stop</span>
                </button>
              </div>
            </div>
          )}

          <div className="flex items-end gap-1.5 sm:gap-2 p-2 rounded-2xl bg-white dark:bg-[#0E1528] border border-slate-200 dark:border-slate-700/80 shadow-lg shadow-slate-900/5 dark:shadow-black/30 focus-within:border-indigo-500/70 dark:focus-within:border-indigo-400/70 transition-colors">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              placeholder={
                isListening
                  ? listeningLang === 'sw-TZ'
                    ? 'Ongea sasa...'
                    : 'Speak now...'
                  : language === 'sw'
                    ? 'Uliza ELVIS AI chochote...'
                    : 'Ask ELVIS AI anything...'
              }
              aria-label="Message input"
              className="flex-1 min-h-[44px] max-h-[160px] px-3 py-2.5 bg-transparent text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none focus:outline-none elvis-scroll leading-relaxed"
            />

            {/* Voice input microphone button */}
            <button
              type="button"
              onClick={toggleMicrophone}
              disabled={isRequestingMic}
              aria-pressed={isListening}
              aria-label={
                isRequestingMic
                  ? 'Checking microphone access'
                  : isListening
                    ? 'Stop voice recording'
                    : 'Start voice input'
              }
              title={
                !recognitionSupported
                  ? 'Voice input unavailable in this browser'
                  : isListening
                    ? 'Tap to stop recording'
                    : `Voice input (${resolveRecognitionLang(voiceSettings.language, language)})`
              }
              className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center shrink-0 transition-all disabled:opacity-70 ${
                isListening
                  ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-500/30 animate-pulse'
                  : 'bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 hover:text-indigo-600 dark:hover:text-indigo-300'
              }`}
            >
              {isRequestingMic ? (
                <Loader2 className="h-[18px] w-[18px] animate-spin" />
              ) : isListening ? (
                <Square className="h-4 w-4 fill-current" />
              ) : (
                <Mic className="h-[18px] w-[18px]" />
              )}
            </button>

            {isGenerating ? (
              <button
                type="button"
                onClick={onStopGenerating}
                className="min-h-[44px] min-w-[44px] px-3.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-700 dark:hover:bg-white flex items-center justify-center gap-1.5 text-xs font-semibold shrink-0 transition-colors"
                aria-label="Stop generating"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span className="hidden sm:inline">Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!input.trim()}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-gradient-to-br from-violet-600 via-indigo-600 to-blue-600 hover:from-violet-500 hover:via-indigo-500 hover:to-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center justify-center shrink-0 transition-all shadow-md shadow-indigo-500/20"
                aria-label="Send message"
              >
                <Send className="h-[18px] w-[18px]" />
              </button>
            )}
          </div>
          <p className="text-center text-[11px] text-slate-500 dark:text-slate-500">
            Press Enter to send · Shift + Enter for a new line · Tap mic for voice
          </p>
        </div>
      </div>
    </div>
  );
}
