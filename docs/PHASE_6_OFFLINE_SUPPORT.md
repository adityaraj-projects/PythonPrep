# Phase 6: Offline learning

## Cache boundaries

- The service worker caches only the public SPA shell, offline page, manifest,
  icons, and same-origin static assets.
- Public published weeks/topics/material metadata is stored in IndexedDB for up
  to seven days. Private progress, bookmarks, activity, auth tokens, and API
  responses are not included in this content snapshot.
- A student may explicitly save an already-authorized published PDF from the
  private materials bucket. The signed URL is used for the fetch but is not
  stored; only the PDF Blob and public material metadata are kept locally for up
  to seven days. The local offline copy is removed after expiry or user action.
- The worker never caches private admin routes, Supabase API responses, or
  unpublished materials. Cache expiration is a safety bound, not a substitute
  for online publication checks; offline content may be up to seven days old.
  When the app reconnects and refreshes the published material catalog, saved PDFs
  that are no longer published or whose material `updated_at` has changed are
  deleted. Offline viewers label retained copies as potentially outdated until an
  online check succeeds.

## Supported offline actions

Topic completion/undo changes are queued in IndexedDB with the current user ID
and topic/week IDs, without credentials or quiz data. Repeated changes to one
user/topic replace the pending value. On reconnect, the authenticated client
replays only that user's queue through the normal RLS-protected upsert. If a
server record has a newer `updated_at` than the queued change, the server value
wins; otherwise the local latest change is applied. Resolved items are removed
from the queue. Failed writes remain queued and are surfaced in the
connection/sync banner.

Timed quizzes, quiz answers, assessment submissions, bookmarks, profile changes,
and notification actions are not queued. They require a network connection.
Public visitors can browse cached course metadata without creating student
records. The app clearly indicates offline status and does not claim that
online-only features work offline.
