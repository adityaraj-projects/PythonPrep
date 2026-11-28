# Phase 6: Progressive Web App

DataPrep uses one custom Vite-served service worker at `/sw.js`; no PWA plugin or
second worker is installed. `manifest.webmanifest` declares the app name,
standalone display, theme colors, start URL, and SVG/PNG icons. The HTML head
includes the manifest, theme color, and Apple touch icon.

The worker is registered only in production. It caches the public app shell,
offline fallback, manifest, and same-origin static assets. Cache entries expire
after seven days; the static asset cache is limited to 60 entries. The app shell
is the SPA document only, not a cached authenticated response.

Admin/auth/profile/notification/bookmark routes are never cached. Supabase
Auth, REST, Storage, Functions, and all cross-origin requests bypass the worker.
When offline, a private route displays the offline fallback rather than a cached
page. Browser support and install prompts remain controlled by the platform.

On iOS/iPadOS, users can add DataPrep to the Home Screen in Safari. The
standalone manifest and Apple touch icon are provided; Web Push additionally
requires the installed Home Screen app on supported iOS releases.
