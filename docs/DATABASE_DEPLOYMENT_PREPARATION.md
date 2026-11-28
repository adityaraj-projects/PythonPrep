# DataPrep database deployment preparation

**Purpose:** Prepare the first Supabase database deployment.  
**Review type:** Local static inspection only. No SQL was executed, no remote database was contacted, and no migration was applied.

## Status at a glance

| Area | Finding |
|---|---|
| Local migration set | Six files are present and sort into the dependency order below. Static review found no missing migration in that chain. |
| SQL validation | Reviewed statically for object dependencies, constraints, indexes, policies, triggers and functions. Not parsed or executed by PostgreSQL; runtime syntax and behavior remain unverified. |
| Migration timestamp | The Phase 6 version has a noncanonical hour (`26`). It is a 14-digit numeric version. Current Supabase CLI source accepts digit-only migration versions, but the CLI is not installed here and the project's eventual CLI version has not been tested. |
| Seed | Contains the requested 12 week titles. Re-running it updates existing week titles; inspect rows before any re-run. |
| CLI readiness | Project-local Supabase CLI 3.1.0 and local link metadata are present. `.env` contains non-empty Supabase URL/key and VAPID public-key variables; validity was not tested. Remote target identity/history are unverified. CLI 3.1.0 defaults database commands to local, so remote commands must explicitly use `--remote`. |
| Live status | No live Supabase, Edge Function, Storage, RLS, or production verification was performed. |

## Verified local configuration

- The project has `supabase/config.toml`, `supabase/seed.sql`, six migrations, and the `generate-mcqs` and `send-web-push` Edge Function source directories.
- The config currently contains only `[functions.send-web-push] verify_jwt = false`. It does not configure a project ref. Do not run `supabase init` over this existing directory/config.
- A project-local Supabase CLI shim is installed at `node_modules\.bin\supabase.cmd` (version 3.1.0). Supabase link metadata exists under `supabase\.temp`; its project ref/name are intentionally not included here and have not been independently confirmed in the Dashboard. Do not treat cached link metadata as proof of the correct target.
- `.env` currently has non-empty `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_VAPID_PUBLIC_KEY` values. They were not printed, validated with a remote service, or verified to belong to the intended project. `.gitignore` excludes `.env` and `.env.*`; `.env.example` is a template and must be filled with the target project's values.
- Docker, `psql`, `pg_dump`, Deno, and Scoop are unavailable locally. Docker is needed by the documented Supabase CLI logical-export workflow. Deno-based Edge Functions have not been locally type-checked.
- Do not put database credentials, service-role keys, AI keys, or the VAPID private key in frontend `VITE_` variables, source control, or deployment logs.
- The project path is `C:\Users\LALIT\Desktop\Data Prep\dataprep`.

## Migration order and dependency review

Apply each migration once, in this order, through the Supabase migration workflow. Do not replay a version already recorded in the remote migration history.

| Order | Migration | Depends on / adds |
|---:|---|---|
| 1 | [20261110200000_initial_schema_and_rls.sql](../supabase/migrations/20261110200000_initial_schema_and_rls.sql) | Base profiles, roles, weeks, topics, materials, questions, quiz attempts, notifications, reads and push-subscription tables; common timestamps/admin authorization; initial RLS, signup behavior, indexes, and answer-safe practice view. |
| 2 | [20261110220000_mcq_practice_engine.sql](../supabase/migrations/20261110220000_mcq_practice_engine.sql) | Depends on base course/question/attempt schema and authorization helpers. Adds practice-session storage and catalog/start/submit RPCs, including server-side scoring and grants/revokes. |
| 3 | [20261110230000_enforce_mock_deadlines.sql](../supabase/migrations/20261110230000_enforce_mock_deadlines.sql) | Depends on practice sessions and replaces/extends submission behavior with saved answer checkpoints and deadline enforcement. |
| 4 | [20261110240000_phase4_content_management.sql](../supabase/migrations/20261110240000_phase4_content_management.sql) | Depends on base course/questions and quiz RPCs. Adds material extraction and question-source/review fields, a private Storage bucket and its policies, content-delete guards, and updated course-quiz functions. |
| 5 | [20261110250000_student_learning_progress.sql](../supabase/migrations/20261110250000_student_learning_progress.sql) | Depends on authenticated users and published weeks/topics/materials. Adds student-owned progress, bookmark and learning-activity tables, triggers, indexes and RLS. |
| 6 | [20261111260000_notifications_pwa.sql](../supabase/migrations/20261111260000_notifications_pwa.sql) | Depends on notifications, content tables, roles/admin authorization and push subscriptions. Adds preferences, publication notification functions/triggers, read policies, subscription registration, and push-delivery claims. |

