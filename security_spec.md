# Security Specification — Eldras6 Kos Management

## 1. Data Invariants
1. Every document in `/users/{userId}/transactions/{transactionId}` and `/users/{userId}/settings/{settingId}` must belong to the authenticated, email-verified user (`request.auth.uid == userId`), and its parent `/users/{userId}` document must exist (Master Gate).
2. `ownerId` and `createdAt` are immutable once written; `createdAt` and `updatedAt` must equal `request.time`.
3. `roomType` is strictly `AC` or `NON_AC`; `occupancy` is strictly `1 Orang` or `>1 Orang`; `durationType` is strictly `harian`, `mingguan`, or `bulanan`.
4. Once `checkedOutDone` reaches `true` (terminal state), a transaction cannot be reopened back to `false` (except deletion by the owner).
5. All string fields enforce strict length bounds and regex formats (`id`, `ownerId`, `date`, `checkInTime`) to prevent resource poisoning and shadow fields.

## 2. "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Create**: Create transaction with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Create transaction with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Cross-Tenant Read/List**: User B attempts `get` or `list` on `/users/userA/transactions` -> `PERMISSION_DENIED`.
4. **Owner Spoofing**: User A creates transaction under `/users/userA/transactions/tx1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection**: Create transaction with extra `"isAdmin": true` or `"ghost": 1` -> `PERMISSION_DENIED`.
6. **ID Poisoning**: Create transaction with 500-char ID or invalid characters (`tx/../../bad`) -> `PERMISSION_DENIED`.
7. **Orphaned Subcollection Write**: Create transaction before `/users/{userId}` exists -> `PERMISSION_DENIED`.
8. **Timestamp Spoofing**: Create transaction with backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
9. **Immutable Field Tampering**: Update transaction changing `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
10. **Invalid Enum Value**: Create transaction with `roomType: "VVIP"` or `durationQty: -5` -> `PERMISSION_DENIED`.
11. **Terminal State Reversal**: Update transaction where existing `checkedOutDone == true` back to `false` -> `PERMISSION_DENIED`.
12. **URL Injection in Settings**: Save `sheetWebAppUrl` with `javascript:alert(1)` instead of `https://` or empty string -> `PERMISSION_DENIED`.
