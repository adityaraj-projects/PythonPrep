# Phase 6: Notifications

## In-app notification flow

`notifications` contains global or individually targeted records. Students can
read published rows intended for them; admins can read drafts and manage
notifications. `notification_reads` stores per-user read state, while
`user_notification_preferences` controls in-app visibility and categories. Both
tables are protected by RLS.

Administrators can create drafts, edit and publish announcements, select a
category, and link to a published week or material. Student notification history
is ordered by publication time and includes unread state, category, and direct
navigation. Visitors are not granted access to private notification data.

## Automatic course updates

Migration `20261111260000_notifications_pwa.sql` creates deduplicated in-app
notifications when a week, topic, material, or MCQ becomes available in a
published week. The dedupe key is stable per content row, so editing or
unpublishing/republishing weeks, topics, and materials does not produce duplicate
notices. Assessments and important announcements can be created through the admin
notification page.
MCQ publish statements are aggregated per published week using PostgreSQL
transition tables, so bulk publishing a group of questions does not create one
identical notification for every question.
The existing application has no separately published assessment-catalog table;
admins create assessment announcements with structured assessment title/details
and a practice/assessment link. Automatic assessment-published notifications
require an assessment catalog entity in a future schema change.

## Setup

1. Apply all migrations through `20261111260000_notifications_pwa.sql`.
2. Deploy the site and Edge Function as documented in
   [PHASE_6_WEB_PUSH.md](./PHASE_6_WEB_PUSH.md) if browser push is desired.
3. Configure the Supabase Database Webhook for `public.notifications` `INSERT`
   and `UPDATE` events to POST to
   `https://<project-ref>.supabase.co/functions/v1/send-web-push`.
4. Add a request header named `x-notification-webhook-secret` with the same
   high-entropy value as the Edge Function `NOTIFICATION_WEBHOOK_SECRET`.
   Configure the webhook only for published records where the dashboard supports
   filters; the function independently re-reads and verifies publication state.

In-app notifications work without push credentials or a webhook. Delivery is not
simulated when push is unconfigured.
