# QuettaBazaar — Phase 2A Final Audit and Implementation Report

> **Authoritative final report:** The Phase 2A results below supersede older audit notes retained later in this file. Older notes describe earlier snapshots and must not be used as the current implementation state.

## Executive Result

The merchant application workflow, status and document-review paths, admin registry UI, rider activation safeguards, and private-document checks were implemented. Critical/high issues found during the audit were fixed where safe. Backend build, frontend type-check, focused verification tests, syntax checks, API health, and the isolated registration/upload checks passed.

The full Phase 2A cannot be declared completely verified: admin decisions and the full review E2E require a fresh authorized admin session and/or safe, eligible isolated order/rider fixtures. Those were not available, and existing records were not changed to force a pass.

## A. Bug and Error Audit

**Issues found:** 9 total — 1 critical, 3 high, 3 medium, 2 low.  
**Fixed:** 8. **Unresolved:** 1 dependency advisory group plus admin-only/E2E verification gaps listed in Section E. The unpaid rider fixture is a test-data eligibility issue, not a production eligibility defect.

1. **CRITICAL — Legacy rider status endpoint bypassed strict verification.**
   - **Reproduce:** As an administrator, send `PUT /api/v1/admin/riders/:id/status` with `{ "status": "APPROVED" }` for a pending rider.
   - **Root cause:** The legacy route could directly activate riders without identity, licence, and fee checks.
   - **Files:** `server/src/modules/admin/admin.routes.ts`, `src/portals/admin/AdminPortal.tsx`, `src/portals/admin/AdminRiderVerificationPanel.tsx`, `bazaarquetta_admin_multi_vendor_marketplace_delivery_platform.tsx`.
   - **Fix:** Direct approval now returns `409 RIDER_STRICT_VERIFICATION_REQUIRED`; activation remains in the granular verification workflow.
   - **Verification:** Guard was exercised previously; the updated regression script now expects HTTP 409. Current focused rider eligibility test passed.
2. **HIGH — Source contained fallback JWT/OTP signing secrets.**
   - **Reproduce:** Start the backend without configured JWT secrets; previous source silently supplied predictable defaults.
   - **Root cause:** Hardcoded defaults in server configuration and OTP HMAC setup.
   - **Files:** `server/src/config/env.ts`, `server/src/modules/otp/otp.service.ts`.
   - **Fix:** API startup now fails explicitly unless `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` are configured; OTP crypto derives its key from the configured access secret. The local environment was checked for secret presence without printing values.
   - **Verification:** Backend TypeScript build and live API health passed.
3. **HIGH — Production build requested JavaScript under `/dist/` and returned 404s.**
   - **Reproduce:** Build and serve the frontend from the site root; the prior Vite base generated `/dist/assets/...` URLs.
   - **Root cause:** Incorrect Vite `base` path for the deployment layout.
   - **Files:** `vite.config.mts`.
   - **Fix:** Set the base to `/`.
   - **Verification:** Production preview rendered `/`, `/store`, `/merchant`, and `/admin` without failed asset requests or browser console errors.
4. **HIGH — Merchant application workflow lacked the requested complete submission and review lifecycle.**
   - **Reproduce:** Apply using the earlier basic merchant form; owner/business details, private documents, applicant feedback, and complete admin review history were unavailable.
   - **Root cause:** Existing merchant records and forms did not model the required application fields/document workflow.
   - **Files:** `src/portals/merchant/MerchantApplicationWorkflow.tsx`, `src/portals/admin/AdminMerchantApplications.tsx`, merchant/admin route and service files, `server/prisma/schema.prisma`.
   - **Fix:** Added the four-step wizard, private-document validation/storage, application states, permitted corrections/replacements, admin feedback/history, and audit metadata. Added only nullable contact/address fields through an additive migration.
   - **Verification:** Wizard steps 1–4 rendered; isolated API registration, duplicate prevention, upload validation, and access-control checks passed. Admin decisions were not live-tested in this session.
