import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Edit3, Plus, Send, Trash2 } from 'lucide-react';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { EmptyState, PageLoader } from '../../components/common/PageLoader';
import {
  deleteAdminNotification,
  fetchAdminNotifications,
  fetchPublishedNotificationTargets,
  saveAdminNotification,
  type CourseNotification,
  type NotificationCategory,
  type NotificationTarget,
} from '../../features/notifications/notificationsApi';

interface EditorState {
  id?: string;
  title: string;
  message: string;
  category: NotificationCategory;
  targetUrl: string;
  relatedWeekId: string;
  relatedMaterialId: string;
  assessmentTitle: string;
  assessmentDescription: string;
}

const blankEditor: EditorState = {
  title: '',
  message: '',
  category: 'announcement',
  targetUrl: '',
  relatedWeekId: '',
  relatedMaterialId: '',
  assessmentTitle: '',
  assessmentDescription: '',
};

const categories: Array<[NotificationCategory, string]> = [
  ['announcement', 'Important announcement'],
  ['material', 'Study material'],
  ['week', 'Course week'],
  ['topic', 'Course topic'],
  ['mcq', 'New MCQs'],
  ['assessment', 'Assessment'],
  ['info', 'Information'],
  ['warning', 'Important notice'],
];

export const AdminNotificationsPage: React.FC = () => {
  const [notifications, setNotifications] = useState<CourseNotification[]>([]);
  const [weeks, setWeeks] = useState<NotificationTarget[]>([]);
  const [materials, setMaterials] = useState<NotificationTarget[]>([]);
  const [editor, setEditor] = useState<EditorState>(blankEditor);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      const [notificationRows, targets] = await Promise.all([
        fetchAdminNotifications(),
        fetchPublishedNotificationTargets(),
      ]);
      setNotifications(notificationRows);
      setWeeks(targets.weeks);
      setMaterials(targets.materials);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load notification management.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  function editNotification(notification: CourseNotification) {
    setEditor({
      id: notification.id,
      title: notification.title,
      message: notification.message,
      category: notification.notification_category,
      targetUrl: notification.target_url ?? '',
      relatedWeekId: notification.related_week_id ?? '',
      relatedMaterialId: notification.related_material_id ?? '',
      assessmentTitle: typeof notification.assessment_data.title === 'string' ? notification.assessment_data.title : '',
      assessmentDescription: typeof notification.assessment_data.description === 'string' ? notification.assessment_data.description : '',
    });
    setEditing(true);
    setMessage('');
  }

  function chooseWeek(id: string) {
    const week = weeks.find((item) => item.id === id);
    setEditor((current) => ({
      ...current,
      relatedWeekId: id,
      relatedMaterialId: '',
      targetUrl: week?.week_number ? `/learning/${week.week_number}` : current.targetUrl,
    }));
  }

  function chooseMaterial(id: string) {
    setEditor((current) => ({
      ...current,
      relatedMaterialId: id,
      relatedWeekId: '',
      targetUrl: id ? `/materials/${id}` : current.targetUrl,
    }));
  }

  async function save(publicationStatus: 'draft' | 'published') {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await saveAdminNotification({
        ...editor,
        targetUrl: editor.targetUrl,
        relatedWeekId: editor.relatedWeekId,
        relatedMaterialId: editor.relatedMaterialId,
        assessmentData: editor.category === 'assessment' ? {
          title: editor.assessmentTitle.trim(),
          description: editor.assessmentDescription.trim(),
        } : {},
        publicationStatus,
      });
      await load();
      setEditing(false);
      setEditor(blankEditor);
      setMessage(publicationStatus === 'published'
        ? 'Notification published. In-app delivery is active; browser push requires the documented server webhook configuration.'
        : 'Draft saved. Students cannot see unpublished notifications.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save notification.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(notification: CourseNotification) {
    if (!window.confirm(`Delete "${notification.title}"? This cannot be undone.`)) return;
    setSaving(true);
    setError('');
    try {
      await deleteAdminNotification(notification.id);
      setNotifications((current) => current.filter((item) => item.id !== notification.id));
      setMessage('Notification deleted.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to delete notification.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <PageLoader />;

  return (
    <div>
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="mb-1 text-2xl font-bold text-slate-900">Notification Management</h1>
          <p className="text-sm text-slate-500">{notifications.length} notifications and drafts.</p>
        </div>
        <Button onClick={() => {
          setEditor(blankEditor);
          setEditing((current) => !current);
          setMessage('');
        }}>
          <Plus className="h-4 w-4" /> New notification
        </Button>
      </div>
      {error && <div className="mb-4"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {message && <div className="mb-4"><AuthMessage kind="success">{message}</AuthMessage></div>}

      {editing && (
        <Card className="mb-6 border-indigo-200">
          <h2 className="mb-4 text-base font-semibold text-slate-900">{editor.id ? 'Edit notification' : 'Compose notification'}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">
              Category
              <select
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2"
                value={editor.category}
                onChange={(event) => setEditor((current) => ({ ...current, category: event.target.value as NotificationCategory }))}
              >
                {categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">
              Link to a published week
              <select className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2" value={editor.relatedWeekId} onChange={(event) => chooseWeek(event.target.value)}>
                <option value="">No week selected</option>
                {weeks.map((week) => <option key={week.id} value={week.id}>Week {week.week_number}: {week.title}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">
              Link to published material
              <select className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2" value={editor.relatedMaterialId} onChange={(event) => chooseMaterial(event.target.value)}>
                <option value="">No material selected</option>
                {materials.map((material) => <option key={material.id} value={material.id}>{material.title}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">
              Target URL
              <input
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                value={editor.targetUrl}
                placeholder="/practice"
                onChange={(event) => setEditor((current) => ({ ...current, targetUrl: event.target.value }))}
              />
            </label>
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              Title
              <input
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                maxLength={200}
                value={editor.title}
                onChange={(event) => setEditor((current) => ({ ...current, title: event.target.value }))}
              />
            </label>
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              Message
              <textarea
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                rows={4}
                value={editor.message}
                onChange={(event) => setEditor((current) => ({ ...current, message: event.target.value }))}
              />
            </label>
            {editor.category === 'assessment' && (
              <>
                <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                  Assessment title
                  <input
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                    value={editor.assessmentTitle}
                    onChange={(event) => setEditor((current) => ({ ...current, assessmentTitle: event.target.value }))}
                  />
                </label>
                <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                  Assessment details
                  <textarea
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                    rows={2}
                    value={editor.assessmentDescription}
                    onChange={(event) => setEditor((current) => ({ ...current, assessmentDescription: event.target.value }))}
                  />
                </label>
              </>
            )}
          </div>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
            <Button variant="secondary" disabled={saving} onClick={() => void save('draft')}>Save draft</Button>
            <Button disabled={saving} onClick={() => void save('published')}>
              <Send className="h-4 w-4" /> Publish
            </Button>
          </div>
        </Card>
      )}

      {notifications.length === 0 ? (
        <EmptyState icon={<Bell className="h-7 w-7" />} title="No notifications yet" description="Create an announcement or publish course content to notify students." />
      ) : (
        <div className="flex flex-col gap-3">
          {notifications.map((notification) => (
            <Card key={notification.id}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-slate-900">{notification.title}</h2>
                    <Badge variant={notification.publication_status === 'published' ? 'success' : 'warning'}>
                      {notification.publication_status}
                    </Badge>
                    <Badge variant="info">{notification.notification_category}</Badge>
                  </div>
                  <p className="text-sm text-slate-600">{notification.message}</p>
                  <time className="mt-2 block text-xs text-slate-400" dateTime={notification.created_at}>
                    Created {new Date(notification.created_at).toLocaleString()}
                  </time>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button variant="secondary" size="sm" onClick={() => editNotification(notification)} aria-label={`Edit ${notification.title}`}>
                    <Edit3 className="h-4 w-4" /> Edit
                  </Button>
                  <Button variant="danger" size="sm" disabled={saving} onClick={() => void remove(notification)} aria-label={`Delete ${notification.title}`}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