### Static review notes

- The chain is ordered consistently by its filename prefixes, and the later migrations refer to objects introduced by earlier ones. No duplicate version prefix was found among the six local files.
- These migrations are **not generally idempotent**. They contain non-idempotent table, policy, trigger and column creation. A failed or partial apply must be reconciled against actual remote schema and migration history by an authorized operator; do not simply rerun the file.
- Phase 4 uses `ON CONFLICT DO NOTHING` when creating the Storage bucket. This avoids a duplicate bucket row but does not repair an existing bucket's privacy, file-size limit or MIME allowlist.
- Phase 4 adds `questions.is_published` with a `true` default and sets the default review state to `published`. Existing question rows in a non-empty target would therefore become publishable immediately; inspect any such data before migration. A genuinely empty first-deployment database has no legacy question rows.
- Phase 6 removes duplicate push-subscription endpoints before creating a unique endpoint index. This is a data deletion if duplicate rows exist. On a genuinely empty first-deployment database there should be no application rows to remove, but inspect the target state if it is not demonstrably empty.
- No topic-level publication flag exists. Topic visibility follows its week; publishing a week can therefore expose every associated topic. Do not put draft-only topics under a published week unless that behavior is intended.
- Static review noted potentially useful child-FK-leading indexes for bookmark `material_id`, progress `topic_id`, and learning-activity `week_id` / `topic_id`. These are scaling considerations, not proof of a deployment blocker; evaluate query plans and workload before adding indexes in a separate reviewed migration.
- SQL syntax, PostgreSQL version compatibility, RLS behavior, trigger execution, grants and security-definer behavior have not been tested against a PostgreSQL/Supabase instance.

## Phase 6 migration version

`20261111260000_notifications_pwa.sql` has a 14-digit, numeric version, but `26` in its hour position is not a conventional wall-clock timestamp. Supabase CLI 3.1.0 is installed locally. Its help confirms target selection but does not validate this filename; no remote dry-run was run, so acceptance/order against the target migration ledger remains unverified.

Before deployment, include the migration in `supabase db push --remote --dry-run`. If this is truly the first deployment and the chosen CLI rejects the prefix, agree on a conventional replacement **before** applying anything and update the local filename consistently. Once a version has been applied/recorded remotely, do not rename it; use a new forward migration for corrections. Do not rename solely for cosmetic consistency.

