# Phase 5 test report

## Local results

Recorded during the Phase 5 implementation on 2026-11-10:

| Command | Result |
|---|---|
| `npm test` | **PASS** — 6 test files, 28 tests |
| `npm run build` | **PASS** — TypeScript project build and Vite production build |
| `npm run lint` | **PASS with 15 warnings** — React set-state-in-effect, render-purity, and static-component warnings; no lint errors |

The production build reports Vite's advisory that the main JavaScript chunk is
larger than 500 kB; it does not fail the build.

Phase 5 tests cover course/week/topic progress calculations, week/topic
navigation helpers, Continue Learning activity selection, secure material URL
selection, completion and undo writes, bookmark add/remove/list writes,
user-scoped fetches, deduplicated activity upserts, public visitor data access,
published-content filtering, and surfaced database/RLS errors. Existing
practice API, quiz utility, PDF extraction, and generated MCQ validation tests
also ran in the same Vitest suite as Phase 3/4 regression coverage.

The local Vite browser smoke test opened `/learning` and confirmed the page
renders an explicit Supabase configuration message rather than mock course
progress. The material route rendered its connection/permission error state.
The smoke test could not verify published content because no Supabase client
environment values were configured.

An additional runtime-eval-plan replay was attempted in standalone mode but its
dependency setup failed before any assertions: npm returned `EPERM` while
unlinking `node_modules/lightningcss-win32-x64-msvc/lightningcss.win32-x64-msvc.node`.
The direct test/build/lint commands above completed successfully; no dependency
manifest was changed to justify reinstalling dependencies.

## Not verified live

- Migration application/order and PostgreSQL execution.
- Progress, activity, and bookmark table RLS against two real student accounts.
- Published/unpublished content filtering against the target database.
- Storage signed URL authorization, PDF rendering, and downloads against live
  private objects.
- Profile and Continue Learning persistence across sessions.
- Authenticated Phase 3 quiz history and Phase 4 materials/question generation
  against Supabase (the automated local regression tests are not live probes).

No live Supabase success is claimed. Configure `VITE_SUPABASE_URL` and
`VITE_SUPABASE_ANON_KEY`, apply migrations through
`20261110250000_student_learning_progress.sql`, seed/publish controlled test
content, and test student isolation and private Storage behavior before
production. Do not put service-role credentials in frontend environment
variables.
