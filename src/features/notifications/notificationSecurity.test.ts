import { describe, expect, it } from 'vitest';
import migration from '../../../supabase/migrations/20261111260000_notifications_pwa.sql?raw';

describe('notification migration security boundaries', () => {
  it('limits student reads to published, intended notifications and their own read/preferences rows', () => {
    expect(migration).toContain('Students read published notifications intended for them');
    expect(migration).toContain('target_user_id = (select auth.uid())');
    expect(migration).toContain('Students read their own notification read state');
    expect(migration).toContain('user_id = (select auth.uid())');
    expect(migration).toContain('Students manage their own notification preferences');
    expect(migration).toContain('create unique index push_subscriptions_endpoint_unique_idx');
    expect(migration).toContain('delete from public.push_subscriptions where endpoint = p_endpoint');
    expect(migration).toContain('grant execute on function public.register_push_subscription(text, jsonb) to authenticated');
  });

  it('deduplicates publication notifications and restricts push-delivery claims to service role', () => {
    expect(migration).toContain('create unique index notifications_dedupe_key_idx');
    expect(migration).toContain('on conflict (dedupe_key)');
    expect(migration).toContain('select distinct new_question.week_id');
    expect(migration).toContain('referencing old table as old_questions new table as new_questions');
    expect(migration).toContain("coalesce(auth.role(), '') <> 'service_role'");
    expect(migration).toContain('grant execute on function public.claim_notification_push_delivery(uuid) to service_role');
    expect(migration).toContain('revoke all on function public.claim_notification_push_delivery(uuid) from public, anon, authenticated');
  });
});
