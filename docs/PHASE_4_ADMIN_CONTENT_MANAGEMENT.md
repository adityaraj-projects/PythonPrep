# Phase 4: Admin content management

## Setup

Apply migrations in filename order, including
`supabase/migrations/20261110240000_phase4_content_management.sql`, then seed
the initial course weeks with `supabase/seed.sql` if they are not already
present. The migration creates the private `dataprep-materials` Storage bucket
and its policies. Admin operations require a user whose `public.user_roles`
row has `role = 'admin'`; normal registration always creates a student.

The admin area supports:

- Editing week titles, descriptions, display order, and publication state.
- Creating and editing topics under their week and changing topic order.
- Uploading, replacing, publishing, unpublishing, and deleting course
  materials, with week/topic metadata.
- Creating manual question drafts and reviewing, approving, rejecting, and
  publishing question records.

Only published weeks, materials, and questions are available to public
learning flows. Draft questions are inserted with `is_published = false` and
`review_status = 'draft'`. Publishing requires an explicit admin review action.
Question source references are retained; referenced materials cannot be
deleted, and questions, topics, or weeks referenced by saved quiz results
cannot be deleted.

## Materials

Files are stored in the private `dataprep-materials` bucket. Public downloads
use short-lived signed URLs and are permitted only when both the material and
its week are published. Uploaded files are limited to 20 MB and PDF, JPEG, PNG,
WebP, or plain text.

PDF text is extracted page-by-page in the admin browser and stored in
`public.material_extractions`, which is RLS-protected for admins only. Plain
text files are extracted as one page. Empty/scanned PDFs are marked
`needs_ocr`; no OCR service is included. Images are stored for learners but are
not OCR-processed. See [PHASE_4_MATERIAL_PROCESSING.md](./PHASE_4_MATERIAL_PROCESSING.md).

## Operational notes

- The initial seed contains week metadata only; it does not fabricate topics,
  materials, or MCQs.
- Admin promotion is an owner-only SQL operation documented in
  [SECURITY_AND_RLS.md](./SECURITY_AND_RLS.md).
- Keep course content unpublished until its title, file, topic, and any
  associated questions have been reviewed.
- File replacement is blocked when generated questions cite the material.
  Upload a new material record instead to preserve source references.

The migration has been reviewed statically but has not been applied to a live
Supabase project in this environment. See
[SUPABASE_LIVE_VERIFICATION.md](./SUPABASE_LIVE_VERIFICATION.md) for the
remaining setup and verification steps.
