export type ViewId = 'home' | 'chat' | 'images' | 'history' | 'settings' | 'about';

export type ThemeMode = 'dark' | 'light';

export type LanguagePreference = 'auto' | 'en' | 'sw';

export type VoiceLanguagePreference = 'auto' | 'sw-TZ' | 'en-US';

export interface VoiceSettings {
  autoSpeak: boolean;
  language: VoiceLanguagePreference;
}

export type ImageAspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:4';

export interface GroundingSource {
  title: string;
  url: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  sources?: GroundingSource[];
  error?: boolean;
  stopped?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface GeneratedImageItem {
  id: string;
  prompt: string;
  url: string;
  aspectRatio: ImageAspectRatio;
  createdAt: number;
}

export interface ApiStatus {
  configured: boolean;
  textModel: string;
  textModelLabel: string;
  textReady: boolean;
  imageEnabled: boolean;
  imageProvider?: string;
  imageModel: string | null;
  imageModelLabel: string;
  imageCooldownSeconds?: number;
  message: string;
}

export type SubscriptionPlan = 'free' | 'pro';

export interface ServerTimeInfo {
  nowMs: number;
  timezone: string;
  dateKey: string;
  nextResetMs: number;
  freeDailyLimit: number;
  proDailyLimit: number;
}

export interface CreditSummary {
  plan: SubscriptionPlan;
  dateKey: string;
  usedImages: number;
  remaining: number;
  limit: number;
  nextResetMs: number;
  charged?: number;
  proExpiresAt?: string | null;
}

export interface AccountCreditState {
  plan: SubscriptionPlan;
  dateKey: string;
  usedImages: number;
  remaining: number;
  limit: number;
  proExpiresAt: string | null;
  loading: boolean;
  error: string | null;
}

