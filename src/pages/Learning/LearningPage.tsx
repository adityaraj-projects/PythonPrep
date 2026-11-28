import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Bookmark, CheckCircle2, Clock3, LoaderCircle, PlayCircle } from 'lucide-react';
import { useAuth } from '../../auth/useAuth';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { ProgressBar } from '../../components/common/ProgressBar';
import { fetchStudentLearningData } from '../../features/learning/learningApi';
import { courseWeeks } from '../../features/practice/courseWeeks';
import { getContinueActivity, getLearningSummary, getWeekProgress } from '../../features/learning/learningUtils';
import type { LearningMaterial, StudentLearningData } from '../../features/learning/types';

export const LearningPage: React.FC = () => {
  const { user } = useAuth();
  const [data, setData] = useState<StudentLearningData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void fetchStudentLearningData(user?.id ?? null).then((result) => {
      if (active) setData(result);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Unable to load the learning path.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [user?.id]);

  const summary = useMemo(
    () => data ? getLearningSummary(data.weeks, data.topics, data.progress) : null,
    [data],
  );
  const continueActivity = data
    ? getContinueActivity(data.activity.filter((activity) =>
      data.weeks.some((week) => week.id === activity.week_id)
      && (!activity.topic_id || data.topics.some((topic) => topic.id === activity.topic_id))
      && (!activity.material_id || data.materials.some((material) => material.id === activity.material_id))))
    : null;
  const recentMaterials = useMemo(() => {
    if (!data) return [];
    const seen = new Set<string>();
    return data.activity.flatMap((activity) => {
      if (!activity.material_id || seen.has(activity.material_id)) return [];
      seen.add(activity.material_id);
      const material = data.materials.find((item) => item.id === activity.material_id);
      return material ? [{ activity, material }] : [];
    }).slice(0, 5);
  }, [data]);
  const firstWeek = data?.weeks[0];
  const currentLearningWeek = continueActivity
    ? data?.weeks.find((week) => week.id === continueActivity.week_id)
    : null;
  const continueUrl = continueActivity
    ? continueActivity.material_id
      ? `/materials/${continueActivity.material_id}`
      : continueActivity.topic_id
        && data?.topics.some((topic) => topic.id === continueActivity.topic_id)
        ? `/learning/${data?.weeks.find((week) => week.id === continueActivity.week_id)?.week_number}/topic/${continueActivity.topic_id}`
        : `/learning/${data?.weeks.find((week) => week.id === continueActivity.week_id)?.week_number}`
    : firstWeek ? `/learning/${firstWeek.week_number}` : '/learning';

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-7">
        <h1 className="text-2xl font-bold text-slate-900">Learning Path</h1>
        <p className="mt-1 text-slate-500">Explore published weeks, topics, and learning materials.</p>
      </header>
      {error && <div className="mb-5"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500" role="status">
          <LoaderCircle className="h-5 w-5 animate-spin" /> Loading published course content…
        </div>
      ) : data && (
        <>
          {user ? (
            <Card className="mb-6 bg-indigo-700 text-white">
              <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
                <div>
                  <p className="text-sm font-medium text-indigo-200">Your learning progress</p>
                  <p className="my-1 text-3xl font-bold">{summary?.overallProgress ?? 0}%</p>
                  <ProgressBar value={summary?.overallProgress ?? 0} color="emerald" size="md" />
                  <p className="mt-3 text-sm text-indigo-100">
                    {summary?.completedWeeks ?? 0} of {data.weeks.length} published weeks · {summary?.completedTopics ?? 0} of {summary?.totalTopics ?? 0} topics complete
                  </p>
                  <p className="mt-1 text-sm text-indigo-100">
                    Current learning week: {currentLearningWeek ? `Week ${currentLearningWeek.week_number} · ${currentLearningWeek.title}` : 'Not started'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-3 md:justify-end">
                  <Link to={continueUrl}>
                    <Button className="bg-white text-indigo-700 hover:bg-indigo-50">
                      <PlayCircle className="h-4 w-4" /> {continueActivity ? 'Continue Learning' : 'Start Learning'}
                    </Button>
                  </Link>
                  <Link to="/bookmarks">
                    <Button variant="secondary"><Bookmark className="h-4 w-4" /> Bookmarks ({data.bookmarkedMaterialIds.length})</Button>
                  </Link>
                </div>
              </div>
            </Card>
          ) : (
            <Card className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-semibold text-slate-900">Explore the course</h2>
                <p className="mt-1 text-sm text-slate-500">Sign in to save topic progress, bookmarks, and your last learning location.</p>
              </div>
              <Link to="/login"><Button variant="secondary">Sign in to track progress</Button></Link>
            </Card>
          )}

          {user && recentMaterials.length > 0 && (
            <section className="mb-8">
              <h2 className="mb-3 text-lg font-semibold text-slate-900">Recently accessed materials</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {recentMaterials.map(({ material, activity }) => (
                  <RecentMaterial key={activity.id} material={material} accessedAt={activity.accessed_at} />
                ))}
              </div>
            </section>
          )}

          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Published course weeks</h2>
            <span className="text-sm text-slate-500">{courseWeeks.length} total · {data.weeks.length} published</span>
          </div>
          {data.weeks.length === 0 ? (
            <Card className="py-12 text-center text-sm text-slate-500">No course weeks have been published yet.</Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {data.weeks.map((week) => {
                const weekTopics = data.topics.filter((topic) => topic.week_id === week.id);
                const materialCount = data.materials.filter((material) => material.week_id === week.id).length;
                const progress = user ? getWeekProgress(week.id, data.topics, data.progress) : null;
                return (
                  <Card key={week.id} className="flex flex-col">
                    <div className="flex items-start gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 font-bold text-indigo-700">
                        {String(week.week_number).padStart(2, '0')}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Week {week.week_number}</span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" /> Published
                          </span>
                        </div>
                        <h3 className="font-semibold text-slate-900">{week.title}</h3>
                        <p className="mt-2 text-sm leading-relaxed text-slate-600">{week.description || 'Course week description will be added soon.'}</p>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1"><BookOpen className="h-3.5 w-3.5" /> {weekTopics.length} topics</span>
                      <span className="inline-flex items-center gap-1"><BookOpen className="h-3.5 w-3.5" /> {materialCount} materials</span>
                      {progress !== null && <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" /> {progress}% complete</span>}
                    </div>
                    {progress !== null && <ProgressBar className="mt-3" value={progress} />}
                    <Link className="mt-4 text-sm font-medium text-indigo-700 hover:text-indigo-900" to={`/learning/${week.week_number}`}>
                      Explore week <span aria-hidden="true">→</span>
                    </Link>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};

function RecentMaterial({ material, accessedAt }: { material: LearningMaterial; accessedAt: string }) {
  return (
    <Link to={`/materials/${material.id}`} className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500">
      <Card hover className="h-full">
        <div className="font-medium text-slate-900">{material.title}</div>
        <p className="mt-1 line-clamp-2 text-sm text-slate-500">{material.description}</p>
        <time className="mt-3 block text-xs text-slate-400" dateTime={accessedAt}>
          Accessed {new Date(accessedAt).toLocaleString()}
        </time>
      </Card>
    </Link>
  );
}
