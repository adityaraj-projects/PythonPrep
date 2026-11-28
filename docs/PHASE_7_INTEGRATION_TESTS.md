# Phase 7 integration test status

**Original review date:** 2026-11-11  
**Original scope:** Local automated checks, source inspection, and explicit live-test blockers. At that review no Supabase credentials were supplied/configured; the current local state is recorded below.

## Current local recheck (2026-11-14)

The project-local standalone runtime validation ran with `npm ci` setup successful:

| Check | Result |
|---|---|
| Production build | **PASS** — TypeScript and Vite build |
| Lint | **PASS** — 0 errors; 15 warnings |
| Tests | **PASS** — 11 files, 44 tests |
| Practice route browser smoke | **FAIL: stale assertion** — the test expects the old "Supabase is not configured" message, but `.env` now has non-empty Supabase URL/key variables. This does not verify a database connection or the actual published-question flow. |

Current local setup differs from the original audit: `.env` exists, the project-local Supabase CLI is version 3.1.0, and Supabase link metadata exists. Values and target identity have not been validated; no remote command was run. CLI 3.1.0 defaults database commands to local, so linked Supabase commands must explicitly use `--remote`. Docker, Deno, `psql`, and `pg_dump` remain unavailable. Browser push is not ready: the configured public VAPID value is only 21 characters, not the expected encoded 65-byte P-256 application-server key; replace it with a matching keypair before enabling push.

The generated browser smoke spec must be refreshed through the approved recording workflow; it should test the public practice page's stable rendered UI and should not assert the missing-configuration state when `.env` is configured. No live backend behavior was inferred from the failed assertion.

### Historical local checks recorded on 2026-11-11

### Executed locally (historical 2026-11-11 results)

| Check | Result | What it establishes |
|---|---|---|
| `npm test` | **PASS** — 11 files, 44 tests | Local utility/API-wrapper and static migration/config tests pass. It does not execute Supabase SQL or prove RLS. |
| `npm run build` | **PASS** — TypeScript and Vite production build | Local frontend compiles. Bundle sizes and warnings are recorded below. Edge Functions are not compiled by this command. |
| `npm run lint` | **PASS** — 0 errors, 15 warnings | Oxlint exits successfully. Warnings are React `set-state-in-effect`, `static-components`, and render-purity diagnostics in existing files. |
| `npm ls --depth=0` | **PASS** — installed versions satisfy the local lockfile tree | Inventory only; this is not a vulnerability scan or production dependency audit. |
| Standalone runtime validation | **PASS** — 4/4: build, lint, all 44 tests, and Playwright public-practice-route smoke | Uses the committed `.tsupgrader/runtime-validation/eval-plan.json`; the route smoke is not a database/RPC test. |
| Local browser smoke: `/` and `/learning` | **PASS** — DataPrep shell and lazy route render; missing-Supabase alert is shown | `.env` is absent, so the browser confirms graceful configuration errors, not a live content fetch. Temporary Vite server was stopped after the check. |

The tests cover selected practice/quiz utilities, learning helpers, PDF extraction helpers, generated-question validation, notifications and push helpers, notification migration guards, PWA configuration, and offline-store behavior. There are no live database, browser-auth, deployed Edge Function, or real push-delivery tests in the executed suite.

### Build/performance

Before the Phase 7 route-splitting change, Vite emitted an initial JavaScript chunk of **897.09 kB** (261.29 kB gzip) and a PDF worker of **1,271.91 kB**, with the main chunk over Vite's 500 kB advisory threshold. Route-level lazy loading was added in `src/App.tsx` to separate admin/PDF and other page modules. The post-change build passed: the initial entry is **298.41 kB** (92.57 kB gzip), the largest route chunk is **456.90 kB** (137.58 kB gzip), and the standalone PDF worker is **1,271.91 kB**. Vite emitted no chunk-size advisory because no JavaScript chunk exceeded 500 kB; the PDF worker is still a large separately downloaded asset.

## Not verified against a live Supabase project

