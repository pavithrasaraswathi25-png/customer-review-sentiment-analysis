# Security Specification — ClearLedger Firestore Rules

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`transactions`, `budgets`, `insights`) belongs strictly to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. User PII (`email`) resides only in `/users/{userId}` and is never readable via `list` or by any non-owner.
3. Every subcollection write verifies parent user document ownership via `get(/databases/$(database)/documents/users/$(userId)).data.userId == request.auth.uid`.
4. `userId` and `createdAt` are immutable once created. `createdAt` and `updatedAt` must equal `request.time`.
5. Every `Transaction` must have a positive `amount > 0 && amount <= 10000000`, valid `type`, valid `category`, bounded string lengths, and `date` matching `monthKey`.
6. Every `MonthlyBudget` document ID must equal its `monthKey` (`YYYY-MM`) and contain exact `categoryLimits` keys (`Food`, `Shopping`, `Travel`, `Education`, `Bills`, `Entertainment`, `Other`).
7. Every `MonthlyInsight` document ID must equal its `monthKey`, with bounded arrays (`<= 6`) and typed elements.

## 2. The "Dirty Dozen" Attack Payloads (All Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write**: Unauthenticated client reading `/users/alice/transactions/tx1`.
2. **Unverified email write**: Authenticated user with `email_verified: false` creating `/users/alice/transactions/tx1`.
3. **Cross-user transaction read**: Authenticated user `bob` reading `/users/alice/transactions/tx1`.
4. **Cross-user list query**: Authenticated user `bob` listing `/users/alice/transactions`.
5. **Identity spoofing on create**: `bob` creating `/users/bob/transactions/tx1` with `userId: "alice"`.
6. **Shadow field injection**: `alice` creating a transaction with extra ghost field `isAdmin: true`.
7. **ID poisoning**: `alice` creating `/users/alice/transactions/bad$id` or 200-char ID.
8. **Negative/zero amount bypass**: `alice` creating a transaction with `amount: -500`.
9. **Immutable field tampering**: `alice` updating `createdAt` or `userId` on an existing transaction.
10. **Client-forged timestamp**: `alice` creating a transaction with `createdAt` set to a past client timestamp instead of server `request.time`.
11. **Budget category key omission/injection**: `alice` creating a budget missing `Education` or adding `Crypto: 999`.
12. **PII user collection scrape**: Authenticated user `bob` running `list` on `/users` or `get` on `/users/alice`.