5. **MEDIUM — Stale auth state could prevent admin registry sections from loading independently.**
   - **Reproduce:** Load the admin portal with an expired token; a failed current-user request could block otherwise independent registry calls.
   - **Root cause:** Registry loading was coupled to successful `/auth/me`.
   - **Files:** `src/portals/admin/AdminPortal.tsx`, `src/api/client.ts`.
   - **Fix:** Registry data requests handle their own results and failures; no fake registry data is used.
   - **Verification:** Browser asset/render checks passed, but fresh authenticated registry-vs-API comparison remains unverified.
6. **MEDIUM — Merchant dashboard hid section/API failures.**
   - **Reproduce:** Fail commission, category, or review requests while viewing the merchant dashboard.
   - **Root cause:** Several failures were swallowed or shown as empty-success states.
   - **Files:** `src/portals/merchant/MerchantPortal.tsx`.
   - **Fix:** Surface section errors and logout/stock-history failures rather than silently presenting success-shaped fallbacks.
   - **Verification:** Frontend type-check passed; no deliberate live API failure injection was performed.
7. **MEDIUM — Test utilities contained embedded credentials or unsafe credential behavior.**
   - **Reproduce:** Inspect/run old scripts that embedded seeded-account passwords, reset admin credentials, or printed response tokens.
   - **Root cause:** Test scripts used hardcoded credentials and unsafe reset/creation helpers.
   - **Files:** `server/test-support/passwords.js`, `server/test-support/passwords.cjs`, `server/prisma/seed.ts`, affected test scripts and `server/seed-e2e-accounts.cjs`; removed `server/reset-admin-pw.cjs` and `server/create-test-users.cjs`.
   - **Fix:** Use generated per-run passwords or explicitly supplied environment variables; stop printing tokens; remove the credential-reset/guessing utilities. Removed fallback JWT secret from the master test.
   - **Verification:** Credential-pattern scans of source/test locations found no known embedded passwords or fallback secret values; edited CommonJS scripts passed `node --check`.
8. **LOW — Rider admin test expected the now-forbidden direct approval path.**
   - **Root cause:** Regression test still expected the legacy endpoint to approve riders.
   - **Files:** `server/test-rider-admin-flow.cjs`.
   - **Fix:** Test now expects the strict-workflow 409, confirms the rider stays pending/blocked, and supplies a rejection reason in its rejection case.
   - **Verification:** Syntax check passed; the mutating integration script was not run.
9. **LOW — Rating E2E failure was caused by an ineligible existing rider fixture.**
   - **Reproduce:** Run the rating/order E2E using its existing rider fixture.
   - **Root cause:** The fixture is `APPROVED`/`VERIFIED` with identity/licence approved and online, but `paymentStatus=NOT_PAID`; delivery assignment correctly rejects it.
   - **Files:** `server/test-order-review-e2e.cjs`, `server/src/services/riderEligibility.ts`, `server/src/services/riderAssignmentService.ts`.
   - **Fix:** Centralized eligibility and made the E2E preflight stop before it mutates shared orders/assignments. The rider was not marked paid or otherwise altered.
   - **Verification:** Focused eligibility test passed; full order/review E2E remains unrun.

## B. Implementation

### Merchant and Admin Features

- Four-step merchant registration, review-before-submit, generated application reference, status/feedback display, permitted edits, and replacement-document upload.
- Server-side field/file validation; private storage outside public directories; authorized applicant/admin document access.
- Lifecycle support for `PENDING`, `UNDER_REVIEW`, `DOCUMENTS_REQUIRED`, `APPROVED`, `REJECTED`, and `SUSPENDED`.
- Admin search/filter/detail/history and approve, reject-with-reason, request-documents, correction, suspend, and eligible restore actions.
- Decision history records administrator, action, previous/new state, notes/reason, and timestamp.
- Merchant selling operations require approved/eligible application status.

### Relevant API Endpoints

