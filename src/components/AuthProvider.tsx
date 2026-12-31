import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  auth,
  ensureUserAccount,
  fetchUserAccountSnapshot,
  googleProvider,
  recordSuccessfulImageCharge,
} from '../lib/firebase';
import { fetchBackendCredits, fetchServerTime } from '../utils/api';
import {
  FREE_DAILY_IMAGE_LIMIT,
  getNextTanzaniaMidnightMs,
  getTanzaniaDateKey,
  PRO_DAILY_IMAGE_LIMIT,
} from '../utils/credits';
import type {
  AccountCreditState,
  CreditSummary,
  ImageAspectRatio,
} from '../types';

interface ServerClockState {
  offsetMs: number;
  dateKey: string;
  nextResetMs: number;
  freeDailyLimit: number;
  proDailyLimit: number;
  synced: boolean;
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
  clearAuthError: () => void;
  account: AccountCreditState;
  serverClock: ServerClockState;
  getAuthoritativeNowMs: () => number;
  refreshAccount: () => Promise<void>;
  applyServerCredits: (summary: CreditSummary) => void;
  recordCharge: (params: {
    creditsUsed: number;
    aspectRatio: ImageAspectRatio;
    model: string;
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const initialNow = Date.now();
  const [serverClock, setServerClock] = useState<ServerClockState>(() => ({
    offsetMs: 0,
    dateKey: getTanzaniaDateKey(initialNow),
    nextResetMs: getNextTanzaniaMidnightMs(initialNow),
    freeDailyLimit: FREE_DAILY_IMAGE_LIMIT,
    proDailyLimit: PRO_DAILY_IMAGE_LIMIT,
    synced: false,
  }));

  const [account, setAccount] = useState<AccountCreditState>(() => ({
    plan: 'free',
    dateKey: getTanzaniaDateKey(initialNow),
    usedImages: 0,
    remaining: FREE_DAILY_IMAGE_LIMIT,
    limit: FREE_DAILY_IMAGE_LIMIT,
    proExpiresAt: null,
    loading: false,
    error: null,
  }));

  const offsetRef = useRef(0);

  const getAuthoritativeNowMs = useCallback(() => {
    return Date.now() + offsetRef.current;
  }, []);

  const syncServerTime = useCallback(async (): Promise<ServerClockState> => {
    try {
      const info = await fetchServerTime();
      const offsetMs = info.nowMs - Date.now();
      offsetRef.current = offsetMs;
      const next: ServerClockState = {
        offsetMs,
        dateKey: info.dateKey,
        nextResetMs: info.nextResetMs,
        freeDailyLimit: info.freeDailyLimit,
        proDailyLimit: info.proDailyLimit,
        synced: true,
      };
      setServerClock(next);
      return next;
    } catch {
      const now = Date.now() + offsetRef.current;
      const fallback: ServerClockState = {
        offsetMs: offsetRef.current,
        dateKey: getTanzaniaDateKey(now),
        nextResetMs: getNextTanzaniaMidnightMs(now),
        freeDailyLimit: FREE_DAILY_IMAGE_LIMIT,
        proDailyLimit: PRO_DAILY_IMAGE_LIMIT,
        synced: false,
      };
      setServerClock(fallback);
      return fallback;
    }
  }, []);

  const loadAccountForUser = useCallback(
    async (targetUser: User | null) => {
      const clock = await syncServerTime();
      if (!targetUser) {
        setAccount({
          plan: 'free',
          dateKey: clock.dateKey,
          usedImages: 0,
          remaining: clock.freeDailyLimit,
          limit: clock.freeDailyLimit,
          proExpiresAt: null,
          loading: false,
          error: null,
        });
        return;
      }

      setAccount((prev) => ({ ...prev, loading: true, error: null }));
      const serverNow = Date.now() + offsetRef.current;

      try {
        await ensureUserAccount(targetUser);
        const [snapshot, token] = await Promise.all([
          fetchUserAccountSnapshot(targetUser.uid, clock.dateKey, serverNow),
          targetUser.getIdToken().catch(() => null),
        ]);

        let effectiveUsed = snapshot.usedImages;
        const effectiveLimit = snapshot.dailyLimit;

        // Reconcile with backend ledger (take max used so refreshing never resets credits)
        if (token) {
          try {
            const backend = await fetchBackendCredits(token);
            if (backend.dateKey === clock.dateKey) {
              effectiveUsed = Math.max(effectiveUsed, backend.usedImages);
            }
          } catch {
            // Firestore snapshot remains authoritative if backend credits call briefly fails
          }
        }

        const clampedUsed = Math.min(effectiveLimit, Math.max(0, effectiveUsed));
        setAccount({
          plan: snapshot.plan,
          dateKey: clock.dateKey,
          usedImages: clampedUsed,
          remaining: Math.max(0, effectiveLimit - clampedUsed),
          limit: effectiveLimit,
          proExpiresAt: snapshot.proExpiresAt,
          loading: false,
          error: null,
        });
      } catch (err) {
        let readable = 'Could not load your daily image credit balance.';
        if (err instanceof Error && err.message) {
          try {
            const parsed = JSON.parse(err.message) as { error?: string };
            if (parsed?.error) readable = parsed.error;
          } catch {
            readable = err.message;
          }
        }
        setAccount((prev) => ({
          ...prev,
          dateKey: clock.dateKey,
          loading: false,
          error: readable,
        }));
      }
    },
    [syncServerTime],
  );

  // Subscribe to Firebase Auth changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      void loadAccountForUser(nextUser);
    });
    return unsubscribe;
  }, [loadAccountForUser]);

  // Schedule automatic credit refresh right after Tanzania midnight (server clock)
  useEffect(() => {
    const delayMs = Math.max(1500, serverClock.nextResetMs - (Date.now() + offsetRef.current) + 1500);
    // Cap setTimeout to 24h + 10s so Node/browser timers never overflow
    const cappedDelay = Math.min(delayMs, 24 * 60 * 60 * 1000 + 10_000);
    const timer = setTimeout(() => {
      void loadAccountForUser(auth.currentUser);
    }, cappedDelay);
    return () => clearTimeout(timer);
  }, [serverClock.nextResetMs, loadAccountForUser]);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Your browser blocked the Google sign-in popup. Please allow popups and try again.');
      } else {
        setAuthError(
          err instanceof Error ? err.message : 'Google sign-in failed. Please try again.',
        );
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    try {
      await signOut(auth);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not sign out right now.');
    }
  }, []);

  const getIdToken = useCallback(async (): Promise<string | null> => {
    if (!auth.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }, []);

  const refreshAccount = useCallback(async () => {
    await loadAccountForUser(auth.currentUser);
  }, [loadAccountForUser]);

  const applyServerCredits = useCallback((summary: CreditSummary) => {
    setAccount((prev) => {
      const limit = prev.plan === 'pro' ? Math.max(prev.limit, summary.limit) : summary.limit;
      const used = Math.min(limit, Math.max(0, summary.usedImages));
      return {
        ...prev,
        dateKey: summary.dateKey,
        usedImages: used,
        limit,
        remaining: Math.max(0, limit - used),
      };
    });
    if (summary.nextResetMs) {
      setServerClock((prev) => ({
        ...prev,
        dateKey: summary.dateKey,
        nextResetMs: summary.nextResetMs,
      }));
    }
  }, []);

  const recordCharge = useCallback(
    async (params: { creditsUsed: number; aspectRatio: ImageAspectRatio; model: string }) => {
      const current = auth.currentUser;
      if (!current) return;
      const nextUsed = await recordSuccessfulImageCharge({
        uid: current.uid,
        dateKey: serverClock.dateKey,
        creditsUsed: params.creditsUsed,
        dailyLimit: account.limit,
        aspectRatio: params.aspectRatio,
        model: params.model,
      });
      setAccount((prev) => {
        const safeUsed = Math.min(prev.limit, Math.max(0, nextUsed));
        return {
          ...prev,
          usedImages: safeUsed,
          remaining: Math.max(0, prev.limit - safeUsed),
        };
      });
    },
    [account.limit, serverClock.dateKey],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      signingIn,
      authError,
      signInWithGoogle,
      signOutUser,
      getIdToken,
      clearAuthError: () => setAuthError(null),
      account,
      serverClock,
      getAuthoritativeNowMs,
      refreshAccount,
      applyServerCredits,
      recordCharge,
    }),
    [
      user,
      authReady,
      signingIn,
      authError,
      signInWithGoogle,
      signOutUser,
      getIdToken,
      account,
      serverClock,
      getAuthoritativeNowMs,
      refreshAccount,
      applyServerCredits,
      recordCharge,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return ctx;
}
