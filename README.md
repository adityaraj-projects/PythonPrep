# DataPrep

DataPrep is a 12-week learning and practice site for data science and Python. It uses React, TypeScript, Vite, Tailwind CSS, and Supabase.

## Features

- Week-by-week course materials and topic navigation
- MCQ practice with immediate correctness feedback, explanations, and saved quiz history
- A separate NPTEL assignments area with single-answer and multiple-answer questions
- Student profiles, bookmarks, learning progress, and recent activity
- Admin pages for weeks, topics, materials, questions, and assignments
- Light and dark themes, responsive layouts, and installable PWA support
- Offline support for previously cached public course pages and materials

## Run locally

Requirements: Node.js and npm.

```sh
npm ci
```

Copy `.env.example` to `.env` and configure the Supabase values:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
```

Then start the development server:

```sh
npm run dev
```

The Supabase URL and publishable/anon key are intended for browser use. **Never add a Supabase service-role key, private VAPID key, or other secret to a `VITE_` variable or commit it to Git.** `.env` is ignored by Git; `.env.example` contains placeholders only.

## Checks and production build

```sh
npm test
npm run lint
npm run build
npm run preview
```

The production build is written to `dist/`.

## Supabase setup

Apply the SQL migrations in `supabase/migrations/` to the Supabase project in order. For an existing project, first check which migrations have already been applied; do not reset production or replay migrations blindly.

- [Migration runbook](docs/PHASE_7_MIGRATION_RUNBOOK.md)
- [Security and row-level security](docs/SECURITY_AND_RLS.md)
- [Database schema](docs/DATABASE_SCHEMA.md)
- [NPTEL assignments setup and import](docs/NPTEL_ASSIGNMENTS_SETUP.md)

New sign-ups receive the `student` role. An existing project owner must promote selected accounts to `admin` using the secured procedure in the security guide. Admin routes also enforce the account role.

## Netlify deployment

This repository includes `netlify.toml` for `npm run build`, publishing `dist/`, and routing client-side paths back to the app shell.

1. Import this repository into Netlify and use the detected `netlify.toml` settings.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the Netlify site environment variables. Existing deployments may continue using the legacy `VITE_SUPABASE_ANON_KEY` name.
3. Deploy, then verify sign-in, course content, quizzes, and admin access against the intended Supabase project.

`VITE_VAPID_PUBLIC_KEY` is optional and only needed when push notifications are configured. The matching private VAPID key belongs in Supabase Edge Function secrets, never in this repository.

## Course content and answer keys

The `data/` folder is intentionally excluded from this public repository. It contains course PDFs, source material, question banks, and NPTEL solution files/answer keys. Keep those source files private. Published materials and protected quiz answers should be stored in Supabase using the documented admin workflows; do not publish answer-key files in a public Git repository.

The app build does not create, migrate, or populate a Supabase database. Complete the database setup and content import separately before relying on a deployment.

## More documentation

- [PWA and offline learning](docs/PHASE_6_PWA.md)
- [Offline limitations](docs/PHASE_6_OFFLINE_SUPPORT.md)
- [Authentication](docs/AUTHENTICATION.md)
- [Production deployment preparation](docs/PHASE_7_PRODUCTION_DEPLOYMENT.md)
- [Security report](docs/PHASE_7_SECURITY_REPORT.md)
