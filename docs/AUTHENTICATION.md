# Authentication

## Configure the app

1. Copy `.env.example` to `.env`.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the Supabase
   project's public API settings. Existing deployments can use the legacy
   `VITE_SUPABASE_ANON_KEY` alias. Never put a service-role/secret key in a `VITE_`
   variable or frontend code.
3. In Supabase Auth URL Configuration, set the local/site URL and allow
   `<site-origin>/reset-password` as a redirect URL.
4. Configure email confirmation and SMTP according to the deployment environment.

The shared browser client is `src/lib/supabase.ts`. Supabase Auth persists and
refreshes its session in the browser. `AuthProvider` exposes session, account role,
and auth actions; no mock authentication is used. Without credentials, the public
learning UI still works and auth forms display setup guidance.

## Flows and routes

- `/register`: creates a regular account; signup metadata can set only the display
  name. A database trigger creates the profile and `student` role.
- `/login`: password login; restricted routes return to the requested URL after login.
- `/forgot-password` and `/reset-password`: request an email and accept its recovery
  session to set a new password.
- `/profile` and `/notifications`: signed-in users only.
- `/practice/history`: signed-in users only; RLS exposes their own saved attempts.
  Practice and immediate quiz results remain public.
- `/admin/*`: signed-in admin role only.
- `/learning`, `/practice`, and `/materials` remain public.

The navbar provides logout when signed in. Registration does not offer an admin
option.

## Tests

With valid Supabase credentials and the migration applied, manually verify registration
(including email confirmation), login/logout, browser reload/session persistence,
forgot-password recovery, student redirects, and admin access after manual promotion.
