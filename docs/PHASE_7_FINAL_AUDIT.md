# Phase 7 final audit

**Audit date:** 2026-11-11  
**Project:** DataPrep  
**Audit mode:** Static source and migration review plus local test/build/lint execution. No SQL was applied and no production deployment was performed.

## Executive status

The source implements Supabase-backed authentication, published learning content, quiz scoring RPCs, student progress/bookmarks, notification management, and optional push/offline code paths. Source review is not equivalent to a live integration test. At the original audit, `.env` and the Supabase CLI were unavailable; the current local recheck below reflects that they are now present, but remote schema state, RLS, Storage, Auth, Edge Functions, and push delivery remain unverified.

No Git repository was found at the supplied project path. The current commit, deployed migration history, and whether a database has already recorded the Phase 6 migration version cannot be established from this workspace.

## Current local recheck (2026-11-14)

- `.env` now exists with non-empty Supabase URL/key and VAPID public-key variables. Values were not printed or validated against a service.
- Project-local Supabase CLI 3.1.0 and local link metadata exist. The linked target and remote migration state were not inspected. CLI 3.1.0 defaults database commands to local; use explicit `--remote` for any approved remote operation.
- Docker, Deno, `psql`, and `pg_dump` are unavailable. Free-plan logical export and local Edge Function type-check are therefore still blocked.
- Standalone runtime validation passed setup, production build, lint (0 errors, 15 warnings), and all 44 tests. Its practice-route browser smoke failed because the generated assertion still expects the missing-Supabase-config message despite the current `.env`. This is not a live integration result.
- The configured browser VAPID public value is 21 characters and does not encode the required 65-byte P-256 application-server key. Replace it with a correct public key matching the server-side private key before enabling Web Push.

## Migration and backend dependency map

Migration execution order and data impact are documented in [PHASE_7_MIGRATION_RUNBOOK.md](./PHASE_7_MIGRATION_RUNBOOK.md).

```mermaid
flowchart TD
  M1["20261110200000 initial schema/RLS"] --> M2["20261110220000 quiz sessions/RPCs"]
  M2 --> M3["20261110230000 timed answer checkpoints"]
  M3 --> M4["20261110240000 content, Storage, extraction, MCQ review"]
  M4 --> M5["20261110250000 learning progress, bookmarks, activity"]
  M5 --> M6["20261111260000 notifications, preferences, push"]
  S["seed.sql: 12 week rows"] --> W["weeks"]
  M1 --> AUTH["auth.users trigger -> profiles + student role"]
  AUTH --> ADMIN["is_admin() -> admin-only policies and generate-mcqs"]
  W --> T["topics"]
  W --> MAT["materials"]
  MAT --> EX["material_extractions"]
  EX --> AI["generate-mcqs Edge Function"]
  AI --> Q["unpublished, source-linked questions"]
  W --> PQ["practice_questions: published questions only, no answer key"]
  Q --> PQ
  PQ --> START["get_practice_catalog / start_practice_quiz"]
  START --> SESSION["practice_sessions: no browser table access"]
  SESSION --> SUBMIT["save_practice_answers / submit_practice_quiz"]
  SUBMIT --> ATTEMPT["quiz_attempts: owner-only history"]
  W --> PROGRESS["student_topic_progress / student_learning_activity"]
  MAT --> BOOKMARK["student_material_bookmarks"]
  W --> NOTICE["publication triggers -> notifications"]
  MAT --> NOTICE
  Q --> NOTICE
  NOTICE --> READ["notification_reads + per-user preferences"]
  NOTICE --> PUSH["send-web-push Edge Function"]
  PUSH --> SUBS["push_subscriptions"]
```

### Migration inventory

| Version | Creates or changes | Depends on |
|---|---|---|
| `20261110200000_initial_schema_and_rls.sql` | Profiles/roles, weeks/topics/materials/questions, quiz attempts, notifications, reads, push subscriptions, base RLS, `is_admin`, signup trigger, answer-safe practice view | Supabase Auth schema and Supabase-managed Storage schema for later migrations |
| `20261110220000_mcq_practice_engine.sql` | Practice sessions, quiz history fields, catalog/start/submit RPCs; revokes legacy quiz submission | Initial tables, `practice_questions`, `auth.uid()` |
| `20261110230000_enforce_mock_deadlines.sql` | Timed answer checkpoint column and deadline-aware save/submit RPCs | Practice sessions and initial submit RPC |
| `20261110240000_phase4_content_management.sql` | Week ordering, private Storage bucket/policies, extraction table, question draft/review/source fields, updated practice view and course quiz type | Weeks/topics/materials/questions, quiz sessions/attempts, `is_admin`, `set_updated_at`, Supabase Storage |
| `20261110250000_student_learning_progress.sql` | Topic progress, bookmarks, activity, ownership/public-content RLS | Weeks/topics/materials, `set_updated_at`, Auth |
| `20261111260000_notifications_pwa.sql` | Notification categories/drafts/targets, preferences, endpoint uniqueness, registration/claim RPCs and publication triggers | Notifications/reads/push subscriptions, weeks/materials/questions, `is_admin`, `set_updated_at`, Auth |

No duplicate local migration filenames were found. The Phase 6 filename has a noncanonical time field (`26` hours). Before first application, confirm the CLI accepts that version; if it is not already in remote migration history, rename it to a valid timestamp such as `20261112020000...`. If it is already recorded remotely, do not rename or edit it; coordinate a new forward migration instead.

