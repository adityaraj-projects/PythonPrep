# Phase 5: Material bookmarks

## Data model

`supabase/migrations/20261110250000_student_learning_progress.sql` creates
`public.student_material_bookmarks` with:

- `user_id` referencing `auth.users`.
- `material_id` referencing `public.materials`.
- `created_at` set by the database.
- Composite primary key `(user_id, material_id)` to prevent duplicates.
- An index on `(user_id, created_at desc)` for the student's saved list.

RLS is enabled. Students can select/delete only rows where `user_id = auth.uid()`.
Insert policy verifies the student owns the row and the referenced material and
week are both published. Anonymous visitors cannot query or change bookmarks.

## Student experience

Signed-in students can add/remove bookmarks from the published Materials list,
topic material list, or material viewer. `/bookmarks` lists the current user's
published saved materials and links to the secure material viewer. The Learning
dashboard and Profile show the count; unauthenticated visitors see published
materials but no personalized bookmark controls or data.

The client uses a duplicate-safe upsert for adding bookmarks and scopes deletes
to both the current user ID and material ID. Database RLS and the composite
primary key remain the enforcement boundary.

## Storage access

Bookmarking does not grant access to unpublished files. The viewer requests a
short-lived signed URL from the existing private `dataprep-materials` bucket
only for a material already selected through published-content policies. No
service-role key is present in the browser.

Live RLS and signed-URL tests remain pending until the migration is applied to
the target Supabase project.
