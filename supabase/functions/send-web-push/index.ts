import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

interface DatabaseWebhookPayload {
  type?: string;
  table?: string;
  record?: {
    id?: string;
    publication_status?: string;
  };
}

interface PushPreference {
  user_id: string;
  push_enabled: boolean;
  material_updates: boolean;
  assessment_updates: boolean;
  announcements: boolean;
}

const jsonHeaders = { 'content-type': 'application/json' };

Deno.serve(async (request) => {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: jsonHeaders });
  }

  const webhookSecret = Deno.env.get('NOTIFICATION_WEBHOOK_SECRET');
  if (!webhookSecret || request.headers.get('x-notification-webhook-secret') !== webhookSecret) {
    return new Response(JSON.stringify({ error: 'Unauthorized webhook' }), { status: 401, headers: jsonHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY');
  const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY');
  const vapidSubject = Deno.env.get('VAPID_SUBJECT');
  if (!supabaseUrl || !serviceRoleKey || !vapidPublicKey || !vapidPrivateKey || !vapidSubject) {
    return new Response(JSON.stringify({ error: 'Push delivery is not configured on the server.' }), { status: 503, headers: jsonHeaders });
  }

  let payload: DatabaseWebhookPayload;
  try {
    payload = await request.json() as DatabaseWebhookPayload;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid webhook payload.' }), { status: 400, headers: jsonHeaders });
  }

  const notificationId = payload.record?.id;
  if (payload.table !== 'notifications' || !['INSERT', 'UPDATE'].includes(payload.type ?? '') || !notificationId) {
    return new Response(JSON.stringify({ error: 'Unsupported database event.' }), { status: 400, headers: jsonHeaders });
  }

  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: notification, error: notificationError } = await serviceClient
    .from('notifications')
    .select('id,title,message,notification_category,target_url,target_user_id,publication_status')
    .eq('id', notificationId)
    .maybeSingle();
  if (notificationError) {
    console.error('Unable to load notification for push delivery:', notificationError.message);
    return new Response(JSON.stringify({ error: 'Unable to load notification.' }), { status: 500, headers: jsonHeaders });
  }
  if (!notification || notification.publication_status !== 'published') {
    return new Response(JSON.stringify({ delivered: 0, skipped: 'Notification is not published.' }), { status: 200, headers: jsonHeaders });
  }

  const { data: preferences, error: preferencesError } = await serviceClient
    .from('user_notification_preferences')
    .select('user_id,push_enabled,material_updates,assessment_updates,announcements')
    .eq('push_enabled', true);
  if (preferencesError) {
    console.error('Unable to load push preferences:', preferencesError.message);
    return new Response(JSON.stringify({ error: 'Unable to load push preferences.' }), { status: 500, headers: jsonHeaders });
  }

  const eligiblePreferences = ((preferences ?? []) as PushPreference[]).filter((preference) => {
    if (notification.target_user_id && preference.user_id !== notification.target_user_id) return false;
    switch (notification.notification_category) {
      case 'material':
      case 'week':
      case 'topic':
        return preference.material_updates;
      case 'mcq':
      case 'assessment':
        return preference.assessment_updates;
      default:
        return preference.announcements;
    }
  });
  const userIds = eligiblePreferences.map((preference) => preference.user_id);
  if (userIds.length === 0) {
    return new Response(JSON.stringify({ delivered: 0 }), { status: 200, headers: jsonHeaders });
  }

  const { data: subscriptions, error: subscriptionsError } = await serviceClient
    .from('push_subscriptions')
    .select('id,endpoint,subscription_data')
    .in('user_id', userIds);
  if (subscriptionsError) {
    console.error('Unable to load push subscriptions:', subscriptionsError.message);
    return new Response(JSON.stringify({ error: 'Unable to load push subscriptions.' }), { status: 500, headers: jsonHeaders });
  }

  const { data: claimed, error: claimError } = await serviceClient.rpc(
    'claim_notification_push_delivery',
    { p_notification_id: notificationId },
  );
  if (claimError) {
    console.error('Unable to claim notification push delivery:', claimError.message);
    return new Response(JSON.stringify({ error: 'Unable to claim push delivery.' }), { status: 500, headers: jsonHeaders });
  }
  if (!claimed) {
    return new Response(JSON.stringify({ delivered: 0, skipped: 'Delivery was already claimed or notification is unpublished.' }), { status: 200, headers: jsonHeaders });
  }

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
  const notificationBody = JSON.stringify({
    title: notification.title,
    body: notification.message,
    data: { url: notification.target_url ?? '/notifications' },
  });
  let delivered = 0;
  let expired = 0;
  for (const subscription of subscriptions ?? []) {
    try {
      await webpush.sendNotification(subscription.subscription_data, notificationBody);
      delivered += 1;
    } catch (reason) {
      const statusCode = typeof reason === 'object' && reason !== null && 'statusCode' in reason
        ? Number(reason.statusCode)
        : 0;
      if (statusCode === 404 || statusCode === 410) {
        const { error } = await serviceClient.from('push_subscriptions').delete().eq('id', subscription.id);
        if (error) console.error('Unable to remove expired push subscription:', error.message);
        else expired += 1;
      } else {
        console.error('Push delivery failed:', statusCode || reason);
      }
    }
  }

  return new Response(JSON.stringify({ delivered, expired }), { status: 200, headers: jsonHeaders });
});
