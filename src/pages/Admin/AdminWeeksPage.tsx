import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, LoaderCircle, Plus, Save, Trash2 } from 'lucide-react';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { supabase } from '../../lib/supabase';

interface WeekRow {
  id: string;
  week_number: number;
  title: string;
  description: string;
  display_order: number;
  is_published: boolean;
}

interface TopicRow {
  id: string;
  week_id: string;
  title: string;
  description: string;
  display_order: number;
}

export const AdminWeeksPage: React.FC = () => {
  const [weeks, setWeeks] = useState<WeekRow[]>([]);
  const [topics, setTopics] = useState<TopicRow[]>([]);
  const [contentCounts, setContentCounts] = useState<Record<string, { materials: number; mcqs: number }>>({});
  const [expandedWeek, setExpandedWeek] = useState<string | null>(null);
  const [newTopic, setNewTopic] = useState({ title: '', description: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!supabase) {
      setError('Supabase is not configured.');
      setLoading(false);
      return;
    }
    const [weekResult, topicResult, materialResult, questionResult] = await Promise.all([
      supabase.from('weeks').select('id, week_number, title, description, display_order, is_published').order('display_order').order('week_number'),
      supabase.from('topics').select('id, week_id, title, description, display_order').order('display_order'),
      supabase.from('materials').select('week_id'),
      supabase.from('questions').select('week_id'),
    ]);
    const failed = [weekResult.error, topicResult.error, materialResult.error, questionResult.error].find(Boolean);
    if (failed) {
      setError(`Unable to load course structure: ${failed.message}`);
    } else {
      setWeeks((weekResult.data ?? []) as WeekRow[]);
      setTopics((topicResult.data ?? []) as TopicRow[]);
      const counts: Record<string, { materials: number; mcqs: number }> = {};
      (materialResult.data ?? []).forEach(({ week_id }) => {
        counts[week_id] ??= { materials: 0, mcqs: 0 };
        counts[week_id].materials += 1;
      });
      (questionResult.data ?? []).forEach(({ week_id }) => {
        counts[week_id] ??= { materials: 0, mcqs: 0 };
        counts[week_id].mcqs += 1;
      });
      setContentCounts(counts);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function saveWeek(week: WeekRow) {
    if (!supabase) return;
    setSaving(true);
    setError('');
    const { error: saveError } = await supabase.from('weeks').update({
      title: week.title.trim(),
      description: week.description.trim(),
      display_order: week.display_order,
      is_published: week.is_published,
    }).eq('id', week.id);
    if (saveError) setError(`Unable to save week: ${saveError.message}`);
    else setNotice(`Week ${week.week_number} saved.`);
    setSaving(false);
  }

  async function moveWeek(index: number, direction: -1 | 1) {
    const other = index + direction;
    if (!supabase || other < 0 || other >= weeks.length) return;
    setSaving(true);
    const current = weeks[index];
    const next = weeks[other];
    const [first, second] = await Promise.all([
      supabase.from('weeks').update({ display_order: next.display_order }).eq('id', current.id),
      supabase.from('weeks').update({ display_order: current.display_order }).eq('id', next.id),
    ]);
    if (first.error || second.error) setError(`Unable to reorder weeks: ${(first.error ?? second.error)?.message}`);
    else await load();
    setSaving(false);
  }

  async function addTopic(weekId: string) {
    if (!supabase || !newTopic.title.trim()) return;
    setSaving(true);
    setError('');
    const order = Math.max(0, ...topics.filter((topic) => topic.week_id === weekId).map((topic) => topic.display_order)) + 1;
    const { error: insertError } = await supabase.from('topics').insert({
      week_id: weekId,
      title: newTopic.title.trim(),
      description: newTopic.description.trim(),
      display_order: order,
    });
    if (insertError) setError(`Unable to add topic: ${insertError.message}`);
    else {
      setNewTopic({ title: '', description: '' });
      setNotice('Topic added.');
      await load();
    }
    setSaving(false);
  }

  async function saveTopic(topic: TopicRow) {
    if (!supabase) return;
    setSaving(true);
    const { error: updateError } = await supabase.from('topics')
      .update({ title: topic.title.trim(), description: topic.description.trim(), display_order: topic.display_order })
      .eq('id', topic.id);
    if (updateError) setError(`Unable to save topic: ${updateError.message}`);
    else setNotice('Topic saved.');
    setSaving(false);
  }

  async function deleteTopic(topic: TopicRow) {
    if (!supabase || !window.confirm(`Delete "${topic.title}"? Topics referenced by student quiz history cannot be deleted.`)) return;
    setSaving(true);
    const { error: deleteError } = await supabase.from('topics').delete().eq('id', topic.id);
    if (deleteError) setError(`Unable to delete topic: ${deleteError.message}`);
    else {
      setTopics((existing) => existing.filter((item) => item.id !== topic.id));
      setNotice('Topic deleted.');
    }
    setSaving(false);
  }

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Weeks and Topics</h1>
        <p className="mt-1 text-sm text-slate-500">Edit the existing 12-week course and its topic structure.</p>
      </header>
      {error && <div className="mb-4"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {notice && <div className="mb-4"><AuthMessage kind="success">{notice}</AuthMessage></div>}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500" role="status"><LoaderCircle className="h-5 w-5 animate-spin" /> Loading course structure…</div>
      ) : (
        <div className="space-y-4">
          {weeks.map((week, index) => {
            const weekTopics = topics.filter((topic) => topic.week_id === week.id);
            return (
              <Card key={week.id} padding="sm">
                <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_130px_auto]">
                  <label className="text-xs font-medium text-slate-500">
                    Week {week.week_number} title
                    <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" value={week.title} onChange={(event) => setWeeks((all) => all.map((item) => item.id === week.id ? { ...item, title: event.target.value } : item))} />
                  </label>
                  <label className="text-xs font-medium text-slate-500">
                    Display order
                    <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" type="number" min="1" value={week.display_order} onChange={(event) => setWeeks((all) => all.map((item) => item.id === week.id ? { ...item, display_order: Number(event.target.value) } : item))} />
                  </label>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="flex h-10 items-center gap-2 px-2 text-sm text-slate-700">
                      <input type="checkbox" checked={week.is_published} onChange={(event) => setWeeks((all) => all.map((item) => item.id === week.id ? { ...item, is_published: event.target.checked } : item))} />
                      Published
                    </label>
                    <Button size="sm" disabled={saving} onClick={() => void saveWeek(week)}><Save className="h-4 w-4" /> Save</Button>
                    <Button size="sm" variant="secondary" disabled={saving || index === 0} aria-label={`Move week ${week.week_number} up`} onClick={() => void moveWeek(index, -1)}><ChevronUp className="h-4 w-4" /></Button>
                    <Button size="sm" variant="secondary" disabled={saving || index === weeks.length - 1} aria-label={`Move week ${week.week_number} down`} onClick={() => void moveWeek(index, 1)}><ChevronDown className="h-4 w-4" /></Button>
                    <Button size="sm" variant="secondary" onClick={() => setExpandedWeek(expandedWeek === week.id ? null : week.id)}>{weekTopics.length} topics · {contentCounts[week.id]?.materials ?? 0} materials · {contentCounts[week.id]?.mcqs ?? 0} MCQs</Button>
                  </div>
                </div>
                <label className="mt-3 block text-xs font-medium text-slate-500">
                  Description
                  <textarea rows={2} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" value={week.description} onChange={(event) => setWeeks((all) => all.map((item) => item.id === week.id ? { ...item, description: event.target.value } : item))} />
                </label>
                {expandedWeek === week.id && (
                  <div className="mt-4 border-t border-slate-100 pt-4">
                    <h2 className="mb-3 text-sm font-semibold text-slate-800">Topics in {week.title}</h2>
                    <div className="space-y-2">
                      {weekTopics.map((topic) => (
                        <div key={topic.id} className="grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-[1fr_100px_auto]">
                          <input aria-label="Topic title" className="rounded border border-slate-300 px-2 py-1 text-sm" value={topic.title} onChange={(event) => setTopics((all) => all.map((item) => item.id === topic.id ? { ...item, title: event.target.value } : item))} />
                          <input aria-label="Topic order" className="rounded border border-slate-300 px-2 py-1 text-sm" type="number" min="0" value={topic.display_order} onChange={(event) => setTopics((all) => all.map((item) => item.id === topic.id ? { ...item, display_order: Number(event.target.value) } : item))} />
                          <div className="flex gap-2">
                            <Button size="sm" variant="secondary" disabled={saving} onClick={() => void saveTopic(topic)}>Save</Button>
                            <Button size="sm" variant="danger" disabled={saving} aria-label={`Delete ${topic.title}`} onClick={() => void deleteTopic(topic)}><Trash2 className="h-4 w-4" /></Button>
                          </div>
                          <input aria-label="Topic description" className="rounded border border-slate-300 px-2 py-1 text-sm sm:col-span-3" value={topic.description} onChange={(event) => setTopics((all) => all.map((item) => item.id === topic.id ? { ...item, description: event.target.value } : item))} placeholder="Description" />
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                      <input aria-label="New topic title" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={newTopic.title} onChange={(event) => setNewTopic((value) => ({ ...value, title: event.target.value }))} placeholder="New topic title" />
                      <input aria-label="New topic description" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" value={newTopic.description} onChange={(event) => setNewTopic((value) => ({ ...value, description: event.target.value }))} placeholder="Description (optional)" />
                      <Button size="sm" disabled={saving || !newTopic.title.trim()} onClick={() => void addTopic(week.id)}><Plus className="h-4 w-4" /> Add topic</Button>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