References: [Supabase CLI migration documentation](https://supabase.com/docs/guides/deployment/database-migrations) and the [Supabase CLI source repository](https://github.com/supabase/cli). Local CLI 3.1.0 is installed; remote migration behavior is pending.

## Seed safety and course data

[seed.sql](../supabase/seed.sql) inserts exactly the 12 requested week numbers and titles. It does not create topics, materials, questions or invented course content. Its `ON CONFLICT (week_number) DO UPDATE SET title = excluded.title` prevents duplicate week numbers, but **overwrites an administrator-edited title on every re-run**. Descriptions, publication flags and other fields are not updated by that conflict clause.

Deployment guidance:

1. Confirm all six migrations are applied and migration history is reconciled.
2. Before running the seed, inspect existing `public.weeks` rows and confirm the target is appropriate.
3. Execute the seed only with deployment approval. Review the titles and publication flags afterward; do not publish weeks until supplied course content is reviewed.
4. Do not re-run the seed blindly after administrators have edited titles.

## Free-plan backup and export procedure

Supabase's current backup documentation says automatic daily backups are available on Pro, Team and Enterprise; Free-plan projects should regularly export with the Supabase CLI and keep off-site backups. The CLI's `db dump` uses `pg_dump` in a container, so install and start Docker Desktop before exporting. Docker is currently unavailable in this environment, so backup export is blocked until it is installed and running. This is a **manual logical export**, not point-in-time recovery. Schedule it as an owner-operated recurring task after launch and retain multiple dated copies outside the project repository.

The CLI dump defaults to schema only and excludes Supabase-managed schemas such as `auth` and `storage`. Export custom roles, schema and application data separately. These files do not contain uploaded Storage file bytes; preserve source PDFs/images separately and maintain a separate Storage-object backup. Auth user records and Storage metadata also are not included by this CLI dump. Treat role exports and data dumps as sensitive; store them encrypted and access-restricted. A restore must be rehearsed against a disposable project, not production. Supabase's managed database backups likewise do not include Storage API object bytes.

The commands below follow local CLI 3.1.0 help, where `--remote` targets the already-linked project. The installed project-local CLI is available; Scoop is not. These commands were **not run**:

```powershell
# Docker Desktop must be installed separately and started before logical exports.
Set-Location 'C:\Users\LALIT\Desktop\Data Prep\dataprep'
$Supabase = Join-Path $PWD 'node_modules\.bin\supabase.cmd'
& $Supabase --version
& $Supabase db dump --help
docker info
```

After confirming the intended project ref and operator account in the Dashboard, link and authenticate. Do not paste a database password into a command or this report; enter it only into the CLI's secure interactive prompt if requested:

```powershell
$Supabase = Join-Path (Get-Location) 'node_modules\.bin\supabase.cmd'
$ProjectRef = 'replace-with-verified-project-ref'
if ($ProjectRef -eq 'replace-with-verified-project-ref') {
    throw 'Set $ProjectRef to the verified project ref before continuing.'
}
& $Supabase login
& $Supabase link --project-ref $ProjectRef
& $Supabase migration list --remote
```

Make the backup destination outside the repository, on an encrypted local volume. Confirm the CLI's displayed target/project ref for every dump before allowing it to finish. Use a project ref and timestamp in the directory name; do not check these dumps into source control:

```powershell
$BackupRoot = Read-Host 'Enter the existing path on an encrypted volume for backups'
if (-not (Test-Path -LiteralPath $BackupRoot -PathType Container)) {
    throw 'Backup root must be an existing directory on an encrypted volume.'
}
$BackupRoot = (Resolve-Path -LiteralPath $BackupRoot).Path
$ProjectRoot = (Resolve-Path -LiteralPath 'C:\Users\LALIT\Desktop\Data Prep\dataprep').Path
if ($BackupRoot.StartsWith($ProjectRoot, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Backups must be stored outside the project repository.'
}

$BackupDir = Join-Path $BackupRoot (
    'DataPrep-Supabase-Backups\{0}\{1}' -f $ProjectRef, (Get-Date -Format 'yyyyMMdd-HHmmss')
)
New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
$RolesFile = Join-Path $BackupDir 'roles.sql'
$SchemaFile = Join-Path $BackupDir 'schema.sql'
$DataFile = Join-Path $BackupDir 'data.sql'

& $Supabase db dump --remote --file $RolesFile --role-only
if ($LASTEXITCODE -ne 0) { throw 'Role export failed; stop and investigate.' }
& $Supabase db dump --remote --file $SchemaFile
if ($LASTEXITCODE -ne 0) { throw 'Schema export failed; stop and investigate.' }
& $Supabase db dump --remote --file $DataFile --use-copy --data-only `
    --exclude 'storage.buckets_vectors' --exclude 'storage.vector_indexes'
if ($LASTEXITCODE -ne 0) { throw 'Data export failed; stop and investigate.' }

Get-Item -LiteralPath $RolesFile, $SchemaFile, $DataFile |
    Select-Object Name, Length, LastWriteTime
Get-FileHash -Algorithm SHA256 -LiteralPath $RolesFile, $SchemaFile, $DataFile |
    Export-Csv -NoTypeInformation -Path (Join-Path $BackupDir 'SHA256.csv')
```

If the database password is required, use the CLI's interactive password prompt and do not supply it as a literal in the command line, shell history, transcript or logs. Store the resulting directory on an encrypted volume, make a separately encrypted off-site copy, and verify hashes after copying. `Get-FileHash` proves file consistency only, not restorability.

For a first deployment into a confirmed empty project, a pre-deployment dump is only a baseline and will not include the new application schema/data. After the approved deployment and seed, take a fresh export. If the project contains any pre-existing users/data, first inventory what the CLI dump omits and make a separately approved backup of Storage assets and any required Auth-related data. Restore testing is a separate approved operation and must target a disposable project.

Official references: [Supabase backups](https://supabase.com/docs/guides/platform/backups), [CLI backup and restore guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore), [Supabase CLI installation](https://supabase.com/docs/guides/local-development/cli/getting-started), and [db dump command](https://supabase.com/docs/reference/cli/supabase-db-dump).

## Supabase CLI readiness and deployment commands

The following are **operator commands for a later, explicitly approved deployment**, not commands executed for this report. Use the existing project-local CLI 3.1.0, or install a supported CLI if dependencies are restored elsewhere. Docker Desktop is not currently installed/running. Use a verified staging project first. CLI 3.1.0 targets local by default: every database inspection or push intended for Supabase must explicitly include `--remote`. Obtain the project ref directly from the intended Dashboard; do not put credentials in this document or command line.

```powershell
Set-Location 'C:\Users\LALIT\Desktop\Data Prep\dataprep'
$ErrorActionPreference = 'Stop'
$Supabase = Join-Path $PWD 'node_modules\.bin\supabase.cmd'
$ProjectRef = 'replace-with-verified-project-ref'

if ($ProjectRef -eq 'replace-with-verified-project-ref') {
    throw 'Set $ProjectRef to the verified staging project ref before continuing.'
}

& $Supabase --version
& $Supabase migration list --help
& $Supabase db push --help
& $Supabase db dump --help
& $Supabase functions deploy --help

& $Supabase login
& $Supabase link --project-ref $ProjectRef
& $Supabase migration list --remote
& $Supabase db push --remote --dry-run
```

Stop if the linked ref is wrong, history is unexpected, the dry run has an unreviewed migration, the timestamp is rejected, or remote schema drift is reported. `--remote --dry-run` is a preflight only; it is not a substitute for review or a backup. Never run `supabase db reset` against a shared or production project.

Only after the target, backup/recovery plan, staging run, and production change have been approved, apply the reviewed pending chain:

```powershell
& $Supabase db push --remote
& $Supabase migration list --remote
```

Do not mix CLI migration application with manual execution of migration files in the Dashboard SQL Editor. Manual application can leave the Supabase migration ledger inconsistent. If the project was already modified through SQL Editor or another migration system, reconcile schema and ledger with a database owner before using `db push`.

### Seed execution

After migrations and the pre-seed row review, an authorized operator can open the linked project's Dashboard **SQL Editor**, inspect `supabase/seed.sql`, and run it once. The seed contains write statements; do not run it during this read-only preparation. If using a CLI SQL-file command instead, first confirm the installed CLI's `supabase db query --help` and target-selection semantics so it cannot address a local or unintended database.

### Function deployment

After schema deployment and secret setup, deploy the functions explicitly to the verified project:

```powershell
& $Supabase functions deploy generate-mcqs --project-ref $ProjectRef
& $Supabase functions deploy send-web-push --project-ref $ProjectRef
```

`send-web-push` is configured with `verify_jwt = false` because it is invoked by a database webhook; the handler must validate the configured webhook secret. Keep that secret in the function environment and send it only in the server-side webhook header. Configure and test this path before enabling the webhook. Do not expose the endpoint secret or VAPID private key to the browser.

## Post-migration verification queries

These are read-only SQL examples for an authorized operator to run **after approval and deployment**. They were not executed here. Compare results with the migration source and expected grants/policies; a query returning rows is not by itself proof that authorization is correct.

### 0. Migration history

```sql
select version, name
from supabase_migrations.schema_migrations
order by version;
```

Compare this ledger with the six local migration versions and the CLI's `supabase migration list --remote` output. Stop on missing, unexpected or duplicate versions; do not replay SQL to make the ledger appear consistent.

### 1. Application tables and RLS state

```sql
select n.nspname as schema_name,
       c.relname as table_name,
       c.relrowsecurity as rls_enabled,
       c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind in ('r', 'p')
order by c.relname;
```

Review every application table and confirm RLS is enabled. `relforcerowsecurity` need not be true when policies and ownership are designed for Supabase; evaluate it against the actual role model rather than changing it automatically.

### 2. Policies, including Storage policies

```sql
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname in ('public', 'storage')
order by schemaname, tablename, policyname;
```

Compare student ownership predicates, published-content predicates, admin-only writes, `notification_reads` / preference / subscription ownership, and Storage object rules with [SECURITY_AND_RLS.md](./SECURITY_AND_RLS.md). Specifically test with separate anon, student A, student B and admin sessions; catalog output alone does not prove access behavior.

### 3. Foreign keys and indexes

```sql
select conrelid::regclass as table_name,
       conname as constraint_name,
       pg_get_constraintdef(oid) as definition
from pg_constraint
where contype = 'f'
  and connamespace = 'public'::regnamespace
order by conrelid::regclass::text, conname;
```

```sql
select schemaname, tablename, indexname, indexdef
from pg_indexes
where schemaname in ('public', 'storage')
order by schemaname, tablename, indexname;
```

Confirm unique keys, foreign-key delete behavior, and query-leading indexes against the migration definitions. Review the Phase 6 push-endpoint unique index and any duplicate-removal effects.

### 4. Functions and security-definer execution surface

```sql
select p.oid::regprocedure as function_name,
       p.prosecdef as security_definer,
       p.proconfig as function_settings,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute,
       has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prokind = 'f'
order by p.oid::regprocedure::text;
```

For each `SECURITY DEFINER` routine, confirm its owner, fixed/restricted `search_path`, explicit authorization checks, and least-privilege `EXECUTE` grants. Pay particular attention to admin checks, signup role assignment, quiz scoring/deadlines, content-delete guards, publication notification functions, push subscription registration and service-role-only push claims. The expected security model is described in [SECURITY_AND_RLS.md](./SECURITY_AND_RLS.md); do not broaden grants to make a frontend call succeed.

### 5. Triggers and private Storage bucket

```sql
select n.nspname as schema_name,
       c.relname as table_name,
       t.tgname as trigger_name,
       pg_get_triggerdef(t.oid, true) as definition
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where not t.tgisinternal
  and n.nspname in ('public', 'storage')
order by n.nspname, c.relname, t.tgname;
```

```sql
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'dataprep-materials';
```

Confirm the bucket is private and its size/MIME settings match the reviewed migration. Test upload/read denial and published-object access using real disposable roles, not an owner session.

### 6. Answer-safe practice surface

```sql
select column_name
from information_schema.columns
where table_schema = 'public'
  and table_name = 'practice_questions'
order by ordinal_position;
```

Verify that `correct_option` and `explanation` are not exposed by this practice view. Also inspect the RPC grants and test actual anonymous and student start responses before accepting quiz access.

### 7. Seed comparison

```sql
with expected(week_number, title) as (
  values
    (1, 'Introduction to Data Science'),
    (2, 'Statistics and Probability'),
    (3, 'Python Fundamentals'),
    (4, 'Python Data Structures'),
    (5, 'Exception Handling and OOP'),
    (6, 'NumPy and Pandas'),
    (7, 'Data Visualization and Libraries'),
    (8, 'Data Preprocessing'),
    (9, 'Machine Learning Algorithms'),
    (10, 'ANN, Logistic Regression and Clustering'),
    (11, 'Deep Learning'),
    (12, 'End-to-End Machine Learning Projects')
)
select coalesce(e.week_number, w.week_number) as week_number,
       e.title as expected_title,
       w.title as actual_title
from expected e
full outer join public.weeks w using (week_number)
where e.week_number is null
   or w.week_number is null
   or e.title is distinct from w.title
order by week_number;
```

An empty result indicates the expected 12 week numbers/titles match. Separately inspect publication flags and descriptions; this query does not certify course content or publication readiness.

## Required Edge Functions and configuration

| Function | Required configuration | Purpose / deployment gate |
|---|---|---|
| `generate-mcqs` | Edge Function secrets: `AI_PROVIDER_API_KEY`, `AI_MODEL`; optional `AI_PROVIDER_URL`; set `APP_ORIGIN` to the exact allowed frontend origin. The function also reads Supabase URL/anon-key runtime values. | Authenticated admin-only generation from extracted material; generated questions remain drafts for review. Configure only when a real provider and approved source materials are available. AI credentials are not present locally. |
| `send-web-push` | Edge Function secrets: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `NOTIFICATION_WEBHOOK_SECRET`; Supabase URL and service-role runtime values are required server-side. The database webhook must call the deployed endpoint with the matching secret header. | Optional push delivery. Deploy and configure the webhook only after the handler's shared-secret validation and subscription/pref checks are reviewed in staging. No VAPID or webhook secrets are configured locally. |

Frontend setup, when applicable, uses only public `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and optional public `VITE_VAPID_PUBLIC_KEY`. Never use a service-role key or private VAPID key as a `VITE_` variable. The in-app notification database behavior does not require successful browser push delivery.

The current local `VITE_VAPID_PUBLIC_KEY` value is only 21 characters and cannot represent the required 65-byte P-256 application-server public key. Browser push will not be ready until this is replaced with the correct public key matching the server-side VAPID private key. No private VAPID value was read or printed.

## Pending configuration and operator decisions

- The project-local Supabase CLI 3.1.0 is present; confirm the target project's ref and migration history before any remote operation. Use `--remote` explicitly because this CLI defaults to local.
- Install and start Docker Desktop before relying on `supabase db dump`; it is unavailable locally.
- Identify and verify the intended staging project ref and project owner access; configure auth redirect URLs and email delivery.
- Confirm backup/PITR and recovery procedure; stage the migration chain before production.
- Decide whether the target is truly empty or has pre-existing schema/data requiring reconciliation.
- Review the Phase 6 timestamp against the actual installed CLI's dry run; do not rename an already-recorded migration.
- Review the seed's overwrite behavior and existing week rows before execution.
- Local `.env` contains non-empty public frontend variable values, but they have not been validated; configure the correct public values in the frontend host.
- Configure AI and push secrets only in Supabase's server-side secret store; deploy functions and webhook after staging tests.
- Replace and test the local VAPID public key before enabling browser push; configure its matching private key only as a server-side Edge Function secret.
- Promote the first confirmed admin account using the owner-only procedure in [SECURITY_AND_RLS.md](./SECURITY_AND_RLS.md), not from frontend code.
- Use administrator-supplied course materials only. The 12 seeded weeks are an editable shell, not verified or published course content.

## Verification boundary

**Verified locally:** file presence, migration ordering/dependency chain by static inspection, current config contents, seed titles and update-on-conflict behavior, and referenced Edge Function configuration names.  
**Not verified:** PostgreSQL parsing/execution, actual remote migration history, live schema/RLS/grants/triggers, Auth flows, Storage permissions, AI provider calls, push delivery, student/admin isolation, seed state, or production behavior.  
**Approval gate:** No deployment-related changes or remote operations are authorized by this report. Wait for explicit user approval before connecting, applying migrations, seeding, deploying functions, or changing project configuration.
