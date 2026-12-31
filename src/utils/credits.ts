export const TANZANIA_TIMEZONE = 'Africa/Dar_es_Salaam';
export const EAT_OFFSET_MS = 3 * 60 * 60 * 1000; // UTC+3 year-round (no DST)
export const FREE_DAILY_IMAGE_LIMIT = 4;
export const PRO_DAILY_IMAGE_LIMIT = 50;
export const MAX_IMAGES_PER_REQUEST = 4;

/**
 * Formats a UTC millisecond timestamp into YYYY-MM-DD in Africa/Dar_es_Salaam (UTC+3).
 */
export function getTanzaniaDateKey(utcMs: number): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TANZANIA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date(utcMs));
}

/**
 * Computes the UTC epoch millisecond of the next midnight (00:00:00.000 EAT)
 * in Africa/Dar_es_Salaam (UTC+3, no DST).
 */
export function getNextTanzaniaMidnightMs(utcMs: number): number {
  const shiftedMs = utcMs + EAT_OFFSET_MS;
  const shiftedDate = new Date(shiftedMs);
  const nextMidnightShifted = Date.UTC(
    shiftedDate.getUTCFullYear(),
    shiftedDate.getUTCMonth(),
    shiftedDate.getUTCDate() + 1,
    0,
    0,
    0,
    0,
  );
  return nextMidnightShifted - EAT_OFFSET_MS;
}

/**
 * Formats remaining milliseconds into HH:MM:SS for the daily credit reset countdown.
 */
export function formatCountdown(remainingMs: number): string {
  const clamped = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

export interface AtomicDeductionResult {
  allowed: boolean;
  newUsed: number;
  charged: number;
  remaining: number;
  reason?: string;
}

/**
 * Evaluates whether a batch of `requestedCount` images can be reserved/charged.
 * Guarantees non-negative remaining credits and all-or-nothing deduction.
 */
export function computeAtomicDeduction(
  usedImages: number,
  dailyLimit: number,
  requestedCount: number,
  succeededCount: number,
): AtomicDeductionResult {
  const safeLimit = Math.max(0, Math.floor(dailyLimit));
  const safeUsed = Math.min(safeLimit, Math.max(0, Math.floor(usedImages)));
  const currentRemaining = Math.max(0, safeLimit - safeUsed);
  const safeRequested = Math.max(1, Math.min(MAX_IMAGES_PER_REQUEST, Math.floor(requestedCount)));

  if (currentRemaining < safeRequested) {
    return {
      allowed: false,
      newUsed: safeUsed,
      charged: 0,
      remaining: currentRemaining,
      reason:
        currentRemaining === 0
          ? 'Daily image credits exhausted. Upgrade to Pro for higher limits or wait for the midnight Tanzania time reset.'
          : `You have ${currentRemaining} image credit${currentRemaining === 1 ? '' : 's'} left today, which is not enough for ${safeRequested} images.`,
    };
  }

  // Only deduct if EVERY requested image succeeded
  if (succeededCount !== safeRequested) {
    return {
      allowed: true,
      newUsed: safeUsed,
      charged: 0,
      remaining: currentRemaining,
      reason: 'Image generation did not complete for all requested images, so no credits were deducted.',
    };
  }

  const nextUsed = Math.min(safeLimit, safeUsed + safeRequested);
  return {
    allowed: true,
    newUsed: nextUsed,
    charged: safeRequested,
    remaining: Math.max(0, safeLimit - nextUsed),
  };
}
