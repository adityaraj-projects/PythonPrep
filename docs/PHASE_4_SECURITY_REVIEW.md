# Phase 4: Security review

## Controls reviewed in source

- Admin routes use the existing protected admin access flow; database policies
  independently check `public.is_admin()`.
- Standard registration inserts a student role. Frontend role state is not
  used to grant database permissions.
- Material uploads and updates require an authenticated admin. Storage is
  private, and public reads are limited to objects attached to published
  materials in published weeks.
- Extracted text is stored separately from learner-visible material metadata
  and is admin-only under RLS.
- The generation Edge Function verifies the bearer session and the database
  admin role before accessing source text. Provider credentials are read from
  server-side Edge Function secrets.
- Generated questions are validated and saved as drafts; public question
  access continues through the answer-safe `practice_questions` view.
- Quiz answers and scores continue to be evaluated by database functions.
  Timed submissions use server-side answer checkpoints and deadline checks.
- Security-definer database functions use an empty `search_path`, schema
  qualify application objects, and have explicit execute grants. The
  content-delete trigger runs as the function owner so RLS cannot hide another
  student's attempts; direct execution is revoked from browser roles.

## Review correction

Static inspection found that the first version of the Phase 4 content-delete
guard could query `quiz_attempts` under the invoking admin's RLS view, which
could miss other students' history. The guard was changed to a
`SECURITY DEFINER` trigger function with `search_path = ''` and no direct
browser-role execute grant. An unrelated fallback that blocked content
deletion whenever any empty legacy attempt existed was removed. The migration
now uses `CREATE OR REPLACE VIEW` to preserve the existing answer-safe view and
its dependencies instead of dropping it.

## Verification boundary

This is a static source review, not a live penetration test. No Supabase
credentials were available, so PostgreSQL migration application, RLS behavior,
Storage access, Edge Function authorization, provider behavior, and student vs
admin separation have not been verified against a deployed project. Apply the
migration to a non-production project and execute the live checklist in
[SUPABASE_LIVE_VERIFICATION.md](./SUPABASE_LIVE_VERIFICATION.md) before
production rollout.
