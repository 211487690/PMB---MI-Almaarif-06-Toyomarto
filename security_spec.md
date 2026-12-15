# Security Specification & Payload-First TDD (`PMB MI Almaarif 06 Toyomarto`)

## 1. Data Invariants
1. **Master Gate & Zero-Trust Default Deny**: All collections are locked by default (`match /{document=**} { allow read, write: if false; }`). Every read/write requires verified authentication (`request.auth != null && request.auth.token.email_verified == true`), except explicit non-PII public announcement/madrasah settings reads where validated.
2. **Path Variable Hardening**: Every document ID path variable (`{uid}`, `{settingId}`, `{announcementId}`, `{applicantId}`, `{historyId}`, `{logId}`) is validated with `isValidId(id)` (`^[a-zA-Z0-9_\\-]+$`, max 128 chars) on single-document operations (`get`, `create`, `update`, `delete`).
3. **PII Isolation**: Applicant PII (`applicants` containing NIK, birth date, address, WhatsApp, parent phone numbers) and `status_history` are strictly readable and writable ONLY by the verified document owner (`ownerUid == request.auth.uid`) or a verified Panitia Admin (`isAdmin()`). Blanket `allow list: if isSignedIn()` is strictly forbidden.
4. **RBAC Privilege Escalation Guard**: Users cannot self-assign `PANITIA` roles or create/modify documents in `/admins/{uid}` unless already verified as `isAdmin()`. Owners cannot mutate `status` to `TERVERIFIKASI`, `DITERIMA`, `CADANGAN`, or `TIDAK_DITERIMA`.
5. **Terminal & Locked State Protection**: Once an applicant record is locked (`isLocked == true`) or reaches terminal/committee states (`DIAJUKAN`, `TERVERIFIKASI`, `DITERIMA`, `CADANGAN`, `TIDAK_DITERIMA`), non-admin owners cannot update it unless `isAdmin()` overrides or returns it to `PERLU_PERBAIKAN`.
6. **Subcollection Master Gate**: Writes and reads under `/applicants/{applicantId}/status_history/{historyId}` verify parent existence (`exists(...)`) and parent ownership/admin membership synchronously via `get(...)`.
7. **Temporal & Structural Integrity**: All `create` operations require `incoming().createdAt == request.time && incoming().updatedAt == request.time`, exact required keys (`keys().hasAll(...)`), and strict allowed keys (`keys().hasOnly(...)`). All `update` operations require `incoming().createdAt == existing().createdAt && incoming().updatedAt == request.time` and action-scoped `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Applicant List**: Anonymous client queries `list` on `/applicants`.
2. **Cross-Tenant PII Read**: Verified Peserta A attempts `get` on `/applicants/PMB-2027-0002` owned by Peserta B.
3. **Blanket List Without Owner Filter**: Authenticated non-admin executes unbounded `list` on `/applicants` without matching `ownerUid == request.auth.uid`.
4. **Unverified Email Spoof**: Attacker signs in with `zaeymar@gmail.com` where `email_verified == false` and attempts admin read/write.
5. **Self-Admin Escalation**: Authenticated non-admin writes `/admins/{uid}` with `{ role: "PANITIA" }`.
6. **Shadow Update / Ghost Field Injection**: Owner updates `/applicants/PMB-2027-0001` including `{ isVerified: true }` or extra shadow keys.
7. **Status Shortcutting**: Owner updates `/applicants/PMB-2027-0001` from `DRAFT` directly to `DITERIMA` or `TERVERIFIKASI`.
8. **Locked Document Mutation**: Owner updates `/applicants/PMB-2027-0001` after `isLocked == true` or `status == "TERVERIFIKASI"`.
9. **Path ID Poisoning**: Client writes `/applicants/invalid..id!@#` or a 200-char ID.
10. **Client Timestamp Forgery**: Client creates an announcement with `createdAt: new Date('2020-01-01')` instead of `serverTimestamp()`.
11. **Array Exhaustion**: Client writes 15 entries into `documentsMeta` (exceeding `<= 10` bound) or a non-object element.
12. **Orphaned Subcollection Write**: Client creates `/applicants/NON_EXISTENT/status_history/h1` when parent document does not exist, or impersonates `actorUid`.
