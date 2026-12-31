import type { LanguagePreference, VoiceLanguagePreference } from '../types';

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

export interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

export function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance !== 'undefined';
}

const SWAHILI_MARKERS = new Set([
  'habari',
  'asante',
  'tafadhali',
  'karibu',
  'samahani',
  'ndiyo',
  'hapana',
  'sana',
  'lakini',
  'kwamba',
  'kuhusu',
  'mambo',
  'hujambo',
  'sijambo',
  'salama',
  'nzuri',
  'mzuri',
  'vizuri',
  'kweli',
  'sasa',
  'hii',
  'hiyo',
  'huyu',
  'wale',
  'yake',
  'yako',
  'wetu',
  'wenu',
  'kwa',
  'nina',
  'una',
  'ana',
  'tuna',
  'wana',
  'nime',
  'ume',
  'ame',
  'katika',
  'kwenye',
  'baada',
  'kabla',
  'pamoja',
  'wakati',
  'sababu',
  'elimu',
  'shule',
  'mfano',
  'hatua',
  'jibu',
  'swali',
  'ujumbe',
  'unaweza',
  'ninaweza',
  'ningependa',
  'kiswahili',
  'kiingereza',
  'tanzania',
  'rafiki',
  'maisha',
  'chakula',
  'leo',
  'kesho',
  'jana',
  'hapa',
  'kule',
  'wewe',
  'mimi',
  'yeye',
  'sisi',
  'nyinyi',
  'wao',
  'hakuna',
  'bila',
  'pia',
  'au',
  'ila',
  'bali',
  'kisha',
  'tayari',
  'pole',
  'hongera',
  'shukrani',
  'ujenzi',
  'kazi',
  'pesa',
  'nyumbani',
  'nchi',
  'watu',
  'mtoto',
  'watoto',
]);

const ENGLISH_MARKERS = new Set([
  'the',
  'is',
  'are',
  'was',
  'were',
  'have',
  'has',
  'had',
  'this',
  'that',
  'these',
  'those',
  'with',
  'from',
  'about',
  'into',
  'would',
  'could',
  'should',
  'because',
  'which',
  'there',
  'their',
  'they',
  'what',
  'when',
  'where',
  'here',
  'your',
  'you',
  'and',
  'for',
  'not',
  'but',
  'can',
  'will',
  'also',
  'more',
  'very',
  'please',
  'hello',
  'thanks',
  'thank',
  'answer',
  'question',
  'example',
  'step',
  'steps',
  'explain',
  'help',
]);

/**
 * Determines the BCP-47 speech language (`sw-TZ` or `en-US`) for reading text aloud.
 */
