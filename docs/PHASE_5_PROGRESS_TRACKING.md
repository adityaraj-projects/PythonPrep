# Phase 5: Progress tracking

## Database

Migration:
`supabase/migrations/20261110250000_student_learning_progress.sql`

### `student_topic_progress`

- `user_id` references `auth.users`.
- `week_id` and `topic_id` use the existing composite topic/week relationship.
- `is_completed` and `completed_at` are constrained to stay consistent.
- Primary key `(user_id, topic_id)` prevents duplicate progress rows.
- `updated_at` is maintained by the existing `public.set_updated_at()` trigger.
- Index `(user_id, week_id, is_completed)` supports student week/course summaries.

Authenticated students can select, insert, and update only rows whose `user_id`
matches `auth.uid()`. Insert/update policies also require the topic's week to
be published. Students cannot delete progress rows; undoing completion updates
the row to `is_completed = false` and `completed_at = null`.

Completed weeks are derived only when a published week has at least one topic
and every one of its published topics is completed. Overall course progress is
completed topics divided by published topics. Public visitors do not query or
create progress records.

### `student_learning_activity`

Each row records a week, optional topic/material, and access timestamp. A
generated activity key plus `(user_id, activity_key)` uniqueness makes
re-access update the existing location rather than creating duplicate rows.
The database trigger sets the access timestamp. Authenticated students may
read and refresh their own activity for published content only. Rows are not
used to infer quiz scores or topic completion.

## UI behavior

The Learning Path and Profile read progress only for the current authenticated
user. Topic completion and undo are written through the `student_topic_progress`
table; database RLS is authoritative if the client submits a different user ID.
Continue Learning resolves the most recent recorded activity that still points
to published content. When no activity exists, the dashboard offers the first
published week as a starting point and does not fabricate a prior activity.

## Security verification boundary

The migration and UI were reviewed statically. RLS has not been exercised on
the target Supabase database because project credentials and database tooling
were unavailable. Verify that one student cannot read or modify another
student's progress/activity, and that unpublished topic/week writes are
rejected, before production rollout.