- `POST /api/v1/auth/register-merchant`
- `GET|PATCH|POST /api/v1/merchants/application`
- `GET /api/v1/merchants/application/documents/:documentId`
- Admin registry/review under `/api/v1/admin/merchants`, including `/:id`, `/:id/history`, `/:id/documents/:documentId`, `/:id/documents/:documentId/status`, `/:id/verification`, `/:id/request-documents`, `/:id/approve`, `/:id/reject`, `/:id/suspend`, and `/:id/status`.
- `PUT /api/v1/admin/riders/:id/status` blocks direct approval; `PUT /api/v1/admin/riders/:id/verify` retains strict rider verification.
- Existing review endpoints and moderation behavior were retained; no unrelated review logic rewrite was made.

### Files Changed

- **Added:** `src/portals/merchant/MerchantApplicationWorkflow.tsx`, `src/portals/admin/AdminMerchantApplications.tsx`, `server/src/modules/merchants/merchantApplicationEligibility.ts`, `server/src/services/riderEligibility.ts`, `server/test-support/passwords.js`, `server/test-support/passwords.cjs`, `server/prisma/migrations/20261201130000_merchant_application_contact_fields/migration.sql`, `tsconfig.frontend.json`.
- **Frontend/admin/portal:** `src/portals/merchant/MerchantPortal.tsx`, `src/portals/admin/AdminPortal.tsx`, `src/portals/admin/AdminRiderVerificationPanel.tsx`, `src/api/client.ts`, `src/index.css`, `src/main.tsx`, `src/LoginPage.tsx`, `index.html`, `vite.config.mts`, `real_photography_across_quettabazaar_homepage_shops.tsx`, `bazaarquetta_admin_multi_vendor_marketplace_delivery_platform.tsx`.
- **Backend:** `server/src/config/env.ts`, `server/src/modules/admin/admin.routes.ts`, `server/src/modules/admin/merchantApplications.routes.ts`, `server/src/modules/merchants/merchant.application.routes.ts`, `server/src/modules/merchants/merchantApplication.service.ts`, `server/src/modules/auth/auth.validation.ts`, `server/src/modules/otp/otp.service.ts`, `server/src/services/riderAssignmentService.ts`, `server/src/services/riderVerificationService.ts`, `server/src/services/riderEligibility.ts`, `server/prisma/schema.prisma`, `server/prisma/seed.ts`, `server/package.json` and lockfile.
- **Tests/scripts:** `server/tests/merchantVerification.test.ts`, `server/test-order-review-e2e.cjs`, `server/test-master-registration.cjs`, `server/test-fcfs-assignment.cjs`, `server/test-capture-rider-wizard.cjs`, `server/seed-e2e-accounts.cjs`, `server/test-rider-admin-flow.cjs`, `server/test-product-visibility.cjs`, and other auth/product/order/rider test utilities updated to use generated or environment-provided passwords. Removed `server/reset-admin-pw.cjs` and `server/create-test-users.cjs`.

### Database and Security Changes

- One additive migration introduced nullable owner residential address, shop contact number, and business opening-hours fields. No table was dropped or recreated.
- Private merchant documents are stored outside public directories; backend validates file type/signature/size and checks owner/admin authorization.
- Registration prevents duplicates; status transitions and rider eligibility are enforced server-side.
- No admin credentials are prefetched in portal login forms. No production password is embedded in source or test utilities.

## C. Testing

