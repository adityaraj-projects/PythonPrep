# Phase 7 security report

**Review date:** 2026-11-11  
**Review type:** Static source/migration review. No live database, deployed function, browser network capture, or production bundle scan was performed.

## Summary

The code uses Supabase Auth, RLS, server-side quiz scoring, private Storage policies, and server-only Edge Function secrets. No unsafe frontend service-role key or direct client score write was found in the inspected source. This does not establish that the deployed database has these migrations or that its effective grants match the files. Treat the live authorization status as **unverified** until the tests below are run against staging.

## Findings

| Priority | Area | Finding | Status / action |
|---|---|---|---|
| High operational | Phase 6 migration | The migration deletes all but the newest push-subscription row for duplicate endpoints before enforcing uniqueness. Applying it can remove existing subscription records. | Count duplicates and securely back up/approve rows before applying; see [PHASE_7_MIGRATION_RUNBOOK.md](./PHASE_7_MIGRATION_RUNBOOK.md). |
| Medium content isolation | Topics | There is no per-topic publication column/policy. A topic under a published week is visible even if an administrator intended it to remain a draft. | Add a forward migration and update admin UI, learning fetches, publication notifications, and RLS together if topic-level drafts are required. |
| Medium delivery reliability | Web Push | `claim_notification_push_delivery` is called before sends. Non-expired transient errors are logged, but the claim prevents automatic retry. | Implement a durable per-recipient delivery/outbox state and bounded retry policy before treating push as reliable. |
| Medium content integrity | MCQ generation | Generated stems are deduplicated within one response only, not against existing questions. | Require administrator duplicate review or add a carefully normalized duplicate detection workflow; do not auto-publish. |
| Informational | AI CORS | `generate-mcqs` allows `*` when `APP_ORIGIN` is absent, while still requiring a valid session and DB-verified admin role. | Set exact `APP_ORIGIN` in every deployed environment. |
| Informational | Secrets/configuration | Local frontend configuration has only Supabase URL/anon key and optional public VAPID key; no local `.env` exists. Server secrets are not live-configured here. | Set only required frontend public values and Edge Function secrets in their respective platforms; run a secret scan on the built bundle. |
| Informational | Migration identifier | The Phase 6 filename has hour `26`, outside normal timestamp convention. | Confirm CLI handling and remote migration history before first deployment; never rename a version already applied. |

No claim of tested exploitability is made. The findings above are release-risk and configuration issues identified by static review.

## Controls observed in source

- `handle_new_user` inserts a `student` role; there is no public admin registration path or client role-write policy/grant.
- `is_admin()` reads `user_roles` using the authenticated user id. Admin routes are UX guards only; database policies and the generation Edge Function check authorization independently.
- `practice_questions` excludes answer keys and explanations. The session table has no browser grants; the submit RPC checks session ownership and computes results against server-side correct answers.
- Quiz attempts are inserted by the scoring RPC and read under user ownership. Profiles, progress, bookmarks, learning activity, notification reads/preferences, and push subscriptions use owner-scoped RLS.
- The private Storage bucket permits admin write operations and only exposes objects associated with published material in published weeks.
- Edge Function code reads AI/VAPID/service-role/webhook secrets from server environment variables. `.env.example` contains only the Supabase URL, anon key, and public VAPID key.
- Push webhook endpoint JWT verification is disabled only for `send-web-push`; the handler requires a dedicated secret header before reading the event. `claim_notification_push_delivery` checks `auth.role() = service_role`.
- The service worker excludes cross-origin requests, API/Auth/Storage/functions paths, and private routes from generic caches. Quiz answers and submissions are not queued offline.

## Required live security probes

1. Inspect effective table/view/function grants and RLS in the linked staging project after migrations.
2. With anon access, verify only published weeks/materials/questions are returned and neither correct answers nor explanations appear in start responses.
3. With Student A and Student B, attempt direct cross-user reads/writes for profiles, attempts, progress, bookmarks, notification reads/preferences, and subscriptions.
4. With a student token, attempt week/topic/material/question writes, extraction reads, Storage uploads, and admin RPC/Edge Function invocation.
5. Verify an unpublished material has no downloadable/signed access, while a published resource behaves as intended.
6. Call both Edge Functions without credentials, with a student token, and with an admin token; verify expected 401/403/200 behavior without exposing response secrets.
7. Call `send-web-push` without and with an invalid webhook secret; verify it returns before querying notification data. Test a real staging event and expired endpoint cleanup.
8. Scan built frontend assets for high-risk credential patterns without placing secrets in test inputs, logs, or the report.
9. Verify RLS again after every schema/policy change; source text alone is insufficient.

See [PHASE_7_INTEGRATION_TESTS.md](./PHASE_7_INTEGRATION_TESTS.md) for the complete blocked workflow matrix.
