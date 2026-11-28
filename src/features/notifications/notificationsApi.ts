import { requireSupabase } from '../../lib/supabase';

export type NotificationCategory =
  | 'material'
  | 'week'
  | 'topic'
  | 'mcq'
  | 'assessment'
  | 'announcement'
  | 'info'
  | 'success'
  | 'warning';

export interface CourseNotification {
  id: string;
  title: string;
  message: string;
  notification_type: 'info' | 'success' | 'warning' | 'announcement';
  notification_category: NotificationCategory;
  target_url: string | null;
  target_user_id: string | null;
  related_week_id: string | null;
  related_material_id: string | null;
  assessment_data: Record<string, unknown>;
  publication_status: 'draft' | 'published';
  published_at: string | null;
  created_at: string;
  read_at: string | null;
}

export interface NotificationPreferences {
  in_app_enabled: boolean;
  push_enabled: boolean;
  material_updates: boolean;
  assessment_updates: boolean;
  announcements: boolean;
}

export interface NotificationTarget {
  id: string;
  title: string;
  week_number?: number;
}

export const defaultNotificationPreferences: NotificationPreferences = {
  in_app_enabled: true,
  push_enabled: false,
  material_updates: true,
  assessment_updates: true,
  announcements: true,
};

function throwOnError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

export async function fetchStudentNotifications(userId: string): Promise<{
  notifications: CourseNotification[];
  preferences: NotificationPreferences;
}> {
  const client = requireSupabase();
  const [notificationResult, readResult, preferenceResult] = await Promise.all([
    client.from('notifications')
      .select('id,title,message,notification_type,notification_category,target_url,target_user_id,related_week_id,related_material_id,assessment_data,publication_status,published_at,created_at')
      .eq('publication_status', 'published')
      .or(`target_user_id.is.null,target_user_id.eq.${userId}`)
      .order('published_at', { ascending: false }),
    client.from('notification_reads').select('notification_id,read_at').eq('user_id', userId),
    client.from('user_notification_preferences')
      .select('in_app_enabled,push_enabled,material_updates,assessment_updates,announcements')
      .eq('user_id', userId)
      .maybeSingle(),
  ]);
  throwOnError(notificationResult.error);
  throwOnError(readResult.error);
  throwOnError(preferenceResult.error);

  const preferences = {
    ...defaultNotificationPreferences,
    ...(preferenceResult.data ?? {}),
  };
  if (!preferences.in_app_enabled) return { notifications: [], preferences };

  const readAt = new Map(
    (readResult.data ?? []).map((row) => [row.notification_id, row.read_at]),
  );
  return {
    preferences,
    notifications: (notificationResult.data ?? [])
      .filter((row) => {
        if (['material', 'week', 'topic'].includes(row.notification_category)) return preferences.material_updates;
        if (['mcq', 'assessment'].includes(row.notification_category)) return preferences.assessment_updates;
        return preferences.announcements;
      })
      .map((row) => ({ ...row, read_at: readAt.get(row.id) ?? null })) as CourseNotification[],
  };
}

export async function fetchAdminNotifications(): Promise<CourseNotification[]> {
  const { data, error } = await requireSupabase()
    .from('notifications')
    .select('id,title,message,notification_type,notification_category,target_url,target_user_id,related_week_id,related_material_id,assessment_data,publication_status,published_at,created_at')
    .order('created_at', { ascending: false });
  throwOnError(error);
  return (data ?? []).map((row) => ({ ...row, read_at: null })) as CourseNotification[];
}

export async function fetchPublishedNotificationTargets(): Promise<{
  weeks: NotificationTarget[];
  materials: NotificationTarget[];
}> {
  const client = requireSupabase();
  const [weeksResult, materialsResult] = await Promise.all([
    client.from('weeks').select('id,title,week_number').eq('is_published', true).order('week_number'),
    client.from('materials').select('id,title').eq('is_published', true).order('title'),
  ]);
  throwOnError(weeksResult.error);
  throwOnError(materialsResult.error);
  return {
    weeks: weeksResult.data ?? [],
    materials: materialsResult.data ?? [],
  };
}