| Test | Expected result | Actual result | Status |
|---|---|---|---|
| Backend TypeScript build (`npm -w server run build`) | Compile cleanly | Exit 0 after latest backend changes | PASS |
| Focused merchant/rider verification suite | All eligibility/schema/document checks pass | 6/6 passed | PASS |
| Frontend type-check (`npm run typecheck:frontend`) | No TS errors | Exit 0 | PASS |
| Frontend production build | Build with root-served assets | Passed after Vite base correction | PASS |
| Backend health | HTTP 200 | HTTP 200; healthy response | PASS |
| Merchant wizard browser steps | Steps 1–4 render and review is reachable | All four reached; no application submitted | PASS |
| Merchant registration API | New application starts pending | HTTP 201, `PENDING` | PASS |
| Duplicate merchant application | Reject duplicate | HTTP 409 | PASS |
| Invalid private document | Reject invalid signature/type | HTTP 400 | PASS |
| Valid private-document uploads | Accept valid files | HTTP 201; three isolated documents | PASS |
| Private-document access | Owner allowed; anonymous/unauthorized denied | Owner HTTP 200; anonymous HTTP 401; non-admin access to admin document HTTP 403 | PASS |
| Pending merchant selling access | Block before approval | HTTP 403 | PASS |
| Merchant application still pending | Preserve isolated test data | `PENDING`, `verified=false`, three docs confirmed by read-only DB query | PASS |
| Admin decision/history/request-documents/resubmission flow | Authorized admin actions persist and audit | Not exercised with a fresh authenticated admin session | NOT RUN |
| Merchant rejection-reason guard | Reject blank reason | Earlier legacy-route guard returned HTTP 400; new workflow not fully live-tested | PARTIAL |
| Merchant approval/login/product management | Approved merchant can operate | Not live-tested in this session | NOT RUN |
| Rider activation regression | Incomplete rider remains ineligible | Focused eligibility test passed; no existing fixture altered | PASS |
| Rider admin registry/search/pagination vs API | Browser and authenticated API agree | No fresh authorized admin session for comparison | NOT RUN |
| Rating/review full E2E | Review suite reaches acceptance/review assertions | Stopped at rider eligibility; fixture fee is `NOT_PAID`; no shared data was modified to force pass | NOT RUN |
| Production browser routes/network | Storefront and portals render without failed assets/errors | `/`, `/store`, `/merchant`, `/admin` rendered without failed requests/console errors in production preview | PASS |
| Edited CommonJS script syntax | Parse without syntax errors | All edited scripts passed `node --check` | PASS |
| Full review hide/restore and averages | Hidden reviews excluded; restore recalculates | Prior report documents hide/restore and public/portal averages; not repeated in this session | PRIOR VERIFICATION |

`npm audit` still reports four high advisories through Prisma CLI/config transitive dependencies (`deepmerge-ts`/`effect`). The available dry-run fix would downgrade Prisma from 6.19.3 to 6.12.0; this potentially incompatible downgrade was not applied.

## D. Database Safety

- **Verified backup:** `C:\laragon\www\web-food\server\backups\web-food-phase2a-verified-20261201-044511.sql`
- **Size:** 709,268 bytes.
- **SHA-256:** `FC9056D1199620B3F187C27730C47AA4AA32A415F1479556F7406AA6AB2E2FDB`.
- The backup was created and verified before the additive migration.
- No database reset, table drop, destructive migration, existing-password change, or test-record deletion was performed.
- The only new live merchant application created for this audit is `QB-M-313FEA1013DD`; it remains pending with three private test documents. It was explicitly rechecked and retained.
- The unpaid rider fixture was inspected read-only and left unchanged. Earlier rating-system validation recorded in the historical notes created review rows on a delivered order; those rows were not deleted. No claim of byte-for-byte equality with the backup is made.

## E. Remaining Issues and Limits

- A fresh administrator must sign in directly in the browser before registry comparisons, document requests, approvals, rejections, suspension/restoration, and admin audit-history UI can be verified end-to-end. No password was requested or used for this phase.
- Full order/rating E2E requires a safe isolated rider/order fixture with completed fee verification and no active assignments. Existing shared records were not altered to make the test pass.
- Four high npm audit advisories remain in Prisma CLI/config transitive dependencies; fixing them safely requires a separately tested dependency upgrade path.
- The production browser route checks were performed in a local preview; they do not prove external deployment/CDN behavior.
- The final report has not verified every live merchant/rider record through a fresh authenticated admin session. No claim is made that every required admin workflow passed.

