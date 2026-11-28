# Phase 7 Supabase migration runbook

**Scope:** Safe deployment preparation only. No migration or seed was executed for this audit.

## Non-negotiable safeguards

1. Never run `supabase db reset` against a linked/shared/production project.
2. Never manually replay an already-recorded migration. The SQL files include non-idempotent `CREATE TABLE`, `CREATE POLICY`, `CREATE TRIGGER`, and `ALTER TABLE ADD` statements.
3. Use a verified database backup and a non-production project first. Confirm the project reference and remote migration history immediately before applying.
4. Do not rename or edit a migration that is already recorded remotely. Add a new forward migration for corrections.
5. Do not paste credentials or subscription endpoints into logs or this report.

## Required migration order

Run each pending migration exactly once in this order:

1. `supabase/migrations/20261110200000_initial_schema_and_rls.sql`
2. `supabase/migrations/20261110220000_mcq_practice_engine.sql`
3. `supabase/migrations/20261110230000_enforce_mock_deadlines.sql`
4. `supabase/migrations/20261110240000_phase4_content_management.sql`
5. `supabase/migrations/20261110250000_student_learning_progress.sql`
6. `supabase/migrations/20261111260000_notifications_pwa.sql`
7. `supabase/migrations/20261127090000_immediate_practice_feedback.sql`

The filenames are lexically ordered. The Phase 6 migration filename uses hour `26`, which is not a valid wall-clock time in the usual `YYYYMMDDHHMMSS` naming convention; the new feedback migration uses a valid timestamp. Before the first deployment, confirm that the selected Supabase CLI version accepts the Phase 6 14-digit version string. If it has never been applied and the CLI rejects it, correct its timestamp before deployment while preserving sequence. If remote history already contains version `20261111260000`, keep that version and never rename it.

### Migration-specific cautions

- The initial migration creates the base schema, grants, policies, signup trigger, and answer-safe view. It is not safe to rerun.
- The MCQ migration extends attempts, revokes the legacy submit RPC, and creates practice sessions and scoring RPCs. It is not safe to rerun.
- The deadline migration adds `practice_sessions.answers` and replaces the submit RPC. It is not safe to rerun.
- Phase 4 inserts the private `dataprep-materials` bucket with `ON CONFLICT DO NOTHING`, but the rest of the migration is not idempotent. If the bucket already exists, inspect its privacy, size limit, and MIME allowlist; `ON CONFLICT DO NOTHING` will not correct a misconfigured bucket.
- Phase 5 creates student-owned progress, bookmark, and activity tables/policies. It is not safe to rerun.
- Immediate practice feedback adds checked-answer tracking and an owner-validated RPC that returns correctness/explanation only for the answer the learner checks. Apply it after the quiz-session and answer-checkpoint migrations.
- Phase 6 removes duplicate push-subscription rows before adding a global endpoint unique index. Before applying to existing data, securely back up the affected rows and inspect the duplicate count:

  ```sql
  select count(*)
  from (
    select endpoint
    from public.push_subscriptions
    group by endpoint
    having count(*) > 1
  ) duplicate_endpoints;
  ```

  The migration keeps the most recently updated row per endpoint and deletes the others. Resolve/approve that data change before applying. Phase 6 also creates policies, indexes, functions, and triggers without making the whole file replay-safe.

## Pre-deployment procedure

1. **Establish target and recovery.** Confirm the Supabase project ref from the Dashboard, confirm the operator account has the intended project access, verify recent backups/PITR, and record the recovery contact and deployment window.
2. **Stage first.** Apply the chain to a disposable/staging project. Run the integration and security checks in [PHASE_7_INTEGRATION_TESTS.md](./PHASE_7_INTEGRATION_TESTS.md).
3. **Prepare the local CLI.** The project already contains `supabase/config.toml`; do not run `supabase init` over it. Project-local Supabase CLI 3.1.0 is present. From the project root, invoke it using `.\node_modules\.bin\supabase.cmd`. CLI 3.1.0 targets the local database by default; use `--remote` explicitly for every linked-project database command. Authenticate only after verifying the staging project ref:

   ```powershell
   $Supabase = Join-Path (Get-Location) 'node_modules\.bin\supabase.cmd'
   $ProjectRef = '<verified-staging-project-ref>'
   & $Supabase --version
   & $Supabase login
   & $Supabase link --project-ref $ProjectRef
   ```

4. **Read remote history before applying anything.**

   ```powershell
   & $Supabase migration list --remote
   & $Supabase db push --remote --dry-run
   ```

   Verify each pending filename against the six-item list above. Stop if remote history has unknown versions, if an old version is missing, if the timestamp is rejected, or if the dry-run includes unrelated changes. Do not use `db reset`.
