# Security and Row Level Security

RLS is enabled for each application table by its schema migration. Database
authorization uses `auth.uid()` and `public.is_admin()`, a stable security-definer
function with an empty `search_path`. Frontend state and user metadata are never
trusted for access decisions.

## Access summary

- Anonymous and signed-in visitors can read published weeks, topics in published
  weeks, and published materials in published weeks.
- Published practice MCQs are exposed through `practice_questions`, which omits answer
  keys and explanations. The base `questions` table is admin-only. Practice sessions
  are inaccessible to browser roles; `save_practice_answers` validates timed answer
  checkpoints, and `submit_practice_quiz` validates deadlines and scores in
  PostgreSQL. The older `submit_quiz_attempt` RPC is revoked by the MCQ migration.
- Users can read/update their own profile and read their own role. Admins can read
  profiles. Role changes are reserved for the project owner using the SQL Editor.
- Users can read only their own quiz attempts. The client cannot insert or change
  scores directly.
- Students can read only published notifications that are global or targeted to
  their account; admins can manage drafts and published notification records.
  Students can manage only their own read state, preferences, and push subscriptions.
- A browser push endpoint is unique across accounts. The authenticated
  `register_push_subscription` function transfers an endpoint to the current
  account when a browser account changes, preventing notifications for a previous
  account from being delivered to the same browser.
- Course publication triggers create deduplicated notifications only when published
  content becomes visible. The push-delivery claim RPC is restricted to the Supabase
  service role.
- The `send-web-push` Edge Function accepts only database webhooks carrying the
  configured server-side webhook secret. It loads published notification rows and
  opted-in subscriptions using the service role, applies per-category preferences,
  and removes expired endpoints. VAPID private keys and the service-role key are
  Edge Function secrets, never frontend variables.
- The service worker caches only the public app shell and static same-origin assets;
  it excludes authenticated/admin routes and all API/storage requests. Public course
  metadata and explicitly saved published PDFs are stored in browser IndexedDB with
  seven-day expiration. Offline progress queue entries are user-scoped and contain
  only topic completion changes, never quiz answers or auth tokens.
- The `handle_new_user` trigger always assigns `student`; the client cannot insert or
  update role rows.
- Phase 4's `material_extractions` table is admin-only. The private
  `dataprep-materials` Storage bucket permits admin uploads/updates/deletes and
  reads of objects attached to published materials in published weeks.
- The `generate-mcqs` Edge Function verifies the caller's Supabase session and
  checks `public.is_admin()` before reading extracted material text. The model
  API key is an Edge Function secret, never a browser variable. Generated MCQs
  are source-linked unpublished drafts until an admin reviews and publishes them.
- Content deletion is guarded against removing questions, topics, or weeks
  referenced by saved quiz results. The trigger function uses a restricted
  `SECURITY DEFINER` context so attempt RLS cannot hide another student's result;
  browser roles cannot call it directly.
- Phase 5 progress, bookmarks, and learning-activity tables each enforce
  `user_id = auth.uid()` for student reads/writes. Progress/activity/bookmark
  insert policies also require published course content. Anonymous users receive
  no grants on these tables; public content browsing does not create user records.

## Promote the first administrator

1. Register the account through the normal student registration flow and confirm its
   email.
2. In the Supabase Dashboard, open **SQL Editor** using the project owner's database
   access. Replace the email below and run it once. It refuses to promote an
   unconfirmed/missing account or if an admin already exists.

```sql
do $$
declare
  target_user_id uuid;
begin
  if exists (select 1 from public.user_roles where role = 'admin') then
    raise exception 'An admin already exists; use a reviewed owner-only SQL update for subsequent promotions.';
  end if;

  select id into target_user_id
  from auth.users
  where lower(email) = lower('owner@example.com')
    and email_confirmed_at is not null;

  if target_user_id is null then
    raise exception 'No confirmed account found for that email.';
  end if;

  update public.user_roles
  set role = 'admin'
  where user_id = target_user_id;

  if not found then
    raise exception 'The account has no role row; verify the signup trigger was applied.';
  end if;
end;
$$;
```

Never expose database owner credentials, service-role keys, or this SQL operation in
the browser. Subsequent role changes should be performed by an owner in the SQL
Editor after verifying the target account.

## Operational cautions

The Vite `anon` key is a public client key; RLS is the security boundary. Keep
Supabase Auth redirect URLs constrained to trusted site origins, use HTTPS in
production, and configure database backups and email delivery. Push subscription
browser push requires the optional Edge Function and VAPID configuration described
in [PHASE_6_WEB_PUSH.md](./PHASE_6_WEB_PUSH.md).

Phase 4 adds further static analysis and outstanding live probes in
[PHASE_4_SECURITY_REVIEW.md](./PHASE_4_SECURITY_REVIEW.md) and
[SUPABASE_LIVE_VERIFICATION.md](./SUPABASE_LIVE_VERIFICATION.md).
Phase 5 policies and remaining live checks are documented in
[PHASE_5_PROGRESS_TRACKING.md](./PHASE_5_PROGRESS_TRACKING.md) and
[PHASE_5_TEST_REPORT.md](./PHASE_5_TEST_REPORT.md).
