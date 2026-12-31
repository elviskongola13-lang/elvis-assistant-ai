import type {
  Conversation,
  GeneratedImageItem,
  LanguagePreference,
  ThemeMode,
  VoiceSettings,
} from '../types';

const KEYS = {
  conversations: 'elvis_ai_conversations_v1',
  images: 'elvis_ai_images_v1',
  theme: 'elvis_ai_theme_v1',
  language: 'elvis_ai_language_v1',
  voice: 'elvis_ai_voice_v1',
} as const;

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(KEYS.conversations);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (c): c is Conversation =>
        c && typeof c.id === 'string' && typeof c.title === 'string' && Array.isArray(c.messages),
    );
  } catch {
    return [];
  }
}

export function saveConversations(conversations: Conversation[]): void {
  try {
    localStorage.setItem(KEYS.conversations, JSON.stringify(conversations.slice(0, 60)));
  } catch {
    // Ignore storage quota errors on constrained mobile browsers
  }
}

export function loadImages(): GeneratedImageItem[] {
  try {
    const raw = localStorage.getItem(KEYS.images);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (img): img is GeneratedImageItem =>
        img && typeof img.id === 'string' && typeof img.url === 'string' && typeof img.prompt === 'string',
    );
  } catch {
    return [];
  }
}

export function saveImages(images: GeneratedImageItem[]): void {
  try {
    localStorage.setItem(KEYS.images, JSON.stringify(images.slice(0, 24)));
  } catch {
    // Ignore storage quota errors on constrained mobile browsers
  }
}

export function loadTheme(): ThemeMode {
  try {
    const stored = localStorage.getItem(KEYS.theme);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Fall back to dark mode per design
  }
  return 'dark';
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(KEYS.theme, theme);
  } catch {
    // Ignore storage failures
  }
}

export function loadLanguage(): LanguagePreference {
  try {
    const stored = localStorage.getItem(KEYS.language);
    if (stored === 'auto' || stored === 'en' || stored === 'sw') return stored;
  } catch {
    // Fall back to auto
  }
  return 'auto';
}

export function saveLanguage(language: LanguagePreference): void {
  try {
    localStorage.setItem(KEYS.language, language);
  } catch {
    // Ignore storage failures
  }
}

export function loadVoiceSettings(): VoiceSettings {
  try {
    const raw = localStorage.getItem(KEYS.voice);
    if (!raw) return { autoSpeak: false, language: 'auto' };
    const parsed = JSON.parse(raw) as Partial<VoiceSettings>;
    const language =
      parsed.language === 'sw-TZ' || parsed.language === 'en-US' || parsed.language === 'auto'
        ? parsed.language
        : 'auto';
    return {
      autoSpeak: parsed.autoSpeak === true,
      language,
    };
  } catch {
    return { autoSpeak: false, language: 'auto' };
  }
}

export function saveVoiceSettings(settings: VoiceSettings): void {
  try {
    localStorage.setItem(KEYS.voice, JSON.stringify(settings));
  } catch {
    // Ignore storage failures
  }
}

export function deriveTitle(firstMessage: string): string {
  const cleaned = firstMessage.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New Conversation';
  return cleaned.length > 48 ? `${cleaned.slice(0, 48).trim()}...` : cleaned;
}

export function formatRelativeTime(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}
