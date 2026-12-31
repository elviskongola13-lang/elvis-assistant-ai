import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type User } from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  runTransaction,
  serverTimestamp,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { FREE_DAILY_IMAGE_LIMIT } from '../utils/credits';
import type { ImageAspectRatio, SubscriptionPlan } from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

function sanitizeDisplayName(raw: string | null | undefined, email: string | null | undefined): string {
  const candidate = (raw || email?.split('@')[0] || 'ELVIS User').trim().slice(0, 80);
  return candidate.length > 0 ? candidate : 'ELVIS User';
}

function sanitizeEmail(raw: string | null | undefined): string {
  return (raw || 'unknown@example.com').trim().slice(0, 160);
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

/**
 * Ensures the signed-in user's profile (free tier, 4 daily credits) and isolated PII
 * document exist in Firestore. Never modifies plan or subscription fields on existing docs.
 */
export async function ensureUserAccount(user: User): Promise<void> {
  const uid = sanitizeId(user.uid);
  const profilePath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;

  let exists = false;
  try {
    const snap = await getDoc(doc(db, profilePath));
    exists = snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, profilePath);
  }

  if (exists) return;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, profilePath), {
      uid,
      displayName: sanitizeDisplayName(user.displayName, user.email),
      plan: 'free',
      dailyImageLimit: FREE_DAILY_IMAGE_LIMIT,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, privatePath), {
      uid,
      email: sanitizeEmail(user.email),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, profilePath);
  }
}

export interface FirestoreAccountSnapshot {
  plan: SubscriptionPlan;
  dailyLimit: number;
  usedImages: number;
  remaining: number;
  dateKey: string;
  proExpiresAt: string | null;
}

/**
 * Loads authoritative subscription status and today's Tanzania usage from Firestore.
 */
export async function fetchUserAccountSnapshot(
  rawUid: string,
  dateKey: string,
  serverNowMs: number,
): Promise<FirestoreAccountSnapshot> {
  const uid = sanitizeId(rawUid);
  const subPath = `subscriptions/${uid}`;
  const usagePath = `users/${uid}/dailyUsage/${dateKey}`;

  let plan: SubscriptionPlan = 'free';
  let dailyLimit = FREE_DAILY_IMAGE_LIMIT;
  let proExpiresAt: string | null = null;
  let usedImages = 0;

  try {
    const [subSnap, usageSnap] = await Promise.all([
      getDoc(doc(db, subPath)).catch((err) => {
        handleFirestoreError(err, OperationType.GET, subPath);
      }),
      getDoc(doc(db, usagePath)).catch((err) => {
        handleFirestoreError(err, OperationType.GET, usagePath);
      }),
    ]);

    if (subSnap.exists()) {
      const sub = subSnap.data();
      const expiresTs = sub.expiresAt as Timestamp | undefined;
      const expiresMs = expiresTs && typeof expiresTs.toMillis === 'function' ? expiresTs.toMillis() : 0;
      const isProActive =
        sub.plan === 'pro' &&
        sub.status === 'active' &&
        typeof sub.dailyImageLimit === 'number' &&
        sub.dailyImageLimit > FREE_DAILY_IMAGE_LIMIT &&
        expiresMs > serverNowMs;

      if (isProActive) {
        plan = 'pro';
        dailyLimit = Math.min(500, Math.floor(sub.dailyImageLimit));
        proExpiresAt = new Date(expiresMs).toISOString();
      }
    }

    if (usageSnap.exists()) {
      const usage = usageSnap.data();
      if (typeof usage.usedImages === 'number' && usage.usedImages >= 0) {
        usedImages = Math.min(dailyLimit, Math.floor(usage.usedImages));
      }
    }
  } catch (err) {
    // Re-throw structured error
    throw err;
  }

  return {
    plan,
    dailyLimit,
    usedImages,
    remaining: Math.max(0, dailyLimit - usedImages),
    dateKey,
    proExpiresAt,
  };
}

/**
 * Atomically records a successful image generation deduction in Firestore.
 * Guaranteed monotonic, non-negative, and paired with an immutable audit entry.
 */
export async function recordSuccessfulImageCharge(params: {
  uid: string;
  dateKey: string;
  creditsUsed: number;
  dailyLimit: number;
  aspectRatio: ImageAspectRatio;
  model: string;
}): Promise<number> {
  const uid = sanitizeId(params.uid);
  const creditsUsed = Math.max(1, Math.min(4, Math.floor(params.creditsUsed)));
  const dailyLimit = Math.max(FREE_DAILY_IMAGE_LIMIT, Math.min(500, Math.floor(params.dailyLimit)));
  const txId = sanitizeId(`tx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`);
  const usagePath = `users/${uid}/dailyUsage/${params.dateKey}`;
  const txPath = `users/${uid}/creditTransactions/${txId}`;
  const modelName = params.model.trim().slice(0, 80) || 'pollinations-classic';

  try {
    return await runTransaction(db, async (tx) => {
      const usageRef = doc(db, usagePath);
      const txRef = doc(db, txPath);
      const usageSnap = await tx.get(usageRef);

      let nextUsed = creditsUsed;
      if (usageSnap.exists()) {
        const currentUsedRaw = usageSnap.data().usedImages;
        const currentUsed =
          typeof currentUsedRaw === 'number' && currentUsedRaw >= 0
            ? Math.floor(currentUsedRaw)
            : 0;
        nextUsed = Math.min(dailyLimit, currentUsed + creditsUsed);
        if (nextUsed <= currentUsed) {
          throw new Error('Daily image credit limit reached.');
        }
        tx.update(usageRef, {
          usedImages: nextUsed,
          limit: dailyLimit,
          lastChargeId: txId,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(usageRef, {
          uid,
          dateKey: params.dateKey,
          usedImages: Math.min(dailyLimit, creditsUsed),
          limit: dailyLimit,
          lastChargeId: txId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(txRef, {
        uid,
        dateKey: params.dateKey,
        creditsUsed,
        imageCount: creditsUsed,
        aspectRatio: params.aspectRatio,
        model: modelName,
        createdAt: serverTimestamp(),
      });

      return nextUsed;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, usagePath);
  }
}
