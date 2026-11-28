# Phase 6: Web Push

Web Push is optional. The in-app notification center remains functional if push
credentials or browser support are unavailable.

## Provisioning and deployment

1. Generate a VAPID public/private key pair using a trusted Web Push tool.
2. Add the public key to the frontend `.env` as `VITE_VAPID_PUBLIC_KEY`. This key
   is public and is used only by the browser to create subscriptions.
3. Set Supabase Edge Function secrets:

   ```text
   supabase secrets set VAPID_PUBLIC_KEY=<public-key>
   supabase secrets set VAPID_PRIVATE_KEY=<private-key>
   supabase secrets set VAPID_SUBJECT=mailto:<operator-email>
   supabase secrets set NOTIFICATION_WEBHOOK_SECRET=<high-entropy-random-secret>
   ```

   `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided to deployed Edge
   Functions by Supabase. Never add the service-role key or private VAPID key to
   `.env`, source code, or a frontend bundle.
4. Deploy `supabase/functions/send-web-push/index.ts` with
   `supabase functions deploy send-web-push`. Its
   `supabase/config.toml` entry disables JWT verification because database
   webhooks authenticate using the separate secret header.
5. Configure a Supabase Database Webhook for `notifications` insert/update
   events. Set URL to the deployed function and supply
   `x-notification-webhook-secret`. Only published notifications are delivered;
   the function re-reads the row with server credentials and uses an atomic
   service-role-only claim to avoid duplicate sends.
6. Rebuild and deploy the frontend after setting the public VAPID key.

The function applies per-user push preferences and category preferences. Expired
410/404 endpoints are deleted. Other provider errors are logged by the function;
delivery is best-effort and does not change in-app notification persistence.
Each browser endpoint belongs to one account at a time; when a different account
enables push in that browser, the registration RPC replaces its prior owner.

## Browser behavior

The browser permission prompt appears only after the user explicitly selects
**Enable browser push** in Profile. Disabling unsubscribes the browser and removes
the current account's subscription row. Subscription writes are user-scoped by
RLS. No push delivery is claimed until the Edge Function, VAPID secrets, and
database webhook have been configured and tested against the target Supabase
project.

iOS/iPadOS Web Push is supported by current versions only for web apps added to
the Home Screen. Users must install DataPrep from Safari before enabling push;
the browser controls permission prompts and delivery behavior.