---

## Historical Rating and Review Notes

## Implementation Summary

The existing review database model and review service were retained. The implementation now connects delivered-order review actions to the buyer storefront and adds review/rating displays to the rider and merchant portals plus moderation controls to the admin portal.

## Modified Files

- `src/api/client.ts`
  - Corrected the bearer authorization header used by authenticated API requests.
- `real_photography_across_quettabazaar_homepage_shops.tsx`
  - Added an independent rider and merchant star-rating modal for delivered orders.
  - Added optional comments, existing-review awareness, and submit-state handling.
  - Imported the portal navigation helper required for storefront actions.
- `vite.config.ts`
  - Configured production asset URLs for the built app served from `dist`.
- `.htaccess`
  - Routes the Laragon domain and SPA routes to the production build.
- `src/portals/rider/RiderPortal.tsx`
  - Added average rating, review count, customer comments, and rating history.
- `src/portals/merchant/MerchantPortal.tsx`
  - Added a Reviews tab with store average, review count, customer comments, and rating history.
- `src/portals/admin/AdminPortal.tsx`
  - Added review/rating moderation, search, target filtering, rating filtering, timestamps, order references, hide, and restore actions.
- `server/src/modules/reviews/reviews.service.ts`
  - Added 1000-character limits for rider and merchant comments.

## Database Changes

No schema migration was required. The existing `Review` model and unique `(orderId, targetType)` constraint were reused.

Existing review fields include:

- Customer reference
- Order reference
- `MERCHANT` or `RIDER` target type
- Integer rating
- Optional comment
- Moderation status and reason
- Created and updated timestamps

## API Endpoints

- `POST /api/v1/reviews`
  - Submit one or both reviews for a delivered order.
- `GET /api/v1/reviews/order/:orderId`
  - Check delivered status and existing rider/merchant reviews.
- `GET /api/v1/reviews/shop/:shopId`
  - Public merchant review list and average.
- `GET /api/v1/reviews/rider/:riderId`
  - Public rider review list and average.
- `GET /api/v1/rider-portal/my-reviews`
  - Authenticated rider review history and average.
- `GET /api/v1/merchant-portal/my-reviews`
  - Authenticated merchant review history and average.
- `GET /api/v1/admin/reviews`
  - Filtered and searchable admin review registry.
- `PUT /api/v1/admin/reviews/:id/moderate`
  - Hide or restore a review and recalculate the target average.

## Validation and Security

- Review submission is restricted to authenticated `CUSTOMER` users.
- The order customer must own the reviewed order.
- The order must be `DELIVERED` on the order or fulfilment record.
- Rider and merchant ratings must be integers from 1 through 5.
- Comments are optional and limited to 1000 characters.
- The `(orderId, targetType)` database constraint prevents duplicates.
- The backend recalculates target averages and counts.
- Moderated reviews are excluded from portal averages and lists.
- Existing rider/merchant self-review checks remain in the review service.

## Test Results

Frontend build: passed.

Backend TypeScript build: passed.

Backend health: passed (`http://localhost:4000/api/v1/health`).

Laragon delivery: `http://web-food.test/` rendered the built storefront; `/store` rendered the customer portal. Browser validation reported no page errors or failed requests.

Real delivered order tested:

- Order: `QB-29810`
- Order ID: `1f6b96da-6a5b-4ef2-9b18-c816a88295be`
- Rider: `Tariq Mehmood`
- Merchant: `Bolan Table & Kitchen`

Results:

- Delivered-order eligibility: confirmed.
- Rider review submitted: 5 stars.
- Merchant review submitted: 4 stars.
- Rider public average/count: `5.0 / 1`.
- Merchant public average/count: `4.0 / 1`.
- Rider portal average/count: `5.0 / 1`.
- Merchant portal average/count: `4.0 / 1`.
- Duplicate rider review: rejected with `DUPLICATE_RIDER_REVIEW`.
- Invalid rating of 8: rejected with `INVALID_RIDER_RATING`.
- Admin moderation: hide passed.
- Admin moderation: restore passed.

