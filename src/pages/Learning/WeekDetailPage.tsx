import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Circle, ClipboardList, FileText, LoaderCircle } from 'lucide-react';
import { useAuth } from '../../auth/useAuth';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { ProgressBar } from '../../components/common/ProgressBar';
import { fetchStudentLearningData, recordLearningActivity } from '../../features/learning/learningApi';
import { getAdjacentWeeks, getWeekProgress } from '../../features/learning/learningUtils';
import type { StudentLearningData } from '../../features/learning/types';

export const WeekDetailPage: React.FC = () => {
  const { weekNumber } = useParams<{ weekNumber: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [data, setData] = useState<StudentLearningData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const parsedWeek = Number(weekNumber);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void fetchStudentLearningData(userId).then((result) => {
      if (!active) return;
      setData(result);
      const current = result.weeks.find((week) => week.week_number === parsedWeek);
      if (userId && current) {
        void recordLearningActivity(userId, current.id).catch((reason: unknown) => {
          if (active) setError(reason instanceof Error ? reason.message : 'Unable to save learning activity.');
        });
      }
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Unable to load this course week.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [parsedWeek, userId]);

  const week = data?.weeks.find((item) => item.week_number === parsedWeek);
  const weekTopics = useMemo(
    () => data?.topics.filter((topic) => topic.week_id === week?.id) ?? [],
    [data, week?.id],
  );
  const adjacentWeeks = data && week
    ? getAdjacentWeeks(data.weeks, week.id)
    : { previous: null, next: null };
  const previous = adjacentWeeks.previous;
  const next = adjacentWeeks.next;
  const progress = user && data && week ? getWeekProgress(week.id, data.topics, data.progress) : null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <Link to="/learning" className="mb-5 inline-flex items-center gap-2 text-sm text-slate-600 hover:text-indigo-700">
        <ArrowLeft className="h-4 w-4" /> Back to Learning Path
      </Link>
      {error && <div className="mb-4"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500" role="status">
          <LoaderCircle className="h-5 w-5 animate-spin" /> Loading week…
        </div>
      ) : error && !data ? (
        <Card className="py-12 text-center">
          <h1 className="text-xl font-semibold text-slate-900">Unable to load this week</h1>
          <p className="mt-2 text-sm text-slate-500">Check your connection and Supabase configuration, then try again.</p>
        </Card>
      ) : !week ? (
        <Card className="py-12 text-center">
          <h1 className="text-xl font-semibold text-slate-900">Week unavailable</h1>
          <p className="mt-2 text-sm text-slate-500">This week may not be published yet.</p>
        </Card>
      ) : (
        <>
          <header className="mb-6">
            <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">Week {week.week_number}</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">{week.title}</h1>
            <p className="mt-2 text-slate-600">{week.description}</p>
          </header>
          {progress !== null && (
            <Card className="mb-6">
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="font-medium text-slate-700">Week progress</span>
                <span className="font-semibold text-indigo-700">{progress}%</span>
              </div>
              <ProgressBar value={progress} size="md" />
            </Card>
          )}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-900">Topics</h2>
            <div className="flex gap-2">
              <Link to={`/practice?week=${week.week_number}`}><Button size="sm" variant="secondary"><ClipboardList className="h-4 w-4" /> Practice</Button></Link>
              <Link to={`/materials?week=${week.week_number}`}><Button size="sm" variant="secondary"><FileText className="h-4 w-4" /> Materials</Button></Link>
            </div>
          </div>
          {weekTopics.length === 0 ? (
            <Card className="py-10 text-center text-sm text-slate-500">No topics have been published for this week yet.</Card>
          ) : (
            <div className="space-y-3">
              {weekTopics.map((topic) => {
                const topicMaterials = data?.materials.filter((material) =>
                  material.week_id === week.id && (!material.topic_id || material.topic_id === topic.id)) ?? [];
                const complete = data?.progress.some((item) => item.topic_id === topic.id && item.is_completed) ?? false;
                return (
                  <Link key={topic.id} to={`/learning/${week.week_number}/topic/${topic.id}`} className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500">
                    <Card hover>
                      <div className="flex items-start gap-3">
                        {complete ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> : <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-300" />}
                        <div className="min-w-0 flex-1">
                          <h3 className="font-semibold text-slate-900">{topic.title}</h3>
                          <p className="mt-1 text-sm text-slate-600">{topic.description}</p>
                          <p className="mt-2 inline-flex items-center gap-1 text-xs text-slate-500">
                            <BookOpen className="h-3.5 w-3.5" /> {topicMaterials.length} related materials
                            {complete && <span className="ml-2 font-medium text-emerald-700">Completed</span>}
                          </p>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                      </div>
                    </Card>
                  </Link>
                );
              })}
            </div>
          )}
          <nav className="mt-7 flex justify-between gap-3" aria-label="Course week navigation">
            {previous ? <Button variant="secondary" onClick={() => navigate(`/learning/${previous.week_number}`)}><ArrowLeft className="h-4 w-4" /> Week {previous.week_number}</Button> : <span />}
            {next && <Button onClick={() => navigate(`/learning/${next.week_number}`)}>Week {next.week_number} <ArrowRight className="h-4 w-4" /></Button>}
          </nav>
        </>
      )}
    </div>
  );
};