export function detectSpeechLang(
  text: string,
  preference: VoiceLanguagePreference,
  chatLanguageHint?: LanguagePreference,
): 'sw-TZ' | 'en-US' {
  if (preference === 'sw-TZ' || preference === 'en-US') {
    return preference;
  }

  const tokens = text
    .toLowerCase()
    .replace(/[^a-z\s'-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);

  let swScore = 0;
  let enScore = 0;
  for (const token of tokens) {
    if (SWAHILI_MARKERS.has(token)) swScore += 1;
    if (ENGLISH_MARKERS.has(token)) enScore += 1;
  }

  if (swScore > enScore && swScore >= 1) return 'sw-TZ';
  if (enScore > swScore) return 'en-US';
  if (chatLanguageHint === 'sw') return 'sw-TZ';
  return 'en-US';
}

/**
 * Resolves the BCP-47 recognition language for microphone input.
 */
export function resolveRecognitionLang(
  voicePreference: VoiceLanguagePreference,
  chatLanguage: LanguagePreference,
): 'sw-TZ' | 'en-US' {
  if (voicePreference === 'sw-TZ' || voicePreference === 'en-US') {
    return voicePreference;
  }
  return chatLanguage === 'sw' ? 'sw-TZ' : 'en-US';
}

/**
 * Strips Markdown formatting and URLs so spoken responses sound natural.
 */
export function stripMarkdownForSpeech(markdown: string): string {
  return markdown
    // Remove fenced code blocks completely and replace with a short spoken hint
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    // Inline code backticks
    .replace(/`([^`]+)`/g, '$1')
    // Markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
    // Bare URLs
    .replace(/https?:\/\/\S+/g, '')
    // Images ![alt](url) -> alt
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    // Headings & blockquotes
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    // Bold / italic / strikethrough markers
    .replace(/(\*\*|__|\*|_|~~)/g, '')
    // List bullets & table separators
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/\|/g, ', ')
    .replace(/^\s*[-:]{3,}\s*$/gm, '')
    // Collapse excess whitespace
    .replace(/\s+/g, ' ')
    .trim();
}

export interface PickedVoiceResult {
  voice: SpeechSynthesisVoice | null;
  exactLangMatch: boolean;
  swahiliAvailable: boolean;
  englishAvailable: boolean;
}

/**
 * Selects the best installed device voice for the target language (`sw-TZ` or `en-US`).
 */
export function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  targetLang: 'sw-TZ' | 'en-US',
): PickedVoiceResult {
  const swVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('sw'));
  const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));

  let chosen: SpeechSynthesisVoice | null = null;
  let exactLangMatch = false;

  if (targetLang === 'sw-TZ') {
    chosen =
      swVoices.find((v) => v.lang.toLowerCase() === 'sw-tz') ||
      swVoices.find((v) => v.lang.toLowerCase() === 'sw-ke') ||
      swVoices[0] ||
      null;
    exactLangMatch = chosen !== null;
    if (!chosen) {
      chosen =
        enVoices.find((v) => v.lang.toLowerCase() === 'en-us') ||
        enVoices[0] ||
        voices[0] ||
        null;
    }
  } else {
    chosen =
      enVoices.find((v) => v.lang.toLowerCase() === 'en-us') ||
      enVoices.find((v) => v.lang.toLowerCase().startsWith('en-')) ||
      voices[0] ||
      null;
    exactLangMatch = Boolean(chosen && chosen.lang.toLowerCase().startsWith('en'));
  }

  return {
    voice: chosen,
    exactLangMatch,
    swahiliAvailable: swVoices.length > 0,
    englishAvailable: enVoices.length > 0,
  };
}

export type MicPermissionState = 'granted' | 'prompt' | 'denied' | 'unsupported';

export interface VoiceDiagnosticReport {
  secureContext: boolean;
  inIframe: boolean;
  policyAllowsMic: boolean | null;
  speechRecognitionSupported: boolean;
  getUserMediaSupported: boolean;
  speechSynthesisSupported: boolean;
  permissionState: MicPermissionState;
  blockerMessage: string | null;
  suggestStandalone: boolean;
}

interface PolicyCapableDocument extends Document {
  permissionsPolicy?: { allowsFeature?: (feature: string) => boolean };
  featurePolicy?: { allowsFeature?: (feature: string) => boolean };
}

export function isSecureContextForMic(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.isSecureContext === 'boolean') return window.isSecureContext;
  const proto = window.location?.protocol;
  const host = window.location?.hostname;
  return proto === 'https:' || host === 'localhost' || host === '127.0.0.1';
}

export function isRunningInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isMicrophoneAllowedByPermissionsPolicy(): boolean | null {
  if (typeof document === 'undefined') return null;
  const policyDoc = document as PolicyCapableDocument;
  try {
    if (typeof policyDoc.permissionsPolicy?.allowsFeature === 'function') {
      return policyDoc.permissionsPolicy.allowsFeature('microphone');
    }
    if (typeof policyDoc.featurePolicy?.allowsFeature === 'function') {
      return policyDoc.featurePolicy.allowsFeature('microphone');
    }
  } catch {
    return null;
  }
  return null;
}

export function isGetUserMediaSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function')
  );
}

export async function queryMicrophonePermissionState(): Promise<MicPermissionState> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'unsupported';
  }
  try {
    const status = await navigator.permissions.query({
      name: 'microphone' as PermissionName,
    });
    if (status.state === 'granted' || status.state === 'prompt' || status.state === 'denied') {
      return status.state;
    }
    return 'unsupported';
  } catch {
    return 'unsupported';
  }
}

/**
 * Inspects HTTPS context, iframe delegation, Permissions Policy, browser APIs,
 * and current mic permission state without prompting the user.
 */
export async function diagnoseVoiceEnvironment(): Promise<VoiceDiagnosticReport> {
  const secureContext = isSecureContextForMic();
  const inIframe = isRunningInIframe();
  const policyAllowsMic = isMicrophoneAllowedByPermissionsPolicy();
  const speechRecognitionSupported = isSpeechRecognitionSupported();
  const getUserMediaSupported = isGetUserMediaSupported();
  const speechSynthesisSupported = isSpeechSynthesisSupported();
  const permissionState = await queryMicrophonePermissionState();

  let blockerMessage: string | null = null;
  let suggestStandalone = false;

  if (!secureContext) {
    blockerMessage =
      'Voice input requires a secure HTTPS connection. This page is not running in a secure context (HTTPS/localhost). Open ELVIS AI over HTTPS to use the microphone.';
  } else if (policyAllowsMic === false) {
    blockerMessage = inIframe
      ? 'This embedded preview frame does not delegate microphone access (Permissions Policy blocked). Even though Chrome and Android permissions are enabled, open ELVIS AI directly in its own browser tab to use voice input.'
      : 'Microphone access is blocked by this page’s Permissions Policy header. Reload the app or open it directly in Chrome.';
    suggestStandalone = inIframe;
  } else if (!speechRecognitionSupported) {
    blockerMessage =
      'Speech recognition (SpeechRecognition / webkitSpeechRecognition) is not supported in this browser. On Android, open ELVIS AI in Google Chrome — normal text chat continues to work.';
    suggestStandalone = inIframe;
  } else if (permissionState === 'denied' && !inIframe) {
    blockerMessage =
      'Microphone permission is currently blocked in Chrome for this site. Tap the lock/settings icon in the address bar, set Microphone to Allow, then reload.';
  }

  return {
    secureContext,
    inIframe,
    policyAllowsMic,
    speechRecognitionSupported,
    getUserMediaSupported,
    speechSynthesisSupported,
    permissionState,
    blockerMessage,
    suggestStandalone,
  };
}

/**
 * Classifies errors returned by navigator.mediaDevices.getUserMedia({ audio: true })
 * so users never see "permission denied" when the real cause is policy, hardware, or insecure context.
 */
export function classifyGetUserMediaError(
  error: unknown,
  env: Pick<VoiceDiagnosticReport, 'secureContext' | 'inIframe' | 'policyAllowsMic' | 'permissionState'>,
): { message: string; suggestStandalone: boolean } {
  const errName = error instanceof Error ? error.name : '';
  const errMsg = error instanceof Error ? error.message : String(error || '');
  const lower = errMsg.toLowerCase();

  if (!env.secureContext) {
    return {
      message: 'Microphone access requires HTTPS. Open ELVIS AI using a secure https:// URL.',
      suggestStandalone: false,
    };
  }

  if (
    env.policyAllowsMic === false ||
    lower.includes('permissions policy') ||
    lower.includes('feature policy') ||
    lower.includes('disallowed by')
  ) {
    return {
      message: env.inIframe
        ? 'The embedded preview frame is blocking microphone access via Permissions Policy — not your Android settings. Open ELVIS AI in a standalone Chrome tab to use voice input.'
        : 'Microphone access is blocked by the page Permissions Policy.',
      suggestStandalone: env.inIframe,
    };
  }

  if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
    if (env.inIframe) {
      return {
        message:
          env.permissionState === 'granted'
            ? 'Chrome reports microphone permission is already granted, so the embedded preview frame blocked the request. Open ELVIS AI directly in a standalone Chrome tab to speak.'
            : 'Microphone access was blocked inside the embedded preview frame. Reload after allowing microphone frame permission, or open ELVIS AI directly in Chrome.',
        suggestStandalone: true,
      };
    }
    return {
      message:
        'Microphone access was denied by the browser prompt. Tap the site settings icon in Chrome’s address bar, allow Microphone, and try again.',
      suggestStandalone: false,
    };
  }

  if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
    return {
      message: 'No microphone was detected on this device. Connect a microphone or type your message normally.',
      suggestStandalone: false,
    };
  }

  if (errName === 'NotReadableError' || errName === 'TrackStartError') {
    return {
      message:
        'Your microphone is currently busy or unavailable (another app, call, or tab may be using it). Close other audio apps and try again.',
      suggestStandalone: false,
    };
  }

  if (errName === 'SecurityError') {
    return {
      message: env.inIframe
        ? 'Browser security blocked microphone access inside this iframe. Open ELVIS AI directly in a Chrome tab.'
        : 'Browser security policy blocked microphone access on this origin.',
      suggestStandalone: env.inIframe,
    };
  }

  if (errName === 'AbortError') {
    return {
      message: 'Microphone request was interrupted before starting. Please tap the mic again.',
      suggestStandalone: false,
    };
  }

  return {
    message: `Could not access the microphone (${errName || 'error'}${errMsg ? `: ${errMsg}` : ''}). You can keep typing normally.`,
    suggestStandalone: env.inIframe,
  };
}

/**
 * Requests and immediately releases a microphone stream to verify real OS/iframe access
 * and reliably trigger the Chrome permission prompt before launching SpeechRecognition.
 */
export async function probeMicrophoneAccess(
  env: VoiceDiagnosticReport,
): Promise<{ ok: boolean; error?: string; suggestStandalone?: boolean }> {
  if (!env.getUserMediaSupported) {
    // Some Android WebViews expose SpeechRecognition without mediaDevices.getUserMedia
    return { ok: true };
  }

  let stream: MediaStream | null = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    return { ok: true };
  } catch (err) {
    const classified = classifyGetUserMediaError(err, env);
    return {
      ok: false,
      error: classified.message,
      suggestStandalone: classified.suggestStandalone,
    };
  } finally {
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
    }
  }
}

export interface RecognitionErrorContext {
  secureContext?: boolean;
  inIframe?: boolean;
  policyAllowsMic?: boolean | null;
  permissionState?: MicPermissionState;
  getUserMediaVerified?: boolean;
}

/**
 * Maps Web Speech API recognition error codes into accurate diagnostic messages.
 */
export function formatRecognitionError(
  errorCode: string,
  context?: RecognitionErrorContext,
): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed': {
      if (context?.secureContext === false) {
        return 'Speech recognition requires a secure HTTPS connection. Open ELVIS AI over HTTPS to use voice input.';
      }
      if (context?.policyAllowsMic === false) {
        return context.inIframe
          ? 'The embedded preview frame is blocking microphone access (Permissions Policy). Open ELVIS AI directly in a standalone Chrome tab to use voice input.'
          : 'Microphone access is blocked by this page’s Permissions Policy header.';
      }
      if (context?.getUserMediaVerified) {
        return errorCode === 'service-not-allowed'
          ? 'Your microphone works, but this browser or embedded frame blocked the speech recognition service. Open ELVIS AI directly in Google Chrome or keep typing normally.'
          : 'Your microphone permission IS granted and audio capture works, but SpeechRecognition was rejected by this browser context (common inside embedded iframes or Android WebViews). Open ELVIS AI directly in Chrome.';
      }
      if (errorCode === 'service-not-allowed') {
        return context?.inIframe
          ? 'The speech recognition service was blocked inside the embedded preview frame (not your Android microphone setting). Open ELVIS AI in a standalone Chrome tab.'
          : 'The browser speech recognition service is currently unavailable or disabled on this device. Check Google app / Chrome speech services or keep typing normally.';
      }
      if (context?.inIframe && context?.permissionState === 'granted') {
        return 'Chrome reports microphone permission is already granted, so the embedded preview frame blocked speech recognition. Open ELVIS AI directly in a Chrome tab.';
      }
      if (context?.permissionState === 'denied') {
        return 'Microphone permission is denied for this site in Chrome. Tap the site settings icon in the address bar, set Microphone to Allow, and reload.';
      }
      return context?.inIframe
        ? 'Voice recognition was blocked inside this embedded frame (error: not-allowed). If Android & Chrome permissions are already allowed, open ELVIS AI directly in a standalone Chrome tab.'
        : 'Speech recognition could not start (error: not-allowed). Verify microphone access is enabled for this site in Chrome, and ensure Google Speech Services is enabled on Android.';
    }
    case 'no-speech':
      return 'No speech was detected. Tap the microphone and speak clearly closer to your device.';
    case 'audio-capture':
      return 'Microphone audio capture failed — no working microphone was found or another app is holding the microphone.';
    case 'network':
      return 'Voice recognition needs an active internet connection on this device. Please check your connection or type your message.';
    case 'language-not-supported':
      return 'The selected voice input language is not supported by this browser. Try switching between English and Kiswahili in Voice Settings.';
    case 'aborted':
      return '';
    default:
      return `Voice input stopped unexpectedly (${errorCode || 'unknown error'}). You can try again or type your message normally.`;
  }
}