## Build Warnings

The frontend build reports a large-bundle chunk warning and a future Vite native-config loader warning. Neither warning prevents the build or runtime from completing.

## Merchant & Rider Verification Audit

### Audit Date

2026-12-01

### Read-only Baseline

- Backend health: passed.
- Backend TypeScript build: passed.
- Vite production build: passed.
- Existing database: preserved; no reset, migration, or destructive command was performed.
- Existing application records:
  - 47 merchant accounts: 36 APPROVED, 10 PENDING, 1 SUSPENDED.
  - 69 rider accounts: 35 APPROVED, 28 PENDING, 5 REJECTED, 1 SUSPENDED.

### Backups

- Database backup: [web-food-audit-20261130-235013.sql](C:/laragon/www/web-food/server/backups/web-food-audit-20261130-235013.sql)
- Verified backup size: 678,092 bytes.
- Source archive: [web-food-source-audit-20261130-235042.zip](C:/laragon/www/web-food/server/backups/web-food-source-audit-20261130-235042.zip)
- Verified source archive size: 267,826 bytes.

### Existing Merchant Workflow

- Public merchant registration creates a `User` plus `MerchantAccount` and `MerchantShop` in one transaction.
- New merchant accounts start as `PENDING` and `verified=false`.
- Existing merchant account fields are owner name, optional masked CNIC, shop name, category, zone, address, status and verification flag.
- The public and existing-account merchant forms collect owner/full name, shop name, business category, zone and address.
- Optional masked CNIC is accepted, but a full CNIC is not encrypted or retained.
- No father's-name field, CNIC front/back files, merchant profile photo, or general merchant document upload workflow exists.
- The existing admin merchant list shows shop, owner/contact, zone/category and status.
- The existing merchant status endpoint supports APPROVED, REJECTED and SUSPENDED changes but has no mandatory rejection reason, document-request status, merchant document viewer or merchant decision audit.
- Merchant status changes open/close shop visibility, but the route does not validate status values or record admin ID/timestamp/history.

### Existing Rider Workflow

- Rider accounts support application reference, full name, father's name, DOB/age, address, profile photo, masked/encrypted CNIC, CNIC front/back, licence number/expiry/front/back, zone, motorcycle make/model/year, registration status/document, status, verification status, PKR 5,000 fee status and payment records.
- The multi-step rider submission stores drafts and submitted applications.
- Submitted private documents are stored outside public folders and loaded through authenticated rider/admin routes.
- The rider registration requirement includes profile photo, CNIC number/front/back, licence number/expiry/front/back and motorcycle details.
- The separate fee-payment workflow keeps payment status `NOT_PAID` until an admin approves submitted evidence.
- Strict activation requires application approval, identity approval, licence approval and fee approval before issuing a rider code and Digital ID.
- The admin already has a rider details modal, private document viewer, granular identity/licence verification, document request/resubmit handling, payment review and audit logging.
- The existing `/admin/riders/:id/status` endpoint can set rider status and verification status directly; this bypasses the strict `/verify` activation checks and is still used by some admin UI controls.

### Security Baseline

- Admin routes are protected by authentication and `ADMIN`/`SUPER_ADMIN` authorization.
- Rider private documents are served only through private storage and authorized admin/rider endpoints.
- CNIC plaintext is restricted to an encrypted field and is only decrypted for authorized admin detail responses.
- Application lists mask CNIC values in rider detail/list fields.
- Rider document viewing and rider verification decisions record admin audit entries.
- Merchant status decisions and merchant application details do not currently have equivalent mandatory reason/history/audit handling.

### Baseline Gaps