export async function saveAdminNotification(input: {
  id?: string;
  title: string;
  message: string;
  category: NotificationCategory;
  targetUrl: string;
  relatedWeekId?: string;
  relatedMaterialId?: string;
  assessmentData?: Record<string, unknown>;
  publicationStatus: 'draft' | 'published';
}): Promise<CourseNotification> {
  const title = input.title.trim();
  const message = input.message.trim();
  if (!title || !message) throw new Error('A title and message are required.');
  const targetUrl = input.targetUrl.trim();
  if (targetUrl && (!/^\/(?!\/)/.test(targetUrl) || targetUrl.includes('\\'))) {
    throw new Error('Notification links must use a local application path.');
  }

  const values = {
    title,
    message,
    notification_type: input.category === 'announcement' ? 'announcement' : 'info',
    notification_category: input.category,
    target_url: targetUrl || null,
    related_week_id: input.relatedWeekId || null,
    related_material_id: input.relatedMaterialId || null,
    assessment_data: input.assessmentData ?? {},
    publication_status: input.publicationStatus,
    published_at: input.publicationStatus === 'published' ? new Date().toISOString() : null,
  };
  const query = requireSupabase().from('notifications');
  const result = input.id
    ? await query.update(values).eq('id', input.id)
      .select('id,title,message,notification_type,notification_category,target_url,target_user_id,related_week_id,related_material_id,assessment_data,publication_status,published_at,created_at')
      .single()
    : await query.insert(values)
      .select('id,title,message,notification_type,notification_category,target_url,target_user_id,related_week_id,related_material_id,assessment_data,publication_status,published_at,created_at')
      .single();
  throwOnError(result.error);
  return { ...result.data, read_at: null } as CourseNotification;
}

export async function deleteAdminNotification(notificationId: string): Promise<void> {
  const { error } = await requireSupabase().from('notifications').delete().eq('id', notificationId);
  throwOnError(error);
}

export async function markNotificationRead(userId: string, notificationId: string): Promise<void> {
  const { error } = await requireSupabase().from('notification_reads').upsert(
    { user_id: userId, notification_id: notificationId },
    { onConflict: 'notification_id,user_id', ignoreDuplicates: true },
  );
  throwOnError(error);
}

export async function markAllNotificationsRead(
  userId: string,
  notifications: CourseNotification[],
): Promise<void> {
  const unread = notifications
    .filter((notification) => !notification.read_at)
    .map((notification) => ({ user_id: userId, notification_id: notification.id }));
  if (unread.length === 0) return;
  const { error } = await requireSupabase().from('notification_reads').upsert(unread, {
    onConflict: 'notification_id,user_id',
    ignoreDuplicates: true,
  });
  throwOnError(error);
}

export async function saveNotificationPreferences(
  userId: string,
  preferences: NotificationPreferences,
): Promise<void> {
  const { error } = await requireSupabase()
    .from('user_notification_preferences')
    .upsert({ user_id: userId, ...preferences }, { onConflict: 'user_id' });
  throwOnError(error);
}

export async function fetchNotificationPreferences(userId: string): Promise<NotificationPreferences> {
  const { data, error } = await requireSupabase()
    .from('user_notification_preferences')
    .select('in_app_enabled,push_enabled,material_updates,assessment_updates,announcements')
    .eq('user_id', userId)
    .maybeSingle();
  throwOnError(error);
  return { ...defaultNotificationPreferences, ...(data ?? {}) };
}

export async function savePushSubscription(
  subscription: PushSubscription,
): Promise<void> {
  const json = subscription.toJSON();
  if (!subscription.endpoint || !json.keys?.p256dh || !json.keys.auth) {
    throw new Error('The browser returned an incomplete push subscription.');
  }
  const { error } = await requireSupabase().rpc('register_push_subscription', {
    p_endpoint: subscription.endpoint,
    p_subscription_data: json,
  });
  throwOnError(error);
}

export async function removePushSubscription(userId: string, endpoint: string): Promise<void> {
  const { error } = await requireSupabase().from('push_subscriptions')
    .delete().eq('user_id', userId).eq('endpoint', endpoint);
  throwOnError(error);
}
