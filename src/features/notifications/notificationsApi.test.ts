import { beforeEach, describe, expect, it, vi } from 'vitest';

const { from, rpc } = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock('../../lib/supabase', () => ({
  requireSupabase: () => ({ from, rpc }),
}));

import {
  fetchStudentNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  removePushSubscription,
  saveAdminNotification,
  savePushSubscription,
  saveNotificationPreferences,
  type CourseNotification,
} from './notificationsApi';

function makeQuery(
  table: string,
  result: { data?: unknown; error: { message: string } | null },
  calls: Array<{ table: string; method: string; args: unknown[] }>,
) {
  const query: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'or', 'order', 'maybeSingle', 'upsert', 'insert', 'update', 'delete', 'single']) {
    query[method] = (...args: unknown[]) => {
      calls.push({ table, method, args });
      return query;
    };
  }
  query.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return query;
}

beforeEach(() => {
  from.mockReset();
  rpc.mockReset();
});

describe('notification persistence', () => {
  it('fetches published global and user-targeted notifications with read status and preferences', async () => {
    const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
    from.mockImplementation((table: string) => {
      const rows = table === 'notifications'
        ? [{
          id: 'notice-1',
          title: 'New material',
          message: 'A new PDF is available.',
          notification_type: 'announcement',
          notification_category: 'material',
          target_url: '/materials/material-1',
          target_user_id: null,
          related_week_id: 'week-1',
          related_material_id: 'material-1',
          assessment_data: {},
          publication_status: 'published',
          published_at: '2026-11-11T00:00:00Z',
          created_at: '2026-11-11T00:00:00Z',
        }]
        : table === 'notification_reads'
          ? [{ notification_id: 'notice-1', read_at: '2026-11-11T01:00:00Z' }]
          : { in_app_enabled: true, material_updates: true };
      return makeQuery(table, { data: table === 'user_notification_preferences' ? rows : rows, error: null }, calls);
    });

    const result = await fetchStudentNotifications('student-1');
    expect(result.notifications).toHaveLength(1);
    expect(result.notifications[0].read_at).toBe('2026-11-11T01:00:00Z');
    expect(calls).toContainEqual({ table: 'notifications', method: 'eq', args: ['publication_status', 'published'] });
    expect(calls).toContainEqual({ table: 'notifications', method: 'or', args: ['target_user_id.is.null,target_user_id.eq.student-1'] });
    expect(calls).toContainEqual({ table: 'notification_reads', method: 'eq', args: ['user_id', 'student-1'] });
  });

  it('does not return notifications when the student disables in-app delivery', async () => {
    from.mockImplementation((table: string) => makeQuery(table, {
      data: table === 'user_notification_preferences' ? { in_app_enabled: false } : [],
      error: null,
    }, []));
    const result = await fetchStudentNotifications('student-1');
    expect(result.notifications).toEqual([]);
    expect(result.preferences.in_app_enabled).toBe(false);
  });

  it('marks individual and bulk unread records with only the active user id', async () => {
    const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
    from.mockReturnValue(makeQuery('notification_reads', { data: null, error: null }, calls));
    await markNotificationRead('student-1', 'notice-1');
    expect(calls).toContainEqual({
      table: 'notification_reads',
      method: 'upsert',
      args: [{ user_id: 'student-1', notification_id: 'notice-1' }, { onConflict: 'notification_id,user_id', ignoreDuplicates: true }],
    });

    calls.length = 0;
    const notifications = [
      { id: 'read', read_at: '2026-11-11T00:00:00Z' },
      { id: 'unread', read_at: null },
    ] as CourseNotification[];
    await markAllNotificationsRead('student-1', notifications);
    expect(calls).toContainEqual({
      table: 'notification_reads',
      method: 'upsert',
      args: [[{ user_id: 'student-1', notification_id: 'unread' }], {
        onConflict: 'notification_id,user_id',
        ignoreDuplicates: true,
      }],
    });
  });

  it('saves drafts as unpublished and rejects external redirect links', async () => {
    const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
    from.mockReturnValue(makeQuery('notifications', { data: { id: 'notice-1' }, error: null }, calls));
    await saveAdminNotification({
      title: 'New course update',
      message: 'Read the new material.',
      category: 'announcement',
      targetUrl: '/learning/1',
      relatedWeekId: 'week-1',
      publicationStatus: 'draft',
    });
    expect(calls).toContainEqual(expect.objectContaining({
      table: 'notifications',
      method: 'insert',
      args: [expect.objectContaining({
        publication_status: 'draft',
        published_at: null,
        target_url: '/learning/1',
        related_week_id: 'week-1',
      })],
    }));
    await expect(saveAdminNotification({
      title: 'Unsafe',
      message: 'Outside site',
      category: 'announcement',
      targetUrl: 'https://example.com',
      publicationStatus: 'published',
    })).rejects.toThrow('local application path');
  });

  it('publishes notifications without presenting a failed write as success', async () => {
    const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
    from.mockReturnValue(makeQuery('notifications', { data: { id: 'notice-2' }, error: null }, calls));
    await saveAdminNotification({
      title: 'Assessment is ready',
      message: 'A new assessment is available.',
      category: 'assessment',
      targetUrl: '/practice',
      assessmentData: { title: 'Course mock', description: 'Timed quiz, 30 minutes.' },
      publicationStatus: 'published',
    });
    expect(calls).toContainEqual(expect.objectContaining({
      method: 'insert',
      args: [expect.objectContaining({
        publication_status: 'published',
        target_url: '/practice',
        assessment_data: { title: 'Course mock', description: 'Timed quiz, 30 minutes.' },
      })],
    }));
  });

  it('saves preferences under the provided user id', async () => {
    const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
    from.mockReturnValue(makeQuery('user_notification_preferences', { data: null, error: null }, calls));
    await saveNotificationPreferences('student-9', {
      in_app_enabled: true,
      push_enabled: true,
      material_updates: false,
      assessment_updates: true,
      announcements: false,
    });
    expect(calls).toContainEqual(expect.objectContaining({
      table: 'user_notification_preferences',
      method: 'upsert',
      args: [expect.objectContaining({ user_id: 'student-9', push_enabled: true }), { onConflict: 'user_id' }],
    }));
  });

  it('stores push subscriptions only for the owning user and removes by owner and endpoint', async () => {
    const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
    from.mockReturnValue(makeQuery('push_subscriptions', { data: null, error: null }, calls));
    rpc.mockResolvedValue({ error: null });
    const endpoint = 'https://push.example/subscription-1';
    const subscription = {
      endpoint,
      toJSON: () => ({ endpoint, keys: { p256dh: 'public-key', auth: 'auth-token' } }),
    } as unknown as PushSubscription;

    await savePushSubscription(subscription);
    expect(rpc).toHaveBeenCalledWith('register_push_subscription', {
      p_endpoint: endpoint,
      p_subscription_data: expect.objectContaining({ keys: { p256dh: 'public-key', auth: 'auth-token' } }),
    });

    calls.length = 0;
    await removePushSubscription('student-3', endpoint);
    expect(calls).toContainEqual({ table: 'push_subscriptions', method: 'eq', args: ['user_id', 'student-3'] });
    expect(calls).toContainEqual({ table: 'push_subscriptions', method: 'eq', args: ['endpoint', endpoint] });
  });
});
