import type { ApiStatus, GroundingSource, ImageAspectRatio, LanguagePreference } from '../types';

const CHAT_TIMEOUT_MS = 30_000;

export async function fetchApiStatus(): Promise<ApiStatus> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch('/api/status', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error('Could not reach the ELVIS AI server status endpoint.');
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export interface StreamChatOptions {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  languageHint: LanguagePreference;
  useSearch: boolean;
  signal: AbortSignal;
  onDelta: (textChunk: string) => void;
  onSources?: (sources: GroundingSource[]) => void;
}

export async function streamChat({
  messages,
  languageHint,
  useSearch,
  signal,
  onDelta,
  onSources,
}: StreamChatOptions): Promise<void> {
  const combinedController = new AbortController();
  let timedOut = false;

  const onParentAbort = () => {
    combinedController.abort();
  };

  if (signal.aborted) {
    combinedController.abort();
  } else {
    signal.addEventListener('abort', onParentAbort, { once: true });
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    combinedController.abort();
  }, CHAT_TIMEOUT_MS);

  try {
    let res: Response;
    try {
      res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          messages,
          languageHint,
          useSearch,
          stream: false,
        }),
        signal: combinedController.signal,
      });
    } catch (err) {
      if (timedOut) {
        const timeoutErr = new Error('Request timed out after 30 seconds. Please check your connection and try again.');
        timeoutErr.name = 'TimeoutError';
        throw timeoutErr;
      }
      if (signal.aborted) {
        throw err;
      }
      throw new Error('Network error: could not reach ELVIS AI. Please check your internet connection and try again.');
    }

    const rawBody = await res.text();
    let parsed: {
      text?: string;
      error?: string;
      code?: string;
      sources?: Array<{ title?: string; url?: string }>;
    } | null = null;

    if (rawBody.trim().length > 0) {
      try {
        parsed = JSON.parse(rawBody);
      } catch {
        parsed = null;
      }
    }

    if (!res.ok) {
      const serverMsg =
        parsed && typeof parsed.error === 'string' && parsed.error.trim().length > 0
          ? parsed.error.trim()
          : `Request failed with HTTP ${res.status}. ${rawBody.slice(0, 140).trim()}`;
      throw new Error(serverMsg);
    }

    if (!parsed) {
      throw new Error('The server returned an invalid JSON response. Please try again.');
    }

    if (typeof parsed.error === 'string' && parsed.error.trim().length > 0) {
      throw new Error(parsed.error.trim());
    }

    if (typeof parsed.text !== 'string' || parsed.text.trim().length === 0) {
      throw new Error('Gemini returned an empty response. Please rephrase your question and try again.');
    }

    onDelta(parsed.text);

    if (Array.isArray(parsed.sources) && onSources) {
      const safeSources: GroundingSource[] = parsed.sources.filter(
        (s): s is GroundingSource =>
          Boolean(s) &&
          typeof s.url === 'string' &&
          (s.url.startsWith('https://') || s.url.startsWith('http://')) &&
          typeof s.title === 'string',
      );
      if (safeSources.length > 0) {
        onSources(safeSources);
      }
    }
  } catch (err) {
    if (timedOut) {
      const timeoutErr = new Error('Request timed out after 30 seconds. Please check your connection and try again.');
      timeoutErr.name = 'TimeoutError';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
    signal.removeEventListener('abort', onParentAbort);
  }
}

export interface GenerateImagesResponse {
  images: Array<{ url: string; mimeType: string }>;
  model?: string;
  providerModelUsed?: string;
  cooldownSeconds?: number;
  partialError?: string;
  credits?: {
    plan: 'free' | 'pro';
    dateKey: string;
    usedImages: number;
    remaining: number;
    limit: number;
    nextResetMs: number;
    charged: number;
  };
}

export async function fetchServerTime(): Promise<{
  nowMs: number;
  timezone: string;
  dateKey: string;
  nextResetMs: number;
  freeDailyLimit: number;
  proDailyLimit: number;
}> {
  const res = await fetch('/api/server-time', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error('Could not sync server time.');
  }
  return await res.json();
}

