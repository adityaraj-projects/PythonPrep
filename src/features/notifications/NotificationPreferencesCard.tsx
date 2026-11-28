import { useEffect, useState } from 'react';
import { BellRing, BellOff } from 'lucide-react';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { useAuth } from '../../auth/useAuth';
import {
  defaultNotificationPreferences,
  fetchNotificationPreferences,
  removePushSubscription,
  saveNotificationPreferences,
  savePushSubscription,
  type NotificationPreferences,
} from './notificationsApi';
import { requestPushPermission, unsubscribePushSubscription } from './pushUtils';

function decodeApplicationServerKey(encoded: string): ArrayBuffer {
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) {
    bytes[index] = raw.charCodeAt(index);
  }
  return bytes.buffer;
}

export function NotificationPreferencesCard() {
  const { user } = useAuth();
  const [preferences, setPreferences] = useState<NotificationPreferences>(defaultNotificationPreferences);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    if (!user) return () => { active = false; };
    void fetchNotificationPreferences(user.id).then((value) => {
      if (active) setPreferences(value);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Unable to load notification preferences.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [user]);

  async function updatePreferences(next: NotificationPreferences) {
    if (!user) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await saveNotificationPreferences(user.id, next);
      setPreferences(next);
      setNotice('Notification preferences saved.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save notification preferences.');
    } finally {
      setBusy(false);
    }
  }

  async function togglePush() {
    if (!user) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        throw new Error('This browser does not support web push notifications.');
      }
      if (preferences.push_enabled) {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        await unsubscribePushSubscription(user.id, subscription, removePushSubscription);
        await saveNotificationPreferences(user.id, { ...preferences, push_enabled: false });
        setPreferences((current) => ({ ...current, push_enabled: false }));
        setNotice('Browser push notifications are disabled.');
        return;
      }

      const applicationServerKey = import.meta.env.VITE_VAPID_PUBLIC_KEY?.trim();
      if (!applicationServerKey) throw new Error('Browser push is not configured. Add VITE_VAPID_PUBLIC_KEY and the matching server-side VAPID secrets.');
      const permission = await requestPushPermission(Notification.permission, () => Notification.requestPermission());
      if (permission !== 'granted') throw new Error('Notification permission was not granted.');

      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription()
        ?? await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeApplicationServerKey(applicationServerKey),
        });
      await savePushSubscription(subscription);
      const next = { ...preferences, push_enabled: true };
      await saveNotificationPreferences(user.id, next);
      setPreferences(next);
      setNotice('Browser subscription saved. Delivery requires the VAPID Edge Function and database webhook setup.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update browser push settings.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Card><p className="text-sm text-slate-500">Loading notification preferences…</p></Card>;

  const settings: Array<[keyof NotificationPreferences, string]> = [
    ['in_app_enabled', 'In-app notifications'],
    ['material_updates', 'Study material and course updates'],
    ['assessment_updates', 'Practice and assessment updates'],
    ['announcements', 'Important announcements'],
  ];

  return (
    <Card>
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-slate-900">Notification preferences</h3>
        <p className="mt-1 text-xs text-slate-500">Choose which course updates appear in your notification center.</p>
      </div>
      {error && <div className="mb-3"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {notice && <div className="mb-3"><AuthMessage kind="success">{notice}</AuthMessage></div>}
      <div className="space-y-3">
        {settings.map(([key, label]) => (
          <label key={key} className="flex items-center justify-between gap-4 text-sm text-slate-700">
            <span>{label}</span>
            <input
              type="checkbox"
              checked={preferences[key]}
              disabled={busy}
              onChange={(event) => void updatePreferences({ ...preferences, [key]: event.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
          </label>
        ))}
      </div>
      <div className="mt-5 border-t border-slate-100 pt-4">
        <p className="mb-3 text-xs text-slate-500">Permission is requested only when you choose to enable browser notifications.</p>
        <Button variant={preferences.push_enabled ? 'secondary' : 'primary'} size="sm" disabled={busy} onClick={() => void togglePush()}>
          {preferences.push_enabled ? <BellOff className="h-4 w-4" /> : <BellRing className="h-4 w-4" />}
          {preferences.push_enabled ? 'Disable browser push' : 'Enable browser push'}
        </Button>
      </div>
    </Card>
  );
}
