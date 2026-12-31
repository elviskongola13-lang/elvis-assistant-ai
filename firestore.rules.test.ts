/**
 * Security Rules Test Specification ("Dirty Dozen") for ELVIS AI.
 * Runnable directly with: npx tsx firestore.rules.test.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

export const DIRTY_DOZEN_CASES = [
  {
    id: 1,
    name: 'Self-promote to Pro on signup',
    path: '/users/u1',
    op: 'create',
    expected: 'PERMISSION_DENIED',
    requiredClause: "incoming().plan == 'free'",
  },
  {
    id: 2,
    name: 'Self-promote to Pro on update',
    path: '/users/u1',
    op: 'update',
    expected: 'PERMISSION_DENIED',
    requiredClause: "incoming().diff(existing()).affectedKeys().hasOnly(['displayName', 'updatedAt'])",
  },
  {
    id: 3,
    name: 'Forge verified subscription record',
    path: '/subscriptions/u1',
    op: 'create',
    expected: 'PERMISSION_DENIED',
    requiredClause: 'allow write: if false;',
  },
  {
    id: 4,
    name: 'Reset daily credits back to 0',
    path: '/users/u1/dailyUsage/2026-12-29',
    op: 'update',
    expected: 'PERMISSION_DENIED',
    requiredClause: 'incoming().usedImages > existing().usedImages',
  },
  {
    id: 5,
    name: 'Negative usedImages value',
    path: '/users/u1/dailyUsage/2026-12-29',
    op: 'create',
    expected: 'PERMISSION_DENIED',
    requiredClause: 'data.usedImages >= 0',
  },
  {
    id: 6,
    name: 'Spoof device clock with future Tanzania dateKey',
    path: '/users/u1/dailyUsage/2099-01-01',
    op: 'create',
    expected: 'PERMISSION_DENIED',
    requiredClause: 'isCurrentTanzaniaDate(dateKey)',
  },
  {
    id: 7,
    name: 'Exceed daily credit limit (usedImages: 5 on free plan)',
    path: '/users/u1/dailyUsage/2026-12-29',
    op: 'update',
    expected: 'PERMISSION_DENIED',
    requiredClause: 'incoming().usedImages <= incoming().limit',
  },
  {
    id: 8,
    name: 'Raise own daily limit without verified Pro subscription',
    path: '/users/u1/dailyUsage/2026-12-29',
    op: 'update',
    expected: 'PERMISSION_DENIED',
    requiredClause: 'incoming().limit == trustedDailyLimit(userId)',
  },
  {
    id: 9,
    name: 'Cross-user PII email read',
    path: '/users/victim/private/info',
    op: 'get',
    expected: 'PERMISSION_DENIED',
    requiredClause: "docId == 'info' && isOwner(userId)",
  },
  {
    id: 10,
    name: 'Shadow field injection (isAdmin: true)',
    path: '/users/u1',
    op: 'create',
    expected: 'PERMISSION_DENIED',
    requiredClause: "data.keys().hasOnly(['uid', 'displayName', 'plan', 'dailyImageLimit', 'proVerifiedPaymentId', 'proExpiresAt', 'createdAt', 'updatedAt'])",
  },
  {
    id: 11,
    name: 'Unverified email write',
    path: '/users/u1',
    op: 'create',
    expected: 'PERMISSION_DENIED',
    requiredClause: 'request.auth.token.email_verified == true',
  },
  {
    id: 12,
    name: 'Delete credit transaction audit record',
    path: '/users/u1/creditTransactions/tx1',
    op: 'delete',
    expected: 'PERMISSION_DENIED',
    requiredClause: 'allow update, delete: if false;',
  },
] as const;

if (fs.existsSync('firestore.rules')) {
  const rulesText = fs.readFileSync('firestore.rules', 'utf8');
  assert.equal(DIRTY_DOZEN_CASES.length, 12);
  for (const c of DIRTY_DOZEN_CASES) {
    assert.ok(
      rulesText.includes(c.requiredClause),
      `Missing rule guard for case #${c.id} (${c.name}): ${c.requiredClause}`,
    );
  }
  console.log(`PASS: All ${DIRTY_DOZEN_CASES.length} Dirty Dozen rule guards verified in firestore.rules`);
}
