# Supabase Integration Verification

**Verification date:** 2026-11-11  
**Project:** DataPrep  
**Status:** Source inspection and local application checks completed; live Supabase verification is blocked by missing project credentials and database tooling.

This earlier verification record is superseded for the complete Phase 7 inventory
and deployment guidance by [PHASE_7_FINAL_AUDIT.md](./PHASE_7_FINAL_AUDIT.md),
[PHASE_7_MIGRATION_RUNBOOK.md](./PHASE_7_MIGRATION_RUNBOOK.md), and
[PHASE_7_INTEGRATION_TESTS.md](./PHASE_7_INTEGRATION_TESTS.md).

## Environment and scope

- No project `.env` file was present.
- `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` were absent from the process environment.
- Supabase CLI and `psql` were not available.
- No live database connection was made. No migration or seed execution, remote data access, authentication, RLS probe, or quiz RPC was represented as passing.
- The project has `supabase/config.toml`, containing the `send-web-push` JWT verification override. The Supabase CLI is unavailable, so no linked CLI migration workflow was executed.

## Migration and seed review

Migrations in filename/application order:

1. `supabase/migrations/20261110200000_initial_schema_and_rls.sql`
2. `supabase/migrations/20261110220000_mcq_practice_engine.sql`
3. `supabase/migrations/20261110230000_enforce_mock_deadlines.sql` (added in this verification)
4. `supabase/migrations/20261110240000_phase4_content_management.sql` (Phase 4 content management, materials, and course assessment)
5. `supabase/migrations/20261110250000_student_learning_progress.sql` (Phase 5 student progress, bookmarks, and activity)
6. `supabase/migrations/20261111260000_notifications_pwa.sql` (Phase 6 notifications, push preferences, and publication triggers)

The order is statically consistent: the initial migration creates the schema, RLS, answer-safe view, and original RPC; the MCQ migration extends attempts, revokes the original submission RPC, and creates session/catalog/scoring RPCs; the deadline migration adds timed-answer checkpointing; the Phase 4 migration adds admin content metadata, private Storage, extraction state, question review state, and course assessments; and Phase 5 adds student-owned progress, bookmark, and activity tables. **Actual application and rollback behavior remain unverified.** Phase 4 preserves the existing answer-safe view with `CREATE OR REPLACE VIEW` and uses a narrowly scoped security-definer trigger to check all students' saved attempts before course content can be deleted.

The seed was checked against the required course list: it has exactly 12 rows, with all required titles in the required order. It seeds week metadata only; it does not invent topics or questions. **Remote row contents were not queried.**

## Verification matrix

| # | Requirement | Result | Evidence / limitation |
|---|---|---|---|
| 1 | Apply all migrations in order | **BLOCKED live**; order inspected | Six ordered SQL files are present. No Supabase CLI or database connection is available to apply them. |
| 2 | Verify initial 12-week seed | **PASS static**; **BLOCKED live** | Local seed contains exactly the 12 required titles/order. Remote rows were not inspected. |
| 3 | Fetch published weeks/questions | **BLOCKED live** | `get_practice_catalog` counts from `practice_questions`; `start_practice_quiz` selects only from that published-week view. No credentials or published remote rows. |
| 4 | Public quiz without authentication | **BLOCKED live** | Catalog/start/submit are granted to `anon`; a previous browser smoke test only verified the public Practice route’s missing-configuration message, not quiz RPC access. |
| 5 | Authenticated student quiz attempts | **BLOCKED live** | Authenticated attempts are written by the scoring function and read under owner-only RLS; no live student token/session was available. |
| 6 | Server-side score calculation | **BLOCKED live** | SQL computes correct answers, score, and accuracy from `questions.correct_option`; no SQL function was executed against a database. |
| 7 | Correct answers hidden before submission | **PASS static design review**; **BLOCKED live response inspection** | Start RPC returns only question text, choices, and difficulty. Correct options/explanations are added only in submission results. The base questions policy is admin-only. No live network response was captured. |
| 8 | Quiz history persistence | **BLOCKED live** | Authenticated results insert `quiz_attempts`; history queries rely on owner-only RLS. No live read-back was possible. |
| 9 | Student/admin permission separation | **PASS static policy review**; **BLOCKED live role probes** | Student role is assigned in the signup trigger; clients have no role write grant; course writes use `is_admin`; attempt reads use `auth.uid()`. No student/admin credentials were available. |
| 10 | Timed submission and timeout | **Source issue fixed; BLOCKED live** | The prior submission RPC capped displayed duration but accepted late client answers. Migration `20261110230000_enforce_mock_deadlines.sql` checkpoints timed answers before expiry and ignores late client-supplied answers in favor of the last successful checkpoint. Migration execution and elapsed-time tests remain pending. |
| 11 | Phase 4 migration, storage policies, and extraction access | **BLOCKED live** | Migration adds a private `dataprep-materials` bucket, admin-only extraction rows, and published-material reads. No migration, Storage request, or student/admin probe was run. |
| 12 | Source-linked MCQ generation and approval | **BLOCKED live** | The Edge Function verifies the session and `is_admin()`, validates source pages and exact difficulty distribution, and returns candidates for draft-only insertion. It has not been deployed; AI provider secrets and service are unavailable. |
| 13 | Week/topic admin management and complete-course assessments | **BLOCKED live** | Admin pages and course quiz scoring are implemented, but database constraints, course breakdown persistence, role separation, and assessment results require a live project. |
| 14 | Phase 5 student progress, bookmarks, and activity RLS | **BLOCKED live** | Migration adds self-only student tables with published-content checks. Two-account RLS tests and cross-student access attempts remain pending. |

