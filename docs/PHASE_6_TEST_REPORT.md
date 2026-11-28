# Phase 6 test report

## Local validation

| Command | Result |
|---|---|
| `npm test` | **PASS** — 11 test files, 44 tests |
| `npm run build` | **PASS** — TypeScript and Vite production build; Phase 7 route splitting removed the 500 kB chunk advisory |
| `npm run lint` | **PASS with 15 warnings** — existing React effect/purity/static-component diagnostics; 0 lint errors |
| Standalone runtime validation | **PASS** — 4/4 assertions in the earlier Phase 6 run: build, lint, test suite, and public practice-route browser smoke |

The local tests cover existing Phase 3/4/5 regression utilities, notification
fetch/read/draft/preferences flows, notification RLS/deduplication migration
guards, push permission/subscription cleanup, PWA manifest/service-worker routing
and cache exclusions, offline cache expiration/conflict handling, and progress
queue coalescing. Phase 7 added route-level lazy loading and re-ran the build:
the main entry is now 298.41 kB (92.57 kB gzip), the largest route chunk is
456.90 kB (137.58 kB gzip), and the separately emitted PDF worker is 1,271.91 kB. The build no
longer reports a chunk above Vite's 500 kB advisory threshold.

## Not verified live

No live Supabase migration, RLS isolation, database webhook, Edge Function, VAPID
delivery, installed PWA, or cross-device offline synchronization is claimed
without configured project credentials and deployed services. `.env` is absent;
the Supabase CLI, PostgreSQL client, and Deno are also unavailable in this
environment. The local TypeScript build does not type-check the Deno Edge
Function. Follow
[PHASE_6_NOTIFICATIONS.md](./PHASE_6_NOTIFICATIONS.md) and
[PHASE_6_WEB_PUSH.md](./PHASE_6_WEB_PUSH.md) before enabling production delivery.