5. **Apply only reviewed pending migrations** during the approved change window:

   ```powershell
   & $Supabase db push --remote
   ```

   This is an operator procedure, not an action performed during this audit. Do not run these commands until the staging run and production approval are complete.
6. **Verify migration history** with `& $Supabase migration list --remote` and inspect the schema, grants, policies, triggers, and Storage bucket in the Dashboard. Do not infer success solely from a zero exit code.

Prefer the CLI migration history for application. Applying SQL files manually in the Dashboard can leave `supabase_migrations.schema_migrations` inconsistent and cause future pushes to reapply or skip work. If the project was historically managed through SQL Editor, first reconcile its actual schema and migration ledger with a DBA; do not blindly import or replay this chain.

## Seed procedure and rerun safety

`supabase/seed.sql` inserts exactly the 12 requested week numbers/titles and no topics, materials, or questions. It uses `ON CONFLICT (week_number) DO UPDATE SET title = excluded.title`.

- It will not duplicate existing week numbers.
- Re-execution **overwrites titles** for matching weeks, while leaving descriptions, publication flags, and other columns unchanged.
- Therefore, it is mechanically repeatable but not safe to rerun blindly after administrators edit week titles.
- Inspect the current `weeks` rows first. On a new schema, run the seed once after all migrations using an authorized SQL workflow, then verify all 12 numbers and exact titles. Do not mark the weeks published until original course materials and review are ready.
- Do not add fabricated course topics, materials, or question rows to make the application look populated.

### Canonical week structure

The local seed order and titles are:

| Week | Title |
|---:|---|
| 1 | Introduction to Data Science |
| 2 | Statistics and Probability |
| 3 | Python Fundamentals |
| 4 | Python Data Structures |
| 5 | Exception Handling and OOP |
| 6 | NumPy and Pandas |
| 7 | Data Visualization and Libraries |
| 8 | Data Preprocessing |
| 9 | Machine Learning Algorithms |
| 10 | ANN, Logistic Regression and Clustering |
| 11 | Deep Learning |
| 12 | End-to-End Machine Learning Projects |

This is the course shell only. It does not assert that weeks, topics, materials, or assessments have been populated or published in a live database.

### Administrator content import checklist

- [ ] Confirm the administrator has rights to distribute each supplied source document; keep original filenames and provenance.
- [ ] For each PDF, record its week, optional topic, title, concise administrator-provided description, file size, and source/version. Verify it opens and is readable; mark scanned PDFs for OCR rather than inventing extracted text.
- [ ] For notes and plain-text references, preserve the original document and confirm encoding and completeness before upload.
- [ ] For images and diagrams, associate them with the correct week/topic, supply a descriptive title/caption and alternative text in the material description, and verify legibility on mobile.
- [ ] Create topics only from administrator-supplied course materials. Confirm week association and display ordering; the current schema has no topic-level draft/publication flag.
- [ ] For assessment questions, record the approved source and cited page where applicable. Add questions through the admin review flow, verify all options/correct answer/explanation/difficulty against the original, then approve and explicitly publish.
- [ ] Check source-material association (`source_material_id`, `source_page`) for generated MCQs; reject unsupported or unverifiable candidates.
- [ ] Keep all imported weeks/materials/questions unpublished until review is complete. Confirm public views and student access after intentional publication.
- [ ] Retain source files and a content inventory outside the database according to the project owner's backup/retention policy.

## Post-migration verification checklist

- Confirm all required tables exist; RLS is enabled on every application table.
- Confirm policies and grants match `docs/SECURITY_AND_RLS.md`; test separately with anon, a student, and an admin.
- Confirm the signup trigger creates exactly one profile and a `student` role; verify no browser role-write grant exists. Promote the initial confirmed owner account using the owner-only SQL in `docs/SECURITY_AND_RLS.md`.
- Confirm `practice_questions` has no `correct_option` or `explanation`, and anon quiz-start responses contain no answer keys.
- Confirm quiz RPC ownership, deadlines, score, attempt persistence, and cross-student denial with two disposable student accounts.
- Confirm the `dataprep-materials` bucket is private; test admin upload and published-object access, plus denial for unpublished material and student uploads.
- Confirm material extraction records remain admin-only.
- Confirm notification reads/preferences/subscriptions are owner-scoped; the push claim RPC is service-role-only.
- Confirm the live week seed matches the required 12 titles.

Do not delete test or production rows as cleanup without the data owner's approval and retention procedure.
