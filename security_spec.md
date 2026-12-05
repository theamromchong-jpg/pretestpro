# Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **PII Isolation**: `/users/{userId}` contains `email`. Only the document owner (`uid == userId`) or a verified Admin (`isAdmin()`) may `get` it; only verified Admins may `list` `/users`.
2. **No Self-Escalation**: Non-admin users cannot create or update `/users/{userId}` with `role == 'admin'` or `accessStatus == 'approved'`. Standard users may only transition `accessStatus` from `'none'` or `'rejected'` to `'pending'`.
3. **Bootstrap Admin**: `theam.romchong@gmail.com` is recognized as Admin ONLY when `request.auth.token.email_verified == true`.
4. **Question Bank & Category RBAC**: Only verified Admins (`isAdmin()`) or verified Approved Users (`isApprovedUser()`) may create/import questions and categories. Only the creator or an Admin may edit/delete a question or category.
5. **No Orphaned Questions**: Every `/questions/{questionId}` creation/update must reference an existing `/categories/{categoryId}` (via `exists()` or `existsAfter()`).
6. **Temporal Integrity & Immutability**: `createdAt` and `createdBy`/`uid` are immutable on updates; `createdAt == request.time` on create and `updatedAt == request.time` on update.
7. **Owner-Only Study Progress**: `/userProgress/{userId}` is strictly scoped to `uid == userId`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. Unauthenticated `get` / `list` on `/users`, `/categories`, `/questions`, or `/userProgress`.
2. Standard user attempting `list` on `/users` (PII scraping).
3. Standard user reading another user's `/users/{otherUid}` or `/userProgress/{otherUid}`.
4. Standard user creating `/users/{uid}` with `role: "admin"`.
5. Standard user creating `/users/{uid}` with `accessStatus: "approved"`.
6. Standard user updating `/users/{uid}` to set `accessStatus: "approved"` or `role: "admin"`.
7. Unverified email spoofing `theam.romchong@gmail.com` (`email_verified: false`) trying Admin read/write.
8. User injecting a ghost field (`isVerified: true`) into `/users/{uid}` or `/questions/{id}`.
9. Unapproved user attempting to create, edit, or delete `/questions/{id}` or `/categories/{id}`.
10. Approved user attempting to edit or delete a `/questions/{id}` created by someone else.
11. Approved user creating `/questions/{id}` referencing a non-existent `categoryId` (orphaned question).
12. Payload with oversized `question` (> 3000 chars), oversized document ID (> 128 chars or invalid chars), or client-forged `createdAt` timestamp (`!= request.time`).
