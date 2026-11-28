import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bookmark, CheckCircle2, Circle, FileText, LoaderCircle, RotateCcw } from 'lucide-react';
import { useAuth } from '../../auth/useAuth';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { addMaterialBookmark, fetchStudentLearningData, recordLearningActivity, removeMaterialBookmark, setTopicCompleted } from '../../features/learning/learningApi';
import { getAdjacentTopics } from '../../features/learning/learningUtils';
import type { LearningMaterial, StudentLearningData } from '../../features/learning/types';

export const TopicLearningPage: React.FC = () => {
  const { weekNumber, topicId } = useParams<{ weekNumber: string; topicId: string }>();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const navigate = useNavigate();
  const [data, setData] = useState<StudentLearningData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [currentTopic, setCurrentTopic] = useState<StudentLearningData['topics'][number] | null>(null);
  const [weekId, setWeekId] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void fetchStudentLearningData(userId).then((result) => {
      if (!active) return;
      const currentWeek = result.weeks.find((week) => week.week_number === Number(weekNumber));
      const topic = currentWeek && result.topics.find((item) => item.id === topicId && item.week_id === currentWeek.id);
      if (!currentWeek || !topic) {
        setData(result);
        setCurrentTopic(null);
        return;
      }
      setData(result);
      setCurrentTopic(topic);
      setWeekId(currentWeek.id);
      if (userId) {
        void recordLearningActivity(userId, currentWeek.id, topic.id).catch((reason: unknown) => {
          if (active) setError(reason instanceof Error ? reason.message : 'Unable to save learning activity.');
        });
      }
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Unable to load this topic.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [topicId, userId, weekNumber]);

  const orderedTopics = useMemo(() => {
    if (!data) return [];
    return data.weeks.flatMap((week) => data.topics
      .filter((topic) => topic.week_id === week.id)
      .sort((a, b) => a.display_order - b.display_order));
  }, [data]);
  const adjacent = currentTopic ? getAdjacentTopics(orderedTopics, currentTopic.id) : { previous: null, next: null };
  const previousTopic = adjacent.previous;
  const nextTopic = adjacent.next;
  const week = data?.weeks.find((item) => item.id === weekId);
  const materials = data?.materials.filter((material) =>
    material.week_id === weekId && (!material.topic_id || material.topic_id === topicId)) ?? [];
  const completed = data?.progress.some((item) => item.topic_id === topicId && item.is_completed) ?? false;

  async function toggleCompletion() {
    if (!user || !currentTopic) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await setTopicCompleted(user.id, weekId, currentTopic.id, !completed);
      setData((current) => current ? {
        ...current,
        progress: [
          ...current.progress.filter((item) => item.topic_id !== currentTopic.id),
          {
            week_id: weekId,
            topic_id: currentTopic.id,
            is_completed: !completed,
            completed_at: !completed ? new Date().toISOString() : null,
          },
        ],
      } : current);
      setNotice(!completed ? 'Topic marked complete.' : 'Topic completion removed.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update topic completion.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleBookmark(material: LearningMaterial) {
    if (!user) return;
    const saved = data?.bookmarkedMaterialIds.includes(material.id) ?? false;
    setSaving(true);
    setError('');
    try {
      if (saved) await removeMaterialBookmark(user.id, material.id);
      else await addMaterialBookmark(user.id, material.id);
      setData((current) => current ? {
        ...current,
        bookmarkedMaterialIds: saved
          ? current.bookmarkedMaterialIds.filter((id) => id !== material.id)
          : [...current.bookmarkedMaterialIds, material.id],
      } : current);
      setNotice(saved ? 'Bookmark removed.' : 'Material bookmarked.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update bookmark.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      {error && <div className="mb-4"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {notice && <div className="mb-4"><AuthMessage kind="success">{notice}</AuthMessage></div>}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500" role="status"><LoaderCircle className="h-5 w-5 animate-spin" /> Loading topic…</div>
      ) : error && !data ? (
        <Card className="py-12 text-center">
          <h1 className="text-xl font-semibold text-slate-900">Unable to load this topic</h1>
          <p className="mt-2 text-sm text-slate-500">Check your connection and Supabase configuration, then try again.</p>
        </Card>
      ) : !currentTopic || !week ? (
        <Card className="py-12 text-center">
          <h1 className="text-xl font-semibold text-slate-900">Topic unavailable</h1>
          <p className="mt-2 text-sm text-slate-500">The topic may not belong to a published week.</p>
          <Link className="mt-4 inline-block text-sm font-medium text-indigo-700" to="/learning">Return to Learning Path</Link>
        </Card>
      ) : (
        <>
          <Link to={`/learning/${week.week_number}`} className="mb-5 inline-flex items-center gap-2 text-sm text-slate-600 hover:text-indigo-700">
            <ArrowLeft className="h-4 w-4" /> Week {week.week_number}: {week.title}
          </Link>
          <header className="mb-6">
            <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">Week {week.week_number}</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">{currentTopic.title}</h1>
            <p className="mt-2 leading-relaxed text-slate-600">{currentTopic.description}</p>
          </header>
          {user ? (
            <Button className="mb-6" variant={completed ? 'secondary' : 'primary'} disabled={saving} onClick={() => void toggleCompletion()}>
              {completed ? <RotateCcw className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
              {completed ? 'Undo completion' : 'Mark topic complete'}
            </Button>
          ) : (
            <p className="mb-6 text-sm text-slate-500"><Link to="/login" className="font-medium text-indigo-700">Sign in</Link> to track topic completion and bookmark materials.</p>
          )}

          <section aria-labelledby="topic-materials-heading">
            <h2 id="topic-materials-heading" className="mb-3 text-lg font-semibold text-slate-900">Learning materials</h2>
            {materials.length ? <div className="space-y-3">
              {materials.map((material) => (
                <Card key={material.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <Link to={`/materials/${material.id}`} className="flex min-w-0 items-start gap-3">
                    <FileText className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
                    <span className="min-w-0">
                      <span className="block font-medium text-slate-900">{material.title}</span>
                      <span className="mt-1 block text-sm text-slate-500">{material.description}</span>
                    </span>
                  </Link>
                  <div className="flex shrink-0 gap-2">
                    {user && <Button size="sm" variant="secondary" disabled={saving} aria-label={`${data?.bookmarkedMaterialIds.includes(material.id) ? 'Remove bookmark for' : 'Bookmark'} ${material.title}`} onClick={() => void toggleBookmark(material)}>
                      <Bookmark className={`h-4 w-4 ${data?.bookmarkedMaterialIds.includes(material.id) ? 'fill-current text-indigo-600' : ''}`} />
                      {data?.bookmarkedMaterialIds.includes(material.id) ? 'Saved' : 'Bookmark'}
                    </Button>}
                    <Button size="sm" variant="secondary" onClick={() => navigate(`/materials/${material.id}`)}>Open</Button>
                  </div>
                </Card>
              ))}
            </div> : <Card className="py-8 text-center text-sm text-slate-500">No published materials are linked to this topic yet.</Card>}
          </section>

          <div className="mt-6 flex items-center justify-between gap-3">
            {previousTopic ? <Button variant="secondary" onClick={() => navigate(`/learning/${previousTopic.week_id === weekId ? week.week_number : data?.weeks.find((item) => item.id === previousTopic.week_id)?.week_number}/topic/${previousTopic.id}`)}><ArrowLeft className="h-4 w-4" /> Previous topic</Button> : <span />}
            {nextTopic && <Button onClick={() => navigate(`/learning/${nextTopic.week_id === weekId ? week.week_number : data?.weeks.find((item) => item.id === nextTopic.week_id)?.week_number}/topic/${nextTopic.id}`)}>Next topic <ArrowRight className="h-4 w-4" /></Button>}
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link to={`/practice/quiz?mode=topic&weekId=${week.id}&topicId=${currentTopic.id}&count=10`}>
              <Button variant="secondary"><Circle className="h-4 w-4" /> Practice this topic</Button>
            </Link>
            <Link to={`/materials?week=${week.week_number}`} className="self-center text-sm font-medium text-indigo-700">Browse all week materials</Link>
          </div>
        </>
      )}
    </div>
  );
};
