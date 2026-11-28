# DataPrep database schema

The base schema is managed by `supabase/migrations/20261110200000_initial_schema_and_rls.sql`;
the MCQ sessions and saved-review extension is managed by
`supabase/migrations/20261110220000_mcq_practice_engine.sql`. Timed answer
checkpoints are managed by `supabase/migrations/20261110230000_enforce_mock_deadlines.sql`;
Phase 4 content management and course assessments are managed by
`supabase/migrations/20261110240000_phase4_content_management.sql`; Phase 5
student progress and bookmarks are managed by
`supabase/migrations/20261110250000_student_learning_progress.sql`. Phase 6
notification drafts, preferences, content-publication triggers, and push-delivery
claims are managed by `supabase/migrations/20261111260000_notifications_pwa.sql`.
Apply only pending migrations using the safeguards in
[PHASE_7_MIGRATION_RUNBOOK.md](./PHASE_7_MIGRATION_RUNBOOK.md). This project already
has `supabase/config.toml`; do not run `supabase init` over the existing files.
The seed adds the 12 week records with an upsert that overwrites matching titles,
so inspect existing rows before running it and do not rerun after administrators
edit titles. All seeded weeks start unpublished.

## Tables

| Table | Purpose | Important relationships |
|---|---|---|
| `profiles` | Student display name and avatar | `id` references `auth.users`; one profile per account |
| `user_roles` | Trusted student/admin authorization | One role per `auth.users` account |
| `weeks` | Ordered, publishable course weeks | `week_number` is unique and limited to 1–12 |
| `topics` | Ordered topics within a week | Cascades with its week; there is no individual topic publication flag |
| `materials` | Week/topic learning resources | Optional topic must belong to the same week |
| `material_extractions` | Admin-only extracted pages/text and processing status | One row per material |
| `questions` | Admin-managed MCQs, answer keys, review/publication state, source citation | Optional topic must belong to the same week |
| `quiz_attempts` | Quiz result history and question review | References the owning user; course assessments include week/topic breakdowns |
| `student_topic_progress` | Student topic completion status | Student/topic primary key; topic must belong to stored week |
| `student_material_bookmarks` | Student material bookmarks | Student/material primary key prevents duplicates |
| `student_learning_activity` | Student recent learning and resume point | References user, published week, optional topic/material |
| `notifications` | Published announcements and course updates | Students see published global or explicitly targeted rows; admins manage drafts |
| `notification_reads` | Per-user read state | Unique per notification/user pair |
| `push_subscriptions` | Per-user browser push endpoint data | Endpoint is unique across accounts; owner-only RLS and authenticated subscription-registration RPC prevent cross-account delivery |
| `user_notification_preferences` | Per-user in-app and push preferences | One row per auth user; students manage only their own settings |

UUID primary keys, foreign keys, check constraints, and query indexes are declared in
the migration. Profile and push-subscription `updated_at` fields are maintained by
database triggers.

Phase 4 adds `weeks.display_order` and upload metadata to `materials`, plus
`questions.is_published`, `review_status`, `source_material_id`, `source_page`,
and `generated_by`. Question/material source references are retained for audit
and content lifecycle safety. The `dataprep-materials` Storage bucket is
private; published object reads are controlled by Storage RLS.

Phase 5 enables RLS on student progress, bookmarks, and learning activity.
Students can read and modify only their own rows; inserts must refer to
published content. Completion state is stored per topic; completed weeks and
overall progress are derived from published topics, not client-supplied
statistics.

Phase 6 extends materials with an update timestamp and notifications with category, publication status, target user,
related course identifiers, and push-delivery idempotency. Publication triggers
create one in-app notification per published week, topic, material, or question;
repeated edits and unpublish/republish cycles do not create duplicates. The
`claim_notification_push_delivery` RPC is executable only by `service_role`.
Push subscriptions and preferences remain private to each student under RLS.

## Public practice questions

Do not grant direct question-table access to students. The `practice_questions` view
shows published questions and options without `correct_option` or `explanation`.
Quiz sessions are started and scored through `start_practice_quiz` and
`submit_practice_quiz`; PostgreSQL validates the session question IDs and calculates
the score. The `course` quiz type uses the same server-side scoring flow and
persists breakdowns by week and topic. See [MCQ_PRACTICE.md](./MCQ_PRACTICE.md)
and [PHASE_4_ADMIN_CONTENT_MANAGEMENT.md](./PHASE_4_ADMIN_CONTENT_MANAGEMENT.md)
for the full flows.