- Merchant application details are not complete and no merchant-document workflow exists.
- Merchant rejection reason is not mandatory and no reason is persisted.
- Merchant documents-required status is not supported.
- Merchant decisions do not create an application history/audit trail.
- Rider status filters omit `UNDER_REVIEW` and `DOCUMENTS_REQUIRED`.
- Rider table actions include direct status approval/rejection paths that can bypass the strict verification activation path.
- Rejection reason on rider actions is not mandatory; `adminNotes` is optional.
- The existing merchant and rider status routes need status validation and consistent audit/authorization review.

### Database and Migration Conclusion

No schema migration is required for the rider workflow or for preserving existing application fields.
Implementation can reuse the existing `MerchantAccount`, `MerchantShop`, `RiderAccount`, `RiderFeePayment` and `AdminAuditLog` structures.
No database reset or destructive change is planned.

## Phase 1 — Verification Guard Fixes

### Phase 1 Changed Files

- `server/src/modules/admin/admin.routes.ts`
  - Added merchant status allow-list validation.
  - Made merchant rejection reasons mandatory.
  - Added merchant decision audit records.
  - Added `GET /api/v1/admin/merchants/:id/history`.
  - Disabled rider approval through `PUT /api/v1/admin/riders/:id/status`.
  - Added rider status allow-list validation.
  - Made rider rejection reasons mandatory through direct status and strict verification routes.
  - Added rider status-change audit records.
- `src/portals/admin/AdminPortal.tsx`
  - Removed direct rider Approve control.
  - Routed rider approval to the existing Review Docs & Fee strict modal.
  - Added mandatory rejection prompts for merchant and rider actions.
  - Updated the visible admin credential to the password currently working in the database.
- `src/portals/admin/AdminRiderVerificationPanel.tsx`
  - Added mandatory rejection reason validation before calling the strict rider verification route.
- `bazaarquetta_admin_multi_vendor_marketplace_delivery_platform.tsx`
  - Removed direct verified-rider activation from the embedded admin experience.
  - Routes verified activation attempts to the strict review workflow.
- `src/LoginPage.tsx`
  - Updated the shared admin login prefill to the database-confirmed admin password.

### API Behavior Implemented

- `PUT /api/v1/admin/riders/:id/status` now rejects `APPROVED` with `RIDER_STRICT_VERIFICATION_REQUIRED`.
- Rider direct status changes accept only `PENDING`, `UNDER_REVIEW`, `DOCUMENTS_REQUIRED`, `REJECTED`, and `SUSPENDED`.
- Rider rejection requires a non-empty reason.
- Rider strict verification rejection requires a non-empty admin note/reason.
- Merchant status changes accept only existing merchant statuses.
- Merchant rejection requires a non-empty reason.
- Merchant and rider status decisions now create `admin_audit_logs` entries.
- Existing `/verify`, rider identity/licence checks, fee-payment verification and Digital ID generation remain unchanged.

### Database Changes

No database migration or schema change was made.
No existing records were updated or deleted by the Phase 1 implementation.
The database was not reset.

### Phase 1 Test Results

- Backend TypeScript build: passed.
- Vite frontend production build: passed.
- Backend health: passed.
- Live Super Admin login: passed in the browser and API.
- Merchant rejection without reason: passed guard, HTTP 400.
- Invalid merchant status: passed guard, HTTP 400.
- Rider approval bypass: passed guard, HTTP 409.
- Invalid rider status: passed guard, HTTP 400.
- Rider rejection without reason: passed guard, HTTP 400.
- Unauthorized rider mutation: passed guard, HTTP 401.

The existing rider lifecycle suite passed 8 of 10 assertions:

- Passed: backend health, rider registration, application submission, disabled-payment controls, private-document RBAC, activation without fee, activation after fee, and public QR privacy.
- Existing suite failures:
  - CNIC storage assertion: test expected a masked value that differed from the current database result.
  - Existing rider login/audit assertion: the suite used a stale hardcoded seeded-account credential; the current admin credential in the temporary suite was corrected separately.

