import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, CheckCircle2, Info, Megaphone, AlertTriangle } from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { EmptyState, PageLoader } from '../../components/common/PageLoader';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { useAuth } from '../../auth/useAuth';
import {
  fetchStudentNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type CourseNotification,
  type NotificationCategory,
} from '../../features/notifications/notificationsApi';
import { clsx } from 'clsx';

const categoryStyles: Record<NotificationCategory, { icon: React.ReactNode; color: string; label: string }> = {
  material: { icon: <Info className="h-4 w-4" />, color: 'bg-blue-50 text-blue-600', label: 'Study material' },
  week: { icon: <CheckCircle2 className="h-4 w-4" />, color: 'bg-emerald-50 text-emerald-600', label: 'Course week' },
  topic: { icon: <Info className="h-4 w-4" />, color: 'bg-cyan-50 text-cyan-600', label: 'Topic' },
  mcq: { icon: <CheckCircle2 className="h-4 w-4" />, color: 'bg-violet-50 text-violet-600', label: 'Practice' },
  assessment: { icon: <AlertTriangle className="h-4 w-4" />, color: 'bg-amber-50 text-amber-600', label: 'Assessment' },
  announcement: { icon: <Megaphone className="h-4 w-4" />, color: 'bg-indigo-50 text-indigo-600', label: 'Announcement' },
  info: { icon: <Info className="h-4 w-4" />, color: 'bg-blue-50 text-blue-600', label: 'Info' },
  success: { icon: <CheckCircle2 className="h-4 w-4" />, color: 'bg-emerald-50 text-emerald-600', label: 'Update' },
  warning: { icon: <AlertTriangle className="h-4 w-4" />, color: 'bg-amber-50 text-amber-600', label: 'Notice' },
};

export const NotificationsPage: React.FC = () => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<CourseNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const result = await fetchStudentNotifications(user.id);
      setNotifications(result.notifications);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void Promise.resolve().then(loadNotifications);
  }, [loadNotifications]);

  const unreadCount = notifications.filter((notification) => !notification.read_at).length;

  async function markRead(notification: CourseNotification) {
    if (!user || notification.read_at) return;
    setSaving(true);
    setError('');
    try {
      await markNotificationRead(user.id, notification.id);
      setNotifications((current) => current.map((item) => item.id === notification.id
        ? { ...item, read_at: new Date().toISOString() }
        : item));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update notification status.');
    } finally {
      setSaving(false);
    }
  }

  async function markAllRead() {
    if (!user || unreadCount === 0) return;
    setSaving(true);
    setError('');
    try {
      await markAllNotificationsRead(user.id, notifications);
      const readAt = new Date().toISOString();
      setNotifications((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? readAt })));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to mark notifications as read.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <PageLoader />;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="mb-1 text-2xl font-bold text-slate-900">Notifications</h1>
          <p className="text-sm text-slate-500">
            {unreadCount ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}` : 'You are all caught up.'}
          </p>
        </div>
        {unreadCount > 0 && (
          <Button variant="secondary" size="sm" onClick={() => void markAllRead()} disabled={saving}>
            <CheckCheck className="h-4 w-4" /> Mark all as read
          </Button>
        )}
      </div>

      {error && <div className="mb-5"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {notifications.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-7 w-7" />}
          title="No notifications"
          description="Published course updates and announcements will appear here."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {notifications.map((notification) => {
            const style = categoryStyles[notification.notification_category];
            const content = (
              <>
                <div className={clsx('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', style.color)}>{style.icon}</div>
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900">
                      {notification.target_url ? (
                        <Link to={notification.target_url} onClick={() => void markRead(notification)} className="hover:text-indigo-700">
                          {notification.title}
                        </Link>
                      ) : notification.title}
                    </h2>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">{style.label}</span>
                  </div>
                  <p className="mb-2 text-sm leading-relaxed text-slate-600">{notification.message}</p>
                  {notification.notification_category === 'assessment'
                    && typeof notification.assessment_data.title === 'string'
                    && <p className="mb-2 text-sm font-medium text-slate-700">{notification.assessment_data.title}</p>}
                  {notification.notification_category === 'assessment'
                    && typeof notification.assessment_data.description === 'string'
                    && notification.assessment_data.description
                    && <p className="mb-2 text-sm text-slate-500">{notification.assessment_data.description}</p>}
                  <div className="flex items-center justify-between gap-3">
                    <time className="text-xs text-slate-400" dateTime={notification.published_at ?? notification.created_at}>
                      {new Date(notification.published_at ?? notification.created_at).toLocaleString()}
                    </time>
                    {!notification.read_at && (
                      <button
                        type="button"
                        disabled={saving}
                        className="text-xs font-medium text-indigo-600 hover:text-indigo-800 disabled:opacity-50"
                        onClick={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          void markRead(notification);
                        }}
                      >
                        Mark as read
                      </button>
                    )}
                  </div>
                </div>
                {!notification.read_at && <span aria-label="Unread" className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-indigo-600" />}
                {notification.target_url && (
                  <Link to={notification.target_url} onClick={() => void markRead(notification)} className="text-xs font-medium text-indigo-600 hover:text-indigo-800">
                    Open update
                  </Link>
                )}
              </>
            );
            return (
              <Card key={notification.id} className={clsx('flex items-start gap-3', !notification.read_at && 'border-indigo-200 bg-indigo-50/30')}>
                {content}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