## SQL function security review

All inspected `SECURITY DEFINER` functions use `SET search_path = ''` and qualify application tables:

- `public.is_admin()` derives authorization from `auth.uid()` and `user_roles`; execution is granted only to `authenticated`.
- `public.handle_new_user()` is a trigger function that creates a profile and explicitly assigns the `student` role; direct execution is revoked.
- `public.submit_quiz_attempt(text,jsonb)` is the legacy submission function. The MCQ migration revokes execution from `public`, `anon`, and `authenticated`; it must not be used as a fallback.
- `public.get_practice_catalog()` and `public.start_practice_quiz(...)` are intentionally callable by anonymous users and read only published questions through `practice_questions`. The question response omits answer keys and explanations.
- `public.submit_practice_quiz(uuid,jsonb)` checks session ownership (including anonymous-session identity), locks the session row, validates answers against its question IDs, scores in PostgreSQL, and returns review only after submission.
- `public.save_practice_answers(uuid,jsonb)` (new) locks and checks the session, validates question IDs and options, and rejects writes after the database deadline. It stores no answer key and is not directly table-accessible.
- Phase 4's `public.prevent_attempted_content_delete()` trigger function uses `SECURITY DEFINER` with an empty `search_path` so RLS cannot hide another student's attempt; direct execution is revoked. `public.practice_questions` remains answer-safe and only exposes published questions in published weeks.
- `public.set_updated_at()` is not `SECURITY DEFINER`; direct execution is revoked.

`practice_sessions` has RLS enabled, no browser-role table grants, and no client policies. `quiz_attempts` has no client insert/update grant; authenticated reads are limited to the caller’s own rows. The new RPCs retain explicit execute grants only for the intended `anon`/`authenticated` roles, after revoking `public`.

These are source-level conclusions only. Effective database ownership, grants, policies, schema drift, and live behavior still require verification on the target Supabase project.

## Changes made

- Added `supabase/migrations/20261110230000_enforce_mock_deadlines.sql`.
- Added the `save_practice_answers` RPC call and serialized timed-answer checkpointing in the quiz UI.
- Updated MCQ and security documentation to describe database-backed checkpoints and server deadline behavior.
- Added a focused API test for timed-answer checkpoint RPC wiring.
- Added Phase 4's content-management migration, Edge Function, admin workflows, PDF/text processing, source-linked question generation, and complete-course assessment support.
- Added Phase 4 documentation covering content management, material processing, question generation, and the static security review.

If answer checkpointing fails before timeout, the UI surfaces the error. On automatic timeout, the server scores only answers checkpointed before expiry; unanswered/uncheckpointed items remain unanswered. This avoids trusting an answer payload submitted after the deadline.

## Local checks