export async function fetchBackendCredits(idToken: string): Promise<{
  plan: 'free' | 'pro';
  dateKey: string;
  usedImages: number;
  remaining: number;
  limit: number;
  nextResetMs: number;
  imageCooldownSeconds?: number;
}> {
  const res = await fetch('/api/credits', {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Could not fetch credits (HTTP ${res.status}).`);
  }
  return await res.json();
}

export async function verifyProUpgrade(idToken: string): Promise<{
  activated: false;
  code: string;
  message: string;
}> {
  const res = await fetch('/api/billing/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({}),
  });
  const data = (await res.json().catch(() => ({}))) as {
    activated?: boolean;
    code?: string;
    error?: string;
    message?: string;
  };
  return {
    activated: false,
    code: data.code || (res.ok ? 'VERIFICATION_REQUIRED' : `HTTP_${res.status}`),
    message:
      data.error ||
      data.message ||
      'Pro membership can only be activated after a verified payment. No payment provider is configured yet.',
  };
}

const IMAGE_TIMEOUT_MS = 60_000;

export async function generateImages(params: {
  prompt: string;
  aspectRatio: ImageAspectRatio;
  count: number;
  idToken: string;
  signal?: AbortSignal;
}): Promise<GenerateImagesResponse> {
  const controller = new AbortController();
  let timedOut = false;

  const onParentAbort = () => controller.abort();
  if (params.signal) {
    if (params.signal.aborted) {
      controller.abort();
    } else {
      params.signal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, IMAGE_TIMEOUT_MS);

  try {
    let res: Response;
    try {
      res = await fetch('/api/images', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${params.idToken}`,
        },
        body: JSON.stringify({
          prompt: params.prompt,
          aspectRatio: params.aspectRatio,
          count: params.count,
        }),
        signal: controller.signal,
      });
    } catch (err) {
      if (timedOut) {
        throw new Error('Image generation timed out after 60 seconds. Please try again. No credits were deducted.');
      }
      if (params.signal?.aborted) {
        throw err;
      }
      throw new Error('Network error: could not reach the image generation server. No credits were deducted.');
    }

    const rawText = await res.text();
    let data: {
      error?: string;
      images?: Array<{ url: string; mimeType: string }>;
      code?: string;
      errorScope?: 'provider_billing' | 'provider_quota' | 'app_credits' | 'upstream';
      providerModel?: string;
      providerModelUsed?: string;
      cooldownSeconds?: number;
      retryAfterSeconds?: number;
      model?: string;
      partialError?: string;
      credits?: GenerateImagesResponse['credits'];
    } = {};

    if (rawText.trim()) {
      try {
        data = JSON.parse(rawText);
      } catch {
        data = {};
      }
    }

    if (!res.ok) {
      const error = new Error(
        data.error || `Image generation failed (HTTP ${res.status}). No credits were deducted.`,
      ) as Error & {
        code?: string;
        status?: number;
        errorScope?: 'provider_billing' | 'provider_quota' | 'app_credits' | 'upstream';
        providerModel?: string;
        retryAfterSeconds?: number;
        credits?: GenerateImagesResponse['credits'];
      };
      error.code = data.code;
      error.status = res.status;
      error.errorScope = data.errorScope;
      error.providerModel = data.providerModel;
      error.retryAfterSeconds = data.retryAfterSeconds;
      error.credits = data.credits;
      throw error;
    }

    if (!Array.isArray(data.images) || data.images.length === 0) {
      throw new Error('No images were returned by the image service. No credits were deducted.');
    }

    return {
      images: data.images,
      model: data.model,
      providerModelUsed: data.providerModelUsed,
      cooldownSeconds: data.cooldownSeconds,
      partialError: data.partialError,
      credits: data.credits,
    };
  } finally {
    clearTimeout(timer);
    if (params.signal) {
      params.signal.removeEventListener('abort', onParentAbort);
    }
  }
}

