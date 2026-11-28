# Phase 7 production deployment preparation

**No deployment was performed.** Use a staging deployment and project first. Production rollout requires owner approval, backups, reviewed migration history, and completed integration tests.

## 1. Frontend (Vercel)

1. Import the existing DataPrep project; use the repository root containing `package.json`.
2. Build command: `npm run build`. Output directory: `dist`. Install from the committed `package-lock.json` with `npm ci`.
3. Configure these frontend environment variables for Preview and Production:

   | Name | Value / handling |
   |---|---|
   | `VITE_SUPABASE_URL` | Supabase project URL |
   | `VITE_SUPABASE_ANON_KEY` | Supabase anon/publishable key; expected to be public and protected by RLS |
   | `VITE_VAPID_PUBLIC_KEY` | Optional public VAPID key; leave unset until Web Push is configured |

   Never add `service_role`, AI provider keys, VAPID private keys, or the database-webhook secret to Vercel frontend variables. Anything prefixed `VITE_` is compiled into browser code.
4. Configure HTTPS and SPA fallback/rewrite so nested React routes (for example `/learning/1` and `/admin/materials`) serve the SPA entry point on direct request/reload while static assets remain served normally. No Vercel config is currently present.
5. Configure exact Supabase Auth Site URL and redirect allowlist for the deployed origin, including password-reset callback `/reset-password`. Keep preview origins constrained to approved preview deployments.
6. Deploy Preview first, test direct route reloads, responsive pages, PWA installation, and public flows, then promote the approved build to Production.

## 2. Supabase database and course content

1. Select the intended project ref and validate backups/PITR.
2. Follow [PHASE_7_MIGRATION_RUNBOOK.md](./PHASE_7_MIGRATION_RUNBOOK.md). Apply only migrations missing from remote history; never reset or replay production migrations.
3. Review duplicate push endpoints before Phase 6; back up affected subscription rows before that migration can remove duplicates.
4. Run `seed.sql` once only after inspecting existing week rows. The seed can overwrite edited titles.
5. Keep weeks unpublished until the administrator has supplied, reviewed, and approved the original SWAYAM course content.
6. Confirm RLS and Storage with separate admin/student accounts before importing real content.

## 3. Supabase Edge Functions and server secrets

Deploy after the database chain is complete:

```powershell
supabase functions deploy generate-mcqs
supabase functions deploy send-web-push
```

Set `APP_ORIGIN` to the exact production origin. Configure the AI provider only after the project owner approves the provider, data handling, model, and billing:

```text
AI_PROVIDER_API_KEY
AI_MODEL
AI_PROVIDER_URL (optional; OpenAI-compatible endpoint)
APP_ORIGIN
```

Set these only as Supabase Edge Function secrets for push:

```text
VAPID_PUBLIC_KEY
VAPID_PRIVATE_KEY
VAPID_SUBJECT
NOTIFICATION_WEBHOOK_SECRET
```

Supabase supplies its project URL and function keys in the Edge runtime. Follow the function-specific provider requirements; do not copy any server key to `.env`, a Vercel `VITE_` variable, source, SQL seed, or logs.

`send-web-push` is configured with `verify_jwt = false` because it is invoked by a database webhook. Configure that webhook only after setting a high-entropy secret header named `x-notification-webhook-secret`; verify unauthorized requests receive 401 before enabling the webhook. `generate-mcqs` relies on JWT verification plus explicit session/admin checks.

## 4. Storage

The Phase 4 migration creates a private `dataprep-materials` bucket with a 20 MiB limit and an allowlist of PDF, JPEG, PNG, WebP, and plain text. Verify the existing bucket settings if it was created previously; the migration's `ON CONFLICT DO NOTHING` will not update its configuration. Test student upload denial and unpublished object denial before importing documents. Avoid public bucket URLs for private content; the viewer uses short-lived signed URLs.

## 5. Web Push and PWA

- Build the frontend with the public VAPID key only after push secrets and the webhook are configured.
- Ask for permission only after a student explicitly enables push; test unsubscribe and account replacement.
- Use HTTPS for the deployed PWA. Verify manifest icons, service-worker install/update, offline fallback, cache expiration, previously visited learning routes, saved PDFs, and reconnect synchronization.
- iOS/iPadOS push requires supported OS/browser versions and an app added to the Home Screen. Do not promise push on unsupported platforms.
- In-app notifications do not depend on Web Push configuration.

## 6. Release gate

Production is not ready until an operator records: migration ledger before/after, seed verification, RLS and Storage tests, admin/student separation, answer-key response inspection, AI draft-only behavior, webhook authorization and real test delivery (if enabled), Vercel nested-route behavior, PWA/offline tests, and an approved rollback/recovery plan. Current state and blocked tests are listed in [PHASE_7_INTEGRATION_TESTS.md](./PHASE_7_INTEGRATION_TESTS.md).
