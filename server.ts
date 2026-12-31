import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { getApp, getApps, initializeApp as initAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth, type DecodedIdToken } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const TEXT_MODEL = 'gemini-3.5-flash-lite';
const IMAGE_MODEL = 'pollinations-classic';
const IMAGE_MODEL_LABEL = 'Pollinations Classic (Free)';
const POLLINATIONS_BASE_URL = 'https://image.pollinations.ai/prompt/';
const POLLINATIONS_COOLDOWN_MS = 45_000;
const POLLINATIONS_TIMEOUT_MS = 45_000;
const MIN_VALID_IMAGE_BYTES = 2048;
const MAX_VALID_IMAGE_BYTES = 12 * 1024 * 1024;
const SERVER_REQUEST_TIMEOUT_MS = 28_000;
const MAX_MESSAGE_LENGTH = 12000;
const MAX_HISTORY_MESSAGES = 80;
const MAX_PROMPT_LENGTH = 1000;
const ALLOWED_ASPECT_RATIOS = new Set(['1:1', '16:9', '9:16', '4:3', '3:4']);
const ASPECT_DIMENSIONS: Record<string, { width: number; height: number }> = {
  '1:1': { width: 1024, height: 1024 },
  '16:9': { width: 1280, height: 720 },
  '9:16': { width: 720, height: 1280 },
  '4:3': { width: 1024, height: 768 },
  '3:4': { width: 768, height: 1024 },
};

// Pollinations Classic free-endpoint rate limit tracking (1 image per 45 seconds per IP / outbound server IP)
const lastPollinationsByIp = new Map<string, number>();
let lastPollinationsOutboundAt = 0;

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  const first = Array.isArray(fwd)
    ? fwd[0]
    : typeof fwd === 'string'
      ? fwd.split(',')[0]
      : '';
  const raw = (first || req.ip || req.socket.remoteAddress || 'unknown').trim();
  return raw.slice(0, 64) || 'unknown';
}

function getPollinationsCooldownSeconds(clientIp: string, nowMs = Date.now()): number {
  const lastIp = lastPollinationsByIp.get(clientIp) ?? 0;
  const lastUsed = Math.max(lastIp, lastPollinationsOutboundAt);
  if (lastUsed === 0) return 0;
  const remainingMs = POLLINATIONS_COOLDOWN_MS - (nowMs - lastUsed);
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}

function markPollinationsAttempt(clientIp: string, nowMs = Date.now()): void {
  lastPollinationsOutboundAt = nowMs;
  lastPollinationsByIp.set(clientIp, nowMs);
  if (lastPollinationsByIp.size > 2000) {
    const cutoff = nowMs - POLLINATIONS_COOLDOWN_MS * 2;
    for (const [k, ts] of lastPollinationsByIp.entries()) {
      if (ts < cutoff) lastPollinationsByIp.delete(k);
    }
  }
}

function hasValidImageMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mimeType === 'image/webp') {
    return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

// Daily credit & subscription constants (Africa/Dar_es_Salaam = UTC+3 year-round, no DST)
const TANZANIA_TIMEZONE = 'Africa/Dar_es_Salaam';
const EAT_OFFSET_MS = 3 * 60 * 60 * 1000;
const FREE_DAILY_IMAGE_LIMIT = 4;
const PRO_DAILY_IMAGE_LIMIT = 50;

function readFirebaseProjectId(): string | null {
  const fromEnv = process.env.FIREBASE_PROJECT_ID?.trim();
  if (fromEnv && fromEnv !== 'remixed-project-id') return fromEnv;
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: unknown };
    if (typeof raw.projectId === 'string' && raw.projectId.trim() && raw.projectId !== 'remixed-project-id') {
      return raw.projectId.trim();
    }
    return null;
  } catch {
    return null;
  }
}

const firebaseProjectId = readFirebaseProjectId();
const adminApp = firebaseProjectId
  ? getApps().length
    ? getApp()
    : initAdminApp({ projectId: firebaseProjectId })
  : null;
const adminAuth = adminApp ? getAdminAuth(adminApp) : null;

function getTanzaniaDateKey(utcMs: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TANZANIA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(utcMs));
}

function getNextTanzaniaMidnightMs(utcMs: number): number {
  const shifted = new Date(utcMs + EAT_OFFSET_MS);
  return (
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate() + 1, 0, 0, 0, 0) -
    EAT_OFFSET_MS
  );
}

// Server-side daily credit safety ledger keyed by `${uid}::${dateKey}`.
// Note: Persistent cross-restart Admin SDK Firestore writes require a user-owned upgraded GCP project with roles/datastore.user.
const dailyUsageLedger = new Map<string, number>();
const pendingReservations = new Map<string, number>();

