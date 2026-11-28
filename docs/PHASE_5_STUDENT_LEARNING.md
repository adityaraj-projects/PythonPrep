# Phase 5: Student learning experience

## What changed

The Learning Path now reads published weeks, topics, and materials from
Supabase rather than the Phase 1 mock learning data. Each published week opens
a week page with its published topics, topic-specific materials, practice link,
and completion status. Topic pages provide previous/next navigation, related
materials, a topic practice link, and completion controls for signed-in users.

The dashboard displays the configured 12-week course size, the number of
published weeks, published topic/material totals, student progress (when
signed in), current learning week, recently accessed materials, and a
Continue/Start Learning action. Public visitors can browse published content
but receive no personalized progress or activity record.

The materials index lists published resources and supports a week filter. A
material detail page creates a short-lived signed URL for private Storage
objects, previews PDFs in an embedded responsive viewer, shows title,
description, week/topic metadata, and provides a download/open action.
Bookmarks are available to signed-in students; material reading remains public
only where existing Storage policies permit it.

The Profile page now includes real course completion, bookmark count, recent
learning activity, and existing saved quiz performance. It retains existing
profile editing and account controls.

## Routes

- `/learning`: published course dashboard.
- `/learning/:weekNumber`: published week and its topics.
- `/learning/:weekNumber/topic/:topicId`: topic learning page.
- `/materials`: published materials.
- `/materials/:materialId`: published material viewer.
- `/bookmarks`: signed-in student's bookmarks.

The bookmarks route is protected by the existing `ProtectedRoute`. Other
learning routes remain public and do not write personalized state for visitors.

## Setup

Apply migrations in filename order, including
`supabase/migrations/20261110250000_student_learning_progress.sql`. Configure
the existing `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` environment values
and apply the existing Phase 1–4 migrations first. No service-role key or
Storage secret is used in the frontend.

The student progress migration stores topic completion, material bookmarks,
and accessed week/topic/material events. Its RLS policies bind every student
record to `auth.uid()` and permit new progress/activity only for published
course content.

## Limits

- Only published weeks, topics in those weeks, and published materials are
  displayed. Admins must publish course content for students to see it.
- The PDF viewer depends on browser PDF support. Scanned PDFs still need the
  Phase 4 OCR workflow, which is not implemented.
- Access is stored per student/week, topic, or material location; repeat access
  refreshes that location's database timestamp. Only the latest 20 locations
  are read for Continue Learning and recent activity.
- This implementation has not been tested against a live Supabase project in
  this environment; see [PHASE_5_TEST_REPORT.md](./PHASE_5_TEST_REPORT.md).