The only local backend functions are `generate-mcqs` and `send-web-push`. `send-web-push` explicitly sets `verify_jwt = false` in `supabase/config.toml` and authenticates a database webhook with its separate secret header. `generate-mcqs` has no explicit config override and therefore relies on Supabase's default JWT verification in addition to its own `auth.getUser()` and `is_admin()` checks.

## Findings and follow-up

| Priority | Finding | Evidence / production implication |
|---|---|---|
| Blocker | Live Supabase state is unknown | Local `.env`, CLI 3.1.0, and link metadata now exist, but none proves the intended project identity or service health. No remote migration, RLS, Storage, Auth, Edge Function, or content checks were run. Docker, `psql`, and Deno are unavailable. |
| High | Phase 6 migration deletes duplicate push endpoint rows | `20261111260000_notifications_pwa.sql` ranks duplicate endpoints and deletes every row except the latest. Count and securely back up affected subscription rows before applying it to a populated project. |
| High | Seed is duplicate-safe but not edit-safe | `seed.sql` upserts by `week_number` and overwrites each matching title. It does not overwrite descriptions or publication status. Do not rerun after administrators have renamed weeks without reviewing the effect. |
| Medium | Topics have no individual publication state | The schema has no `topics.is_published`; public policies expose all topics belonging to published weeks. If topic drafts must remain hidden within a published week, a forward migration and coordinated UI/RLS changes are required. |
| Medium | Transient push failures are not retried | The push function claims a notification once before sending. Failures other than expired 404/410 endpoints are logged, but the claim remains and prevents a webhook retry. Push is best-effort until a durable retry/outbox design is added. |
| Medium | Duplicate MCQ checks are batch-local | Generation rejects duplicate stems within one model response, but does not compare them with existing questions; manual MCQ entry also has no uniqueness constraint. Admin review must check existing questions. |
| Medium | Course assessment has no independent catalog entity | `course` is a quiz type using the common published-question pool. There is no assessment table or independently published assessment record; announcements can link to `/practice`. |
| Medium | Deployment hosting configuration is absent | No `vercel.json` or deployment manifest is present. Configure SPA deep-link rewrites, HTTPS, environment variables, and Supabase Auth redirect URLs in the target deployment. |
| Low | Static database types are not generated | The client uses an unparameterized `SupabaseClient`; SQL column/name drift is primarily found at runtime. Generate and wire Supabase database types after a verified schema exists. |
| Low | Historical content-delete guard may become expensive | `prevent_attempted_content_delete()` checks saved attempt `question_ids` arrays and JSON review data without a GIN index. Content deletion can scan quiz history as it grows; measure before adding an index because attempts are append-heavy and deletion is infrequent. |
| Low | Stale placeholder syllabus was removed from the runtime | The old mock catalog contained noncanonical week titles, invented topic descriptions/counts, and fake completion states. Home now uses published Supabase weeks/materials/questions; the mock catalog and its unused legacy types were removed. |

## Static security review

- Every application table introduced in the inspected migrations has RLS enabled. Public learning access is through published-week/material policies and `practice_questions`; base question answers are not exposed through that view.
- The quiz-start RPC selects only public question text/options/difficulty. The score and answer review are constructed server-side in `submit_practice_quiz`; `practice_sessions` has no browser-role table grants. `quiz_attempts` has caller-owned read policy and no student insert/update grant.
- Signup creates the student role. Client grants/policies do not allow role assignment. Admin checks use `public.is_admin()` backed by `user_roles`, not frontend metadata.
- Profile, progress, bookmarks, activity, notification reads/preferences, and push-subscription policies scope students to their own user ID.
- The Storage bucket is created as private. Storage policies allow admin writes and object reads only when a matching material and parent week are published.
- Security-definer functions inspected use an empty `search_path` and schema-qualified application objects. The push-delivery claim RPC checks for `service_role`.
- Browser environment variables include only the Supabase URL, anon key, and optional public VAPID key. No service-role key, AI key, private VAPID key, or webhook secret is configured in the frontend.

These are source-level conclusions only. Effective database grants, deployed function configuration, data, and RLS behavior remain unverified. See [PHASE_7_SECURITY_REPORT.md](./PHASE_7_SECURITY_REPORT.md).

## Code and production readiness observations

- Route-level lazy loading was added in `src/App.tsx`. Learning, admin, authentication recovery, practice, notification, and PDF viewer routes load on demand; the PDF extraction dependency is no longer eagerly imported by every route.
- The home page now uses real published weeks, topics, materials, and question counts. It no longer displays fabricated totals or completion status.
- No confirmed unused React page component was found in the route table. The obsolete mock data and legacy mock-only type files were removed.
- `ORDER BY random()` is used for quiz question selection. It is suitable for the current small course catalog but can become expensive as the question table grows.
- There is no active-assessment row to protect during question deletion; deletion guards inspect saved `quiz_attempts`, not in-flight `practice_sessions`. Deleting a question can invalidate a student's active quiz.
- The service worker caches shell/static same-origin assets and excludes API, Storage, and private routes. The offline PDF path is explicitly saved in IndexedDB and expires; quiz data is not queued.
- The root README now contains DataPrep setup and operations links. The starter `src/assets/hero.png` and `src/assets/vite.svg` files remain unreferenced; they are not shipped as application content.

## Local validation

Exact current results are recorded in [PHASE_7_INTEGRATION_TESTS.md](./PHASE_7_INTEGRATION_TESTS.md). No live Supabase or production tests are claimed.