| Workflow / control | Status | Required evidence before production |
|---|---|---|
| Apply all six migrations | **NOT RUN** | The local CLI is now available, but remote target/history are unverified and deployment has not been approved. Inspect with explicit `--remote` and `--dry-run` only after verifying the staging target. |
| Verify seed rows and publication status | **BLOCKED live** | Local `seed.sql` has the 12 required titles; remote rows were not queried. |
| Admin login and role protection | **BLOCKED live** | Use a confirmed, manually promoted admin account; verify non-admin direct admin route/RPC denial. |
| Week/topic management and publication | **BLOCKED live** | Create/edit/publish only administrator-supplied content in staging. Topic-level publication state is not represented in the current schema. |
| Material upload, extraction, Storage permissions | **BLOCKED live** | Deploy schema; test admin upload and student denial for unpublished/private objects and extraction rows. |
| AI generation and draft approval | **BLOCKED live** | Deploy `generate-mcqs`, configure provider secrets, use approved source materials, verify cited pages, drafts, approval, and publication. No provider response was fabricated. |
| Student registration/login/reset | **BLOCKED live** | Requires working Auth URL/key, email settings, redirect allowlist, and disposable accounts. |
| Published week/topic/material browsing | **BLOCKED live** | Source uses Supabase and public policies; no remote content was fetched. |
| Bookmark/progress/history isolation | **BLOCKED live** | Test with two different disposable student accounts and confirm cross-account reads/writes fail. |
| Week/course quiz, server scoring, answer-key exclusion | **Static review only; live blocked** | Start RPC selects answer-safe view and submit RPC calculates score. Capture actual anon/student responses and read-back history in staging. |
| Notifications and mark-read flow | **Static review only; live blocked** | Test publication triggers, targeted rows, preferences, read ownership, and admin draft management. |
| Web push and webhook | **BLOCKED** | Edge Function is not deployed; VAPID keys/webhook secret and database webhook are not configured. Do not claim delivery. |
| PWA install and offline flow | **BLOCKED in browsers/platforms** | Manifest/service worker assets exist locally; HTTPS install, offline navigation, saved PDF, and reconnect sync need desktop/Android/iOS device/browser tests. |
| Secret absence in built bundle | **Not independently scanned** | Source only references public `VITE_` values; run an approved bundle secret scan after production configuration. Do not provide secret values to the scan/report. |
| Vercel deep-link behavior | **BLOCKED** | No Vercel deployment or rewrite configuration exists; verify direct reload of nested routes after configuring hosting. |

The earlier Phase 6 standalone runtime plan is not a substitute for these backend or device-specific checks. No test in this report is presented as a live pass.

## Staging end-to-end sequence

Use a staging Supabase project, at least one separately promoted admin, and two disposable students. Do not use real student data or invent course material.

1. Apply pending migrations and seed only after reading [PHASE_7_MIGRATION_RUNBOOK.md](./PHASE_7_MIGRATION_RUNBOOK.md).
2. Admin: sign in, create/edit a week and topic, upload an administrator-supplied PDF, check extracted text/pages, publish the material, and verify its publication notification.
3. Admin: generate MCQs only from that material; confirm source material/page association, drafts, review/approval, and explicit publishing.
4. Student A and B: register/login separately; verify public course browsing, material preview/download, bookmark/progress writes, and own-only reads.
5. Student A: complete a week quiz and course quiz; compare server result/review with the selected answers, verify no answer key in the start payload, and read history.
6. Student B: attempt to read/change Student A's progress, bookmarks, quiz attempts, notification reads, and push subscription; verify denial/empty results.
7. Admin: create a draft announcement, publish it, and verify students see only intended published rows and can mark them read.
8. Push: configure the webhook/secrets in staging; explicitly opt in from a supported browser, send one test notice, verify delivery, and test expired-endpoint cleanup without logging credentials.
9. PWA: serve over HTTPS, install, disconnect, open previously visited course pages and explicitly saved PDF, verify fresh/unavailable messages, reconnect, and confirm only progress changes synchronize.
10. Inspect logs and frontend bundle for secrets; verify every failed operation surfaces an error and does not create orphaned rows/files.