The temporary lifecycle test copy was removed after execution. It created test application records during the run; no records were deleted.

### Remaining Problems

- The existing rider lifecycle suite contains stale passwords and should be updated separately.
- The frontend and backend builds retain the existing Vite large-bundle/native-config warnings.
- Phase 2 merchant registration redesign was not started.
- Browser API registry rendering returned 0 sections in the inspected session while direct API calls returned existing records; this should be revisited during browser Phase 1 verification if the live dev page is not hot-reloaded.

## Phase 1 Security and Verification Corrections

### Password Exposure Corrections

- Removed the hardcoded admin password from [src/portals/admin/AdminPortal.tsx](C:/laragon/www/web-food/src/portals/admin/AdminPortal.tsx).
- Removed the admin password prefill and password text from [src/LoginPage.tsx](C:/laragon/www/web-food/src/LoginPage.tsx).
- Removed the embedded admin sandbox password prefill from [bazaarquetta_admin_multi_vendor_marketplace_delivery_platform.tsx](C:/laragon/www/web-food/bazaarquetta_admin_multi_vendor_marketplace_delivery_platform.tsx).
- Admin and customer password fields now start empty and require manual entry.
- Frontend source and production-bundle searches found no seeded-account or temporary login credential.

### CNIC Storage Investigation

The implementation uses `cnicEncrypted` for AES-256-GCM encrypted storage and `cnicMasked` for display. The masked format is `54400-****543-1`.

The first lifecycle suite failure was a test defect: the test resolved private storage relative to `process.cwd()` instead of the server test location. The suite was corrected to resolve `__dirname/private_uploads/rider_docs`, and AES/mask/private-file assertions now pass.

No plaintext CNIC storage change was made.

### Dedicated Rider Login Test

The original suite attempted to log in to an existing rider using a possibly changed credential. It was corrected to use the dedicated lifecycle rider created by the suite and a unique test password. No existing customer or rider password was changed.

### Test Application Records

Lifecycle runs created dedicated `full.verify.rider.<timestamp>@quettabazaar.pk` rider accounts. Latest recorded run:

- Email: `full.verify.rider.1796113027134@quettabazaar.pk`
- Rider ID: `9d15a359-812f-4118-80da-bd74a76ccad4`
- Application reference: `QBR-2026-696336`
- Status: `APPROVED`

Earlier lifecycle records from November 27 and December 1 were identified and preserved. Dedicated review-workflow accounts remain:

- `e2e.rider@quettabazaar.pk`: approved and verified
- `e2e.merchant@quettabazaar.pk`: approved merchant

No test or existing account/application record was deleted.

### Browser Registry Investigation

Direct API verification with a fresh Super Admin token returned:

- 46 merchant records
- 72 rider records
- 100 platform accounts

The Admin Portal registry fetch was hardened to preserve independently successful API responses and no longer requires `/auth/me` before loading merchant/rider lists.

Browser sessions also contained stale/local admin tokens that caused repeated HTTP 401 responses. The browser result was therefore mixed and could not be treated as a confirmed registry rendering pass without a clean browser profile/session reset.

### Final Test Results

- Backend build: passed.
- Frontend build: passed.
- Frontend bundle/source password search: passed; no known admin password found.
- Rider lifecycle suite: `10 passed, 0 failed`.
- Private-document non-admin access: HTTP 403.
- Private-document Super Admin access: HTTP 200.
- Strict activation before fee: rider ID not issued and online toggle blocked.
- Strict activation after fee: rider ID issued.
- Merchant rejection reason guard: HTTP 400 without reason.
- Rider rejection reason guard: HTTP 400 without reason.
- Direct rider `APPROVED` bypass: HTTP 409.
- Dedicated rider login: passed.
- Rating/review suite: 2 assertions passed before failure; rider acceptance returned a failure and the suite exited before completion, so review regression could not be declared passed.

No database reset, destructive migration, or unrelated database change was performed.
