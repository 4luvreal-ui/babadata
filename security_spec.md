# Babadata Firestore Security Specification

## 1. Data Invariants
1. **Owner-Isolated Wallet & PII**: Only the authenticated user (`request.auth.uid == userId` with `email_verified == true`) or a verified Admin can read `/users/{userId}` or list/read `/users/{userId}/transactions`, `/beneficiaries`, or `/notifications`.
2. **Zero-Balance Initialization**: Newly registered `/users/{userId}` documents must initialize `walletBalance == 0` and `referralBonus == 0`.
3. **No Self-Escalated Roles**: Users cannot grant themselves admin privileges; admin checks verify `/admins/{uid}` or the verified bootstrap owner email (`4luvreal@gmail.com` with `email_verified == true`).
4. **Wholesale Cost Isolation**: Wholesale `resellerPrice` values reside in `/adminPlanCosts/{planId}`, accessible solely to verified Admins; regular users can only read `/dataPlans/{planId}` customer prices.
5. **Terminal Transaction Immutability**: Once a transaction status reaches `'success'` or `'failed'`, non-admin clients cannot alter `status`, `amount`, or `service`. Only `'pending'` transactions may transition to `'success'` or `'failed'` (with `updatedAt == request.time`).
6. **Atomic Wallet Credits**: Wallet balance increases via non-admin clients are only permitted either for claiming an existing `referralBonus >= 500` (which must drop `referralBonus` to `0` and add that exact delta to `walletBalance`) or atomically alongside a new `'success'` transaction document referenced by `lastCreditTxId` via `getAfter(...)`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Cross-user profile read**: User A calls `get(/users/userB)`.
2. **Unverified email write**: User with `email_verified: false` attempts `create(/users/userA)`.
3. **Inflated initial wallet balance**: User A creates `/users/userA` with `{ walletBalance: 500000 }`.
4. **Ghost field injection**: User A updates `/users/userA` adding `{ isAdmin: true }`.
5. **Unbacked wallet credit**: User A updates `/users/userA` setting `walletBalance: existing + 10000` without an atomic `lastCreditTxId` transaction.
6. **Referral bonus inflation**: User A updates `/users/userA` setting `referralBonus: 50000`.
7. **Terminal transaction tampering**: User A updates a `'success'` transaction in `/users/userA/transactions/{txId}` changing `amount` or `status`.
8. **Cross-user transaction list**: User A queries `/users/userB/transactions`.
9. **Wholesale cost snooping**: Non-admin User A calls `get(/adminPlanCosts/mtn-sme-1gb)`.
10. **Unauthorized plan price edit**: Non-admin User A updates `/dataPlans/mtn-sme-1gb` setting `sellingPrice: 1`.
11. **Oversized ID poisoning**: User A attempts to create `/users/userA/beneficiaries/${'a'.repeat(200)}`.
12. **Spoofed support ticket**: User A creates `/supportTickets/t1` with `userId: 'userB'`.