| Command | Result |
|---|---|
| `npm test` | **PASS** — 4 test files, 16 tests |
| `npm run build` | **PASS** — TypeScript and Vite production build; Vite reports a large-chunk advisory |
| `npm run lint` | **PASS** — warnings remain for React render purity/static-components and set-state-in-effect in existing and Phase 4 files |
| Runtime eval plan | **PASS** — production build, lint, tests, and public Practice route smoke; route smoke is not a live RPC test |

These local checks do not execute SQL or prove RLS behavior.

## Steps required to complete live verification

1. Copy `.env.example` to `.env` and set the project URL and **anon/public** key. Do not put a service-role key in the frontend or commit `.env`. Configure `AI_PROVIDER_API_KEY`, `AI_MODEL`, `AI_PROVIDER_URL` (if needed), and the production `APP_ORIGIN` as Edge Function secrets only.
2. In an authorized environment, install/configure Supabase CLI, initialize/configure the project without replacing the existing migration files, authenticate, and link the intended project. Confirm the linked project ref before applying anything.
3. Review and apply migrations in the order listed above. Apply `supabase/seed.sql` after migrations using the project’s authorized SQL workflow. Confirm 12 weeks and their titles through the database. Deploy `generate-mcqs` with `supabase functions deploy generate-mcqs`.
4. Create controlled test-only questions in a published week/topic; do not treat them as real course content. Use a disposable student and a separately owner-promoted admin account.
5. Run live probes for: anonymous catalog and quiz start; absence of answer keys in start responses; submit-time server scoring; student attempt insert/read-back and cross-user denial; student/admin course write separation; forbidden direct role/score writes; timed checkpoint acceptance before expiry and rejection after expiry; late-answer ignoring; and timeout attempt persistence.
6. Probe Phase 4 in a disposable project: apply the migration; confirm Storage rejects student uploads and denies unpublished object downloads; confirm published files are readable only through authorized Storage access; confirm students cannot read `material_extractions`; test readable, empty/scanned, and oversized PDFs; verify generation rejects non-admins, cross-week topics/materials, invalid source citations, duplicate questions, and mismatched difficulty counts; verify all generated questions enter review as drafts; verify admin publish/unpublish and student/public access; and test course-assessment score/week/topic breakdown history.
7. Probe Phase 5 in a disposable project using two students: verify each can only read/change their own progress and bookmarks, unpublished content cannot be bookmarked or logged, completion timestamps are database-generated, bookmark duplicates are rejected/no-op, activity resumes at the latest valid published location, and public visitors can read published content without inserting student rows.
8. Remove test-only rows/accounts according to the project’s retention policy and record the migration versions and probe results.

Do not mark Phase 4’s live integration gate complete until these database-backed checks pass on the target project.

## Live smoke follow-up — 2026-11-27

This follow-up supersedes the earlier “blocked live” notes above for the checks listed here. Checks used the configured public/anon client against the DataPrep production project; admin-only unpublished rows were not inspected.

| Check | Result | Evidence |
|---|---|---|
| Published course weeks | **PASS** | 12 weeks visible; Week 1 title is “Introduction to Data Science” and is published. |
| Published question counts | **PARTIAL** | 600 total: Weeks 7–12 each have 100 (30 easy / 40 medium / 30 hard); Weeks 1–6 each have 0 published questions. |
| Published Week 1 PDF materials | **NOT VISIBLE** | The public materials query returned no published Week 1 material rows. A later user-supplied Dashboard screenshot confirms all five PDFs exist as objects under `dataprep-materials/Week 1/`; the screenshot does not establish whether matching `public.materials` / `material_extractions` rows exist or are published. |
| Immediate answer feedback RPC | **PASS** | Started an anonymous one-question quiz for Week 7; `check_practice_answer` returned the expected feedback shape. |
| Final score/review consistency | **PASS** | Submitted the same answer; immediate `is_correct`, correct option, and explanation matched the final review; totals and score were consistent. The anonymous result had no saved `quiz_attempts` record. |
| Local application tests | **PASS** | 11 test files and 44 tests passed. |
| Local production build | **PASS** | `npm.cmd run build` completed successfully. |

The successful live feedback RPC confirms that the immediate-feedback SQL function and its session column are installed in the checked project. The frontend changes were built locally but were not deployed by this verification. Week 1 materials/questions remain unavailable in the public course until the PDFs are uploaded and published, the Week 1 JSON bank is imported as drafts, and the reviewed questions are approved/published.