function getLedgerKey(uid: string, dateKey: string): string {
  return `${uid}::${dateKey}`;
}

function getServerCreditSnapshot(uid: string, nowMs = Date.now()) {
  const dateKey = getTanzaniaDateKey(nowMs);
  const nextResetMs = getNextTanzaniaMidnightMs(nowMs);
  const key = getLedgerKey(uid, dateKey);
  const used = Math.min(FREE_DAILY_IMAGE_LIMIT, Math.max(0, dailyUsageLedger.get(key) ?? 0));
  const pending = Math.max(0, pendingReservations.get(key) ?? 0);
  const limit = FREE_DAILY_IMAGE_LIMIT;
  return {
    plan: 'free' as const,
    dateKey,
    usedImages: used,
    pendingImages: pending,
    remaining: Math.max(0, limit - used),
    availableForRequest: Math.max(0, limit - used - pending),
    limit,
    nextResetMs,
    nowMs,
    timezone: TANZANIA_TIMEZONE,
  };
}

function pruneOldLedgerEntries(todayKey: string): void {
  if (dailyUsageLedger.size > 5000) {
    for (const key of dailyUsageLedger.keys()) {
      if (!key.endsWith(`::${todayKey}`)) dailyUsageLedger.delete(key);
    }
  }
}

async function verifyBearerToken(req: Request): Promise<{ decoded?: DecodedIdToken; error?: string; status?: number }> {
  if (!adminAuth) {
    return {
      status: 503,
      error: 'Authentication verification is not configured on the server.',
    };
  }
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1].trim()) {
    return {
      status: 401,
      error: 'Please sign in with Google to use AI image generation and manage your daily credits.',
    };
  }
  try {
    const decoded = await adminAuth.verifyIdToken(match[1].trim());
    if (!decoded.uid) {
      return { status: 401, error: 'Invalid authentication token.' };
    }
    return { decoded };
  } catch {
    return {
      status: 401,
      error: 'Your sign-in session expired or is invalid. Please sign in again.',
    };
  }
}

const SYSTEM_INSTRUCTION = `You are ELVIS AI, an intelligent, helpful and friendly AI assistant. You communicate fluently in English and Kiswahili. Respond in the language used by the user. Give accurate, clear and useful answers. Understand conversation context and follow-up questions. Explain complex topics in simple language. Be respectful, creative and honest.

Additional guidelines:
- Perform calculations carefully and show intermediate steps when solving math problems. Prefer clean Unicode math (e.g., x², √, ÷, ×, ≈) rather than raw LaTeX dollar-sign delimiters so equations read cleanly on mobile screens.
- Help with science, mathematics, history, technology, programming, translation, stories, and articles.
- Admit clearly when you do not know something or cannot verify a fact.
- Use clean Markdown formatting (headings, bullet points, tables, and fenced code blocks with language tags) so responses read well on Android phones and desktop browsers.
- Never claim to have generated an image; if asked to create an image, point the user to the Create Images section in ELVIS AI.`;

interface GroundingSource {
  title: string;
  url: string;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function extractSourcesFromSteps(
  steps: unknown,
  seen: Map<string, GroundingSource>,
): void {
  if (!Array.isArray(steps)) return;
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as { type?: unknown; content?: unknown };
    if (s.type !== 'model_output' || !Array.isArray(s.content)) continue;
    for (const block of s.content) {
      if (!block || typeof block !== 'object') continue;
      const b = block as { type?: unknown; annotations?: unknown };
      if (b.type !== 'text' || !Array.isArray(b.annotations)) continue;
      for (const ann of b.annotations) {
        if (!ann || typeof ann !== 'object') continue;
        const a = ann as { type?: unknown; url?: unknown; title?: unknown };
        if (a.type === 'url_citation' && typeof a.url === 'string' && isSafeHttpUrl(a.url)) {
          if (!seen.has(a.url)) {
            let label = typeof a.title === 'string' && a.title.trim() ? a.title.trim() : '';
            if (!label) {
              try {
                label = new URL(a.url).hostname.replace(/^www\./, '');
              } catch {
                label = a.url;
              }
            }
            seen.set(a.url, { url: a.url, title: label });
          }
        }
      }
    }
  }
}

function extractSourcesFromAnnotations(
  annotations: unknown,
  seen: Map<string, GroundingSource>,
): void {
  if (!Array.isArray(annotations)) return;
  for (const ann of annotations) {
    if (!ann || typeof ann !== 'object') continue;
    const a = ann as { type?: unknown; url?: unknown; title?: unknown };
    if (a.type === 'url_citation' && typeof a.url === 'string' && isSafeHttpUrl(a.url)) {
      if (!seen.has(a.url)) {
        let label = typeof a.title === 'string' && a.title.trim() ? a.title.trim() : '';
        if (!label) {
          try {
            label = new URL(a.url).hostname.replace(/^www\./, '');
          } catch {
            label = a.url;
          }
        }
        seen.set(a.url, { url: a.url, title: label });
      }
    }
  }
}

function getApiKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim();
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = getApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: SERVER_REQUEST_TIMEOUT_MS,
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  return Promise.race([
    promise.finally(() => {
      if (timer) clearTimeout(timer);
    }),
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error(`${label} timed out after ${Math.round(ms / 1000)} seconds.`);
        err.name = 'TimeoutError';
        reject(err);
      }, ms);
    }),
  ]);
}

function sanitizeErrorDetail(raw: string): string {
  return raw
    .replace(/AIza[A-Za-z0-9_-]{10,}/g, '[redacted-key]')
    .replace(/key=[A-Za-z0-9_-]{10,}/gi, 'key=[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 320);
}

function classifyGeminiError(err: unknown): { status: number; code: string; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const detail = sanitizeErrorDetail(raw);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('invalid api key')) {
    return {
      status: 400,
      code: 'API_KEY_INVALID',
      message: `Your Gemini API key appears invalid. Please check GEMINI_API_KEY in Settings > Secrets. (${detail})`,
    };
  }
  if (lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message: `Access to the Gemini API was denied. Please check your API key in Settings > Secrets. (${detail})`,
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message: `The Gemini API quota or rate limit was reached. Wait a moment and try again, or select a billing-enabled key in Settings > Secrets. (${detail})`,
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: `The configured Gemini model (${TEXT_MODEL}) could not be reached. (${detail})`,
    };
  }
  if (lower.includes('timed out') || lower.includes('timeout')) {
    return {
      status: 504,
      code: 'REQUEST_TIMEOUT',
      message: `The Gemini API took too long to respond and timed out. Please try again. (${detail})`,
    };
  }
  if (lower.includes('fetch failed') || lower.includes('enotfound') || lower.includes('econnreset') || lower.includes('etimedout') || lower.includes('network')) {
    return {
      status: 503,
      code: 'NETWORK_ERROR',
      message: `Could not reach the Gemini API due to a network error. Please check your internet connection and try again. (${detail})`,
    };
  }
  return {
    status: 500,
    code: 'UPSTREAM_ERROR',
    message: detail
      ? `Gemini API error: ${detail}`
      : 'ELVIS AI could not complete this request right now. Please try again in a moment.',
  };
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
}

function sanitizeHistory(raw: unknown): IncomingMessage[] {
  if (!Array.isArray(raw)) return [];
  const valid: IncomingMessage[] = [];
  for (const item of raw.slice(-MAX_HISTORY_MESSAGES)) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if ((role === 'user' || role === 'assistant') && typeof content === 'string') {
      const trimmed = content.trim();
      if (trimmed.length > 0 && trimmed.length <= MAX_MESSAGE_LENGTH) {
        valid.push({ role, content: trimmed });
      }
    }
  }
  return valid;
}

