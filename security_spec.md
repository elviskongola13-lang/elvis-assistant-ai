# ELVIS AI Security Specification (Credits & Subscription System)

## 1. Data Invariants
1. **Default Free Plan**: Every new account in `/users/{userId}` MUST be initialized with `plan == "free"` and `dailyImageLimit == 4`. Clients may NEVER set or modify `plan`, `dailyImageLimit`, `proVerifiedPaymentId`, or `proExpiresAt`.
2. **Verified Payment Only**: `/subscriptions/{userId}` is strictly read-only to client SDKs (`allow write: if false`). Pro membership cannot be activated without a verified payment written by a trusted backend.
3. **Owner & PII Isolation**: Users may only read and write documents under their own `userId` (`request.auth.uid == userId`). Email PII lives exclusively in `/users/{userId}/private/info` and is never exposed to other users.
4. **Tanzania Timezone Enforcement (`Africa/Dar_es_Salaam`, UTC+3)**: Every document in `/users/{userId}/dailyUsage/{dateKey}` MUST have `dateKey` equal to the server's `request.time + 3h` formatted as `YYYY-MM-DD`. Changing the device clock or submitting past/future dates is rejected.
5. **Monotonic Non-Negative Credits**: `usedImages` is always an integer with `0 <= usedImages <= limit`. On updates, `usedImages` may only increase by `1..4` credits per atomic write — never decrease, reset, or go negative.
6. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps must strictly equal `request.time`.
7. **Append-Only Audit Log**: `/users/{userId}/creditTransactions/{txId}` records are immutable (`allow update, delete: if false`) and limited to `1..4` credits per entry with `dateKey` matching Tanzania server time.
8. **No Shadow Fields**: Every `create` verifies exact required + allowed keys via `hasAll` and `hasOnly`. Every `update` restricts changes via `diff(existing()).affectedKeys().hasOnly(...)`.
9. **Path Hardening**: All document IDs are validated against `^[a-zA-Z0-9_\-]+$` (and `YYYY-MM-DD` for `dateKey`) with bounded lengths.
10. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Promote to Pro on Signup (`POST /users/u1`)**: `{ uid: "u1", displayName: "Eve", plan: "pro", dailyImageLimit: 999, createdAt: serverTime, updatedAt: serverTime }` -> `PERMISSION_DENIED`.
2. **Self-Promote to Pro on Update (`PATCH /users/u1`)**: `{ plan: "pro", dailyImageLimit: 50, updatedAt: serverTime }` -> `PERMISSION_DENIED`.
3. **Fake Verified Subscription (`SET /subscriptions/u1`)**: `{ uid: "u1", plan: "pro", status: "active", dailyImageLimit: 50, updatedAt: serverTime }` -> `PERMISSION_DENIED`.
4. **Reset Daily Credits to Zero (`PATCH /users/u1/dailyUsage/2026-12-29`)**: `{ usedImages: 0, updatedAt: serverTime }` (when existing is `4`) -> `PERMISSION_DENIED`.
5. **Negative Credit Usage (`SET /users/u1/dailyUsage/2026-12-29`)**: `{ uid: "u1", dateKey: "2026-12-29", usedImages: -10, limit: 4, createdAt: serverTime, updatedAt: serverTime }` -> `PERMISSION_DENIED`.
6. **Device Clock Spoof / Future Date (`SET /users/u1/dailyUsage/2099-01-01`)**: `{ uid: "u1", dateKey: "2099-01-01", usedImages: 0, limit: 4, createdAt: serverTime, updatedAt: serverTime }` -> `PERMISSION_DENIED`.
7. **Exceed Daily Limit (`PATCH /users/u1/dailyUsage/2026-12-29`)**: `{ usedImages: 5, updatedAt: serverTime }` (when `limit` is `4`) -> `PERMISSION_DENIED`.
8. **Raise Own Daily Limit (`PATCH /users/u1/dailyUsage/2026-12-29`)**: `{ limit: 100, updatedAt: serverTime }` -> `PERMISSION_DENIED`.
9. **Cross-User PII Read (`GET /users/victim/private/info` as `attacker`)**: -> `PERMISSION_DENIED`.
10. **Shadow Field Injection (`SET /users/u1`)**: `{ uid: "u1", displayName: "Eve", plan: "free", dailyImageLimit: 4, isAdmin: true, createdAt: serverTime, updatedAt: serverTime }` -> `PERMISSION_DENIED`.
11. **Unverified Email Write (`SET /users/u1` with `email_verified: false`)**: -> `PERMISSION_DENIED`.
12. **Tamper / Delete Credit Transaction (`DELETE /users/u1/creditTransactions/tx1`)**: -> `PERMISSION_DENIED`.
