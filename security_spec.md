# LabelSense Firestore Security Specification

## 1. Data Invariants
1. A user profile `/users/{userId}` can only be read by its owner (`request.auth.uid == userId`) or an admin (`isAdmin()`). Listing `/users` is restricted to `isAdmin()`.
2. On user profile creation (`/users/{userId}`), `role` MUST equal `'user'` and `isBlocked` MUST equal `false` — except for the verified bootstrapped admin email (`sameermujawar84200@gmail.com` with `email_verified == true`), who may initialize or promote their own account to `'admin'`. Self-elevation by any unverified or non-bootstrapped user is strictly forbidden.
3. Non-admin owners updating `/users/{userId}` CANNOT change `role`, `isBlocked`, `uid`, or `createdAt`. Only `isAdmin()` can toggle `isBlocked` or `role`.
4. Scans under `/users/{userId}/scans/{scanId}` require an existing, non-blocked parent owner (`isNotBlocked()`), and `collectionGroup` reads across `scans` are restricted to `isAdmin()`.
5. `/fssai_ingredients/{entryId}` is readable for ingredient matching and writable ONLY by `isAdmin()`.
6. `/feedback_reports/{reportId}` can be created by signed-in, non-blocked users with `status == 'open'` and `userId == request.auth.uid`; only `isAdmin()` or the report author can read it; only `isAdmin()` can list, resolve, or delete reports.
7. `/contact_messages/{messageId}` allows validated public `create` with `status == 'unread'` and strict field/size checks; only `isAdmin()` can `get`, `list`, mark `read`/`unread`, or `delete`.
8. `/app_config/announcement` is readable for displaying the global announcement banner and writable ONLY by `isAdmin()`.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. Unauthenticated read or list of `/users` or `/users/alice`.
2. Regular user Bob creating `/users/bob` with `role: "admin"` or `isBlocked: false` bypassed, or an unverified account (`email_verified: false`) using the bootstrapped admin email.
3. Regular user Bob updating `/users/bob` to set `role: "admin"` or mutate `isBlocked`.
4. Regular user Bob listing `/users` or `/contact_messages` or `/feedback_reports`.
5. Blocked user Charlie writing a scan to `/users/charlie/scans/s1` or submitting feedback.
6. Regular user Bob creating/updating/deleting `/fssai_ingredients/ins-102`.
7. Regular user Bob writing `/app_config/announcement`.
8. Authenticated user creating `/feedback_reports/r1` with `userId: "someone_else"` or `status: "resolved"`.
9. Public visitor submitting `/contact_messages/m1` with `status: "read"` or a 10KB message or ghost field `adminNote`.
10. Regular user querying `collectionGroup('scans')`.
11. Admin updating `/users/bob` with invalid `role: "superadmin"` or ghost field `{ backdoor: true }`.
12. Any write with client-forged `createdAt` or `updatedAt` != `request.time`.