function sendSseEvent(res: Response, payload: Record<string, unknown>): void {
  if (!res.writableEnded) {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req: Request, res: Response, next) => {
    res.setHeader('Permissions-Policy', 'microphone=(self)');
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  // Health & API configuration status (never exposes secret values)
  app.get('/api/status', (req: Request, res: Response) => {
    const apiKey = getApiKey();
    const cooldownSeconds = getPollinationsCooldownSeconds(getClientIp(req));
    console.log(`[ELVIS AI] GET /api/status keyPresent=${apiKey.length > 0} textModel=${TEXT_MODEL} imageModel=${IMAGE_MODEL} cooldown=${cooldownSeconds}s`);
    res.json({
      configured: apiKey.length > 0,
      textModel: TEXT_MODEL,
      textModelLabel: 'Gemini 3.5 Flash Lite',
      textReady: apiKey.length > 0,
      imageEnabled: true,
      imageProvider: 'pollinations-classic',
      imageModel: IMAGE_MODEL,
      imageModelLabel: IMAGE_MODEL_LABEL,
      imageCooldownSeconds: cooldownSeconds,
      message: apiKey.length > 0
        ? 'Gemini AI chat is connected. Free image generation uses Pollinations Classic (1 image per 45s).'
        : 'GEMINI_API_KEY is not configured yet for chat. Free image generation uses Pollinations Classic (1 image per 45s).',
    });
  });

  // Authoritative server clock synced to Africa/Dar_es_Salaam (prevents device clock spoofing)
  app.get('/api/server-time', (_req: Request, res: Response) => {
    const nowMs = Date.now();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      nowMs,
      timezone: TANZANIA_TIMEZONE,
      dateKey: getTanzaniaDateKey(nowMs),
      nextResetMs: getNextTanzaniaMidnightMs(nowMs),
      freeDailyLimit: FREE_DAILY_IMAGE_LIMIT,
      proDailyLimit: PRO_DAILY_IMAGE_LIMIT,
    });
  });

  // Authenticated daily credit balance endpoint
  app.get('/api/credits', async (req: Request, res: Response) => {
    const authResult = await verifyBearerToken(req);
    if (!authResult.decoded) {
      res.status(authResult.status || 401).json({
        code: 'UNAUTHORIZED',
        error: authResult.error || 'Authentication required.',
      });
      return;
    }
    const snap = getServerCreditSnapshot(authResult.decoded.uid);
    const cooldownSeconds = getPollinationsCooldownSeconds(getClientIp(req), snap.nowMs);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      plan: snap.plan,
      dateKey: snap.dateKey,
      usedImages: snap.usedImages,
      remaining: snap.remaining,
      limit: snap.limit,
      nextResetMs: snap.nextResetMs,
      nowMs: snap.nowMs,
      timezone: snap.timezone,
      imageCooldownSeconds: cooldownSeconds,
    });
  });

  // Fail-closed billing verification endpoint: NEVER activates Pro without verified payment
  app.post('/api/billing/verify', async (req: Request, res: Response) => {
    const authResult = await verifyBearerToken(req);
    if (!authResult.decoded) {
      res.status(authResult.status || 401).json({
        code: 'UNAUTHORIZED',
        error: authResult.error || 'Please sign in with Google first.',
      });
      return;
    }

    res.status(501).json({
      activated: false,
      code: 'PAYMENT_PROVIDER_NOT_CONFIGURED',
      error:
        'Pro membership cannot be activated without a verified payment. A payment gateway webhook (e.g., Stripe or Paystack) and server-side database IAM access must be configured before paid upgrades go live.',
    });
  });

  // AI Chat endpoint (returns valid JSON by default; supports optional SSE streaming)
  app.post('/api/chat', async (req: Request, res: Response) => {
    const reqId = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const startedAt = Date.now();
    const apiKeyPresent = getApiKey().length > 0;

    const body = req.body as {
      messages?: unknown;
      languageHint?: unknown;
      useSearch?: unknown;
      stream?: unknown;
    } | undefined;
    const messages = sanitizeHistory(body?.messages);

    const languageHint = typeof body?.languageHint === 'string' ? body.languageHint : 'auto';
    const useSearch = body?.useSearch === true;
    const wantStream = body?.stream === true;

    console.log(
      `[ELVIS AI ${reqId}] POST /api/chat start keyPresent=${apiKeyPresent} model=${TEXT_MODEL} messages=${messages.length} lang=${languageHint} search=${useSearch} stream=${wantStream}`,
    );

    if (messages.length === 0) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        error: 'Please enter a message before sending.',
      });
      return;
    }

    const lastMessage = messages[messages.length - 1];
    if (lastMessage.role !== 'user') {
      res.status(400).json({
        code: 'INVALID_INPUT',
        error: 'The latest message must come from the user.',
      });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      console.warn(`[ELVIS AI ${reqId}] Missing GEMINI_API_KEY`);
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: 'GEMINI_API_KEY is not configured on the server. Open Settings > Secrets in AI Studio and add your Gemini API key, then try again.',
      });
      return;
    }

    const extraInstruction =
      languageHint === 'sw'
        ? '\n\nLanguage preference: Respond in natural, clear Kiswahili unless the user explicitly asks for another language.'
        : languageHint === 'en'
          ? '\n\nLanguage preference: Respond in clear English unless the user explicitly asks for a translation or another language.'
          : '';

    const systemInstruction = SYSTEM_INSTRUCTION + extraInstruction;

    // Build stateless multi-turn input preserving prior context
    const input =
      messages.length === 1
        ? lastMessage.content
        : messages.map((m) => ({
            type: m.role === 'user' ? ('user_input' as const) : ('model_output' as const),
            content: [{ type: 'text' as const, text: m.content }],
          }));

    // Default reliable JSON response mode (fast, proxy-safe, never hangs on SSE buffering)
    if (!wantStream) {
      try {
        const interaction = await withTimeout(
          ai.interactions.create({
            model: TEXT_MODEL,
            input,
            system_instruction: systemInstruction,
            store: false as const,
            ...(useSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
          }),
          SERVER_REQUEST_TIMEOUT_MS,
          'Gemini API request',
        );

        const replyText = (interaction.output_text ?? '').trim();
        if (!replyText) {
          console.warn(`[ELVIS AI ${reqId}] Empty response after ${Date.now() - startedAt}ms`);
          res.status(502).json({
            code: 'EMPTY_RESPONSE',
            error: 'Gemini returned an empty response. Please rephrase your question and try again.',
          });
          return;
        }

        const seenSources = new Map<string, GroundingSource>();
        extractSourcesFromSteps(interaction.steps, seenSources);
        const sources = Array.from(seenSources.values()).slice(0, 8);

        console.log(
          `[ELVIS AI ${reqId}] OK ${Date.now() - startedAt}ms chars=${replyText.length} sources=${sources.length}`,
        );
        res.status(200).json({
          text: replyText,
          model: TEXT_MODEL,
          sources,
        });
      } catch (err) {
        const classified = classifyGeminiError(err);
        console.error(
          `[ELVIS AI ${reqId}] FAIL ${Date.now() - startedAt}ms code=${classified.code} msg=${sanitizeErrorDetail(err instanceof Error ? err.message : String(err))}`,
        );
        res.status(classified.status).json({
          code: classified.code,
          error:
            useSearch && classified.code === 'RESOURCE_EXHAUSTED'
              ? 'Google Search grounding reached the API quota limit for the current key. Turn off Web search to keep chatting, or select a billing-enabled key in Settings > Secrets.'
              : classified.message,
        });
      }
      return;
    }

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    if (!res.writableEnded) {
      res.write(': connected\n\n');
    }

    const executeStream = async (withSearch: boolean): Promise<{ emittedText: boolean; sources: GroundingSource[] }> => {
      const requestPayload = {
        model: TEXT_MODEL,
        input,
        system_instruction: systemInstruction,
        stream: true as const,
        store: false as const,
        ...(withSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
      };

      const stream = await withTimeout(
        ai.interactions.create(requestPayload),
        SERVER_REQUEST_TIMEOUT_MS,
        'Gemini stream request',
      );
      let emittedText = false;
      const seenSources = new Map<string, GroundingSource>();

      for await (const event of stream) {
        if (clientClosed || res.writableEnded) {
          break;
        }
        if (event.event_type === 'step.delta' && event.delta.type === 'text') {
          if (event.delta.text) {
            emittedText = true;
            sendSseEvent(res, { type: 'delta', text: event.delta.text });
          }
          const deltaAnns = (event.delta as { annotations?: unknown }).annotations;
          if (deltaAnns) {
            extractSourcesFromAnnotations(deltaAnns, seenSources);
          }
        } else if (event.event_type === 'interaction.completed') {
          const interactionObj = (event as { interaction?: { steps?: unknown } }).interaction;
          if (interactionObj?.steps) {
            extractSourcesFromSteps(interactionObj.steps, seenSources);
          }
        }
      }

      return { emittedText, sources: Array.from(seenSources.values()).slice(0, 8) };
    };

    try {
      let result: { emittedText: boolean; sources: GroundingSource[] };
      try {
        result = await executeStream(useSearch);
      } catch (firstErr) {
        // Retry once without search tool if upstream rejects the tool explicitly
        const msg = firstErr instanceof Error ? firstErr.message.toLowerCase() : '';
        if (
          useSearch &&
          !clientClosed &&
          (msg.includes('google_search') || msg.includes('tool'))
        ) {
          console.warn('[ELVIS AI /api/chat] Falling back without google_search tool:', firstErr instanceof Error ? firstErr.message : firstErr);
          result = await executeStream(false);
        } else {
          throw firstErr;
        }
      }

      if (!clientClosed && !res.writableEnded) {
        if (!result.emittedText) {
          sendSseEvent(res, {
            type: 'error',
            code: 'EMPTY_RESPONSE',
            error: 'No response text was returned for that prompt. Please rephrase and try again.',
          });
        } else {
          if (result.sources.length > 0) {
            sendSseEvent(res, { type: 'sources', sources: result.sources });
          }
          sendSseEvent(res, { type: 'done' });
        }
        res.end();
      }
    } catch (err) {
      if (!clientClosed && !res.writableEnded) {
        const classified = classifyGeminiError(err);
        console.error('[ELVIS AI /api/chat error]', classified.code, err instanceof Error ? err.message : err);
        const errorMessage =
          useSearch && classified.code === 'RESOURCE_EXHAUSTED'
            ? 'Google Search grounding reached the API quota limit for the current key. Turn off Web search to keep chatting, or select a billing-enabled key in Settings > Secrets.'
            : classified.message;
        sendSseEvent(res, {
          type: 'error',
          code: classified.code,
          error: errorMessage,
        });
        res.end();
      }
    }
  });

  // Real AI Image Generation endpoint via Pollinations AI Classic free endpoint
  // Enforces Firebase auth, 4 credits/user/Tanzania-day, and 1 image per 45 seconds per IP.
  app.post('/api/images', async (req: Request, res: Response) => {
    const reqId = `img_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const startedAt = Date.now();

    const authResult = await verifyBearerToken(req);
    if (!authResult.decoded) {
      res.status(authResult.status || 401).json({
        code: 'UNAUTHORIZED',
        error: authResult.error || 'Please sign in with Google to generate images.',
      });
      return;
    }

    const uid = authResult.decoded.uid;
    const clientIp = getClientIp(req);
    const body = req.body as { prompt?: unknown; count?: unknown; aspectRatio?: unknown } | undefined;
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
    const rawRatio = typeof body?.aspectRatio === 'string' ? body.aspectRatio : '1:1';
    const aspectRatio = ALLOWED_ASPECT_RATIOS.has(rawRatio) ? rawRatio : '1:1';
    const rawCount = typeof body?.count === 'number' ? Math.floor(body.count) : 1;

    if (!prompt) {
      res.status(400).json({
        code: 'INVALID_PROMPT',
        error: 'Please describe the image you want to create.',
      });
      return;
    }

    if (prompt.length > MAX_PROMPT_LENGTH) {
      res.status(400).json({
        code: 'PROMPT_TOO_LONG',
        error: `Please keep your image prompt under ${MAX_PROMPT_LENGTH} characters.`,
      });
      return;
    }

    // Pollinations Classic free endpoint allows 1 image per 45 seconds per IP
    if (rawCount > 1) {
      res.status(400).json({
        code: 'RATE_LIMIT_SINGLE_IMAGE',
        errorScope: 'provider_quota',
        error: 'The free Pollinations Classic endpoint generates 1 image per request (1 image every 45 seconds). Please select 1 image and try again. Your ELVIS AI daily credits were NOT used.',
      });
      return;
    }

    const count = 1;
    const nowMs = Date.now();
    const dateKey = getTanzaniaDateKey(nowMs);
    pruneOldLedgerEntries(dateKey);
    const ledgerKey = getLedgerKey(uid, dateKey);
    const snapBefore = getServerCreditSnapshot(uid, nowMs);

    // 1. Check ELVIS AI daily credit limit BEFORE contacting Pollinations
    if (snapBefore.availableForRequest < count) {
      res.status(402).json({
        code: 'CREDITS_EXHAUSTED',
        errorScope: 'app_credits',
        error:
          'You have used all 4 daily image credits for today (Tanzania time). Credits reset at midnight Africa/Dar_es_Salaam, or upgrade to Pro for higher daily limits. AI text chat remains available.',
        credits: {
          plan: snapBefore.plan,
          dateKey: snapBefore.dateKey,
          usedImages: snapBefore.usedImages,
          remaining: snapBefore.remaining,
          limit: snapBefore.limit,
          nextResetMs: snapBefore.nextResetMs,
          charged: 0,
        },
      });
      return;
    }

    // 2. Enforce Pollinations Classic 45-second per-IP rate limit BEFORE making upstream request
    const cooldownSeconds = getPollinationsCooldownSeconds(clientIp, nowMs);
    if (cooldownSeconds > 0) {
      res.status(429).json({
        code: 'PROVIDER_COOLDOWN',
        errorScope: 'provider_quota',
        providerModel: IMAGE_MODEL,
        retryAfterSeconds: cooldownSeconds,
        error: `Please wait ${cooldownSeconds} second${cooldownSeconds === 1 ? '' : 's'} before generating another image. Pollinations Classic allows 1 free image every 45 seconds per IP. Your ELVIS AI daily credits were NOT used.`,
        credits: {
          plan: snapBefore.plan,
          dateKey: snapBefore.dateKey,
          usedImages: snapBefore.usedImages,
          remaining: snapBefore.remaining,
          limit: snapBefore.limit,
          nextResetMs: snapBefore.nextResetMs,
          charged: 0,
        },
      });
      return;
    }

    // Reserve 1 credit and start the 45-second cooldown window right before sending the upstream request
    pendingReservations.set(ledgerKey, (pendingReservations.get(ledgerKey) ?? 0) + count);
    markPollinationsAttempt(clientIp, nowMs);
    let reservationReleased = false;
    const releaseReservation = () => {
      if (reservationReleased) return;
      reservationReleased = true;
      const nextPending = Math.max(0, (pendingReservations.get(ledgerKey) ?? 0) - count);
      if (nextPending === 0) {
        pendingReservations.delete(ledgerKey);
      } else {
        pendingReservations.set(ledgerKey, nextPending);
      }
    };

    const dims = ASPECT_DIMENSIONS[aspectRatio] ?? ASPECT_DIMENSIONS['1:1'];
    const seed = Math.floor(Math.random() * 2_000_000_000);
    const params = new URLSearchParams({
      width: String(dims.width),
      height: String(dims.height),
      model: 'flux',
      nologo: 'true',
      seed: String(seed),
    });
    const upstreamUrl = `${POLLINATIONS_BASE_URL}${encodeURIComponent(prompt)}?${params.toString()}`;

    console.log(
      `[ELVIS AI ${reqId}] POST /api/images start provider=${IMAGE_MODEL} ratio=${aspectRatio} size=${dims.width}x${dims.height} dateKey=${dateKey} remBefore=${snapBefore.remaining}`,
    );

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), POLLINATIONS_TIMEOUT_MS);

    try {
      const upstream = await fetch(upstreamUrl, {
        method: 'GET',
        headers: {
          'User-Agent': 'ELVIS-AI/1.0',
          Accept: 'image/jpeg,image/png,image/webp,*/*',
        },
        signal: controller.signal,
      });

      const contentTypeHeader = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      const modelUsed = (upstream.headers.get('x-model-used') || 'classic').trim().slice(0, 60);

      if (!upstream.ok) {
        releaseReservation();
        const errBody = contentTypeHeader.startsWith('image/')
          ? ''
          : sanitizeErrorDetail(await upstream.text().catch(() => ''));
        const snapFail = getServerCreditSnapshot(uid, Date.now());
        const isRateLimited = upstream.status === 429;
        const isPaymentRequired = upstream.status === 402;
        console.error(
          `[ELVIS AI ${reqId}] FAIL ${Date.now() - startedAt}ms status=${upstream.status} type=${contentTypeHeader} charged=0 msg=${errBody || '(binary image error response)'}`,
        );
        res.status(isRateLimited ? 429 : isPaymentRequired ? 402 : 502).json({
          code: isRateLimited
            ? 'PROVIDER_RATE_LIMIT'
            : isPaymentRequired
              ? 'PROVIDER_BILLING_REQUIRED'
              : 'PROVIDER_ERROR',
          errorScope: isRateLimited
            ? 'provider_quota'
            : isPaymentRequired
              ? 'provider_billing'
              : 'upstream',
          providerModel: IMAGE_MODEL,
          retryAfterSeconds: getPollinationsCooldownSeconds(clientIp, Date.now()),
          error: isRateLimited
            ? 'Pollinations Classic rate limit was reached (1 image per 45 seconds per IP). Please wait 45 seconds and try again. Your ELVIS AI daily credits were NOT used.'
            : isPaymentRequired
              ? `Pollinations Classic returned HTTP 402 (free-tier IP quota or payment required for this server right now). No paid billing was enabled, and your ELVIS AI daily credits were NOT used.`
              : `Pollinations Classic returned HTTP ${upstream.status}${errBody ? `: ${errBody}` : '.'} Your ELVIS AI daily credits were NOT used.`,
          credits: {
            plan: snapFail.plan,
            dateKey: snapFail.dateKey,
            usedImages: snapFail.usedImages,
            remaining: snapFail.remaining,
            limit: snapFail.limit,
            nextResetMs: snapFail.nextResetMs,
            charged: 0,
          },
        });
        return;
      }

      if (!contentTypeHeader.startsWith('image/')) {
        releaseReservation();
        const preview = sanitizeErrorDetail(await upstream.text().catch(() => ''));
        const snapFail = getServerCreditSnapshot(uid, Date.now());
        console.error(
          `[ELVIS AI ${reqId}] NON_IMAGE ${Date.now() - startedAt}ms type=${contentTypeHeader} charged=0 preview=${preview}`,
        );
        res.status(502).json({
          code: 'INVALID_IMAGE_RESPONSE',
          errorScope: 'upstream',
          providerModel: IMAGE_MODEL,
          retryAfterSeconds: getPollinationsCooldownSeconds(clientIp, Date.now()),
          error: `Pollinations Classic did not return an image (received ${contentTypeHeader || 'unknown content'}). Your ELVIS AI daily credits were NOT used.`,
          credits: {
            plan: snapFail.plan,
            dateKey: snapFail.dateKey,
            usedImages: snapFail.usedImages,
            remaining: snapFail.remaining,
            limit: snapFail.limit,
            nextResetMs: snapFail.nextResetMs,
            charged: 0,
          },
        });
        return;
      }

      const arrayBuf = await upstream.arrayBuffer();
      const imageBuf = Buffer.from(arrayBuf);
      const allowedMime =
        contentTypeHeader === 'image/png' || contentTypeHeader === 'image/webp' || contentTypeHeader === 'image/jpeg'
          ? contentTypeHeader
          : 'image/jpeg';

      if (
        imageBuf.length < MIN_VALID_IMAGE_BYTES ||
        imageBuf.length > MAX_VALID_IMAGE_BYTES ||
        !hasValidImageMagicBytes(imageBuf, allowedMime)
      ) {
        releaseReservation();
        const snapFail = getServerCreditSnapshot(uid, Date.now());
        console.error(
          `[ELVIS AI ${reqId}] BAD_IMAGE_BYTES ${Date.now() - startedAt}ms bytes=${imageBuf.length} type=${allowedMime} charged=0`,
        );
        res.status(502).json({
          code: 'INVALID_IMAGE_DATA',
          errorScope: 'upstream',
          providerModel: IMAGE_MODEL,
          retryAfterSeconds: getPollinationsCooldownSeconds(clientIp, Date.now()),
          error: 'Pollinations Classic returned incomplete or invalid image data. Your ELVIS AI daily credits were NOT used.',
          credits: {
            plan: snapFail.plan,
            dateKey: snapFail.dateKey,
            usedImages: snapFail.usedImages,
            remaining: snapFail.remaining,
            limit: snapFail.limit,
            nextResetMs: snapFail.nextResetMs,
            charged: 0,
          },
        });
        return;
      }

      // Valid real image verified — commit 1 credit deduction atomically
      const currentUsed = Math.max(0, dailyUsageLedger.get(ledgerKey) ?? 0);
      const nextUsed = Math.min(FREE_DAILY_IMAGE_LIMIT, currentUsed + count);
      dailyUsageLedger.set(ledgerKey, nextUsed);
      releaseReservation();

      const snapAfter = getServerCreditSnapshot(uid, Date.now());
      const nextCooldown = getPollinationsCooldownSeconds(clientIp, Date.now());
      console.log(
        `[ELVIS AI ${reqId}] OK ${Date.now() - startedAt}ms bytes=${imageBuf.length} mime=${allowedMime} modelUsed=${modelUsed} charged=1 remAfter=${snapAfter.remaining}`,
      );

      res.status(200).json({
        images: [
          {
            url: `data:${allowedMime};base64,${imageBuf.toString('base64')}`,
            mimeType: allowedMime,
          },
        ],
        model: IMAGE_MODEL,
        providerModelUsed: modelUsed,
        aspectRatio,
        cooldownSeconds: nextCooldown,
        credits: {
          plan: snapAfter.plan,
          dateKey: snapAfter.dateKey,
          usedImages: snapAfter.usedImages,
          remaining: snapAfter.remaining,
          limit: snapAfter.limit,
          nextResetMs: snapAfter.nextResetMs,
          charged: count,
        },
      });
    } catch (err) {
      releaseReservation();
      const snapErr = getServerCreditSnapshot(uid, Date.now());
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      const detail = sanitizeErrorDetail(err instanceof Error ? err.message : String(err));
      console.error(
        `[ELVIS AI ${reqId}] ERROR ${Date.now() - startedAt}ms timeout=${isTimeout} charged=0 msg=${detail}`,
      );
      res.status(isTimeout ? 504 : 502).json({
        code: isTimeout ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR',
        errorScope: 'upstream',
        providerModel: IMAGE_MODEL,
        retryAfterSeconds: getPollinationsCooldownSeconds(clientIp, Date.now()),
        error: isTimeout
          ? 'Pollinations Classic took too long to generate the image (45s timeout). Please wait and try again. Your ELVIS AI daily credits were NOT used.'
          : `Could not reach Pollinations Classic (${detail}). Your ELVIS AI daily credits were NOT used.`,
        credits: {
          plan: snapErr.plan,
          dateKey: snapErr.dateKey,
          usedImages: snapErr.usedImages,
          remaining: snapErr.remaining,
          limit: snapErr.limit,
          nextResetMs: snapErr.nextResetMs,
          charged: 0,
        },
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // Download real Android Studio Kotlin/Compose project ZIP archive (not a compiled APK)
  app.get('/api/android-project.zip', (_req: Request, res: Response) => {
    const downloadsDir = path.resolve(__dirname, 'public', 'downloads');
    const zipPath = path.resolve(downloadsDir, 'ELVIS-AI-Android-Project.zip');
    if (!zipPath.startsWith(downloadsDir + path.sep) || !fs.existsSync(zipPath)) {
      res.status(404).json({
        code: 'ARCHIVE_NOT_FOUND',
        error: 'Android Studio project ZIP archive has not been generated yet.',
      });
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="ELVIS-AI-Android-Project.zip"');
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(zipPath);
  });

  // Handle unknown /api routes cleanly
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ code: 'NOT_FOUND', error: 'API endpoint not found.' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ELVIS AI server listening on 0.0.0.0:${PORT} (NODE_ENV=${process.env.NODE_ENV || 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ELVIS AI server:', err);
  process.exit(1);
});
