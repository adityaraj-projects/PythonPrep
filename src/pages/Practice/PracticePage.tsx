import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  BookCheck,
  CheckCircle2,
  ClipboardList,
  LoaderCircle,
  Shuffle,
  Tag,
  Timer,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { useAuth } from '../../auth/useAuth';
import { courseWeeks } from '../../features/practice/courseWeeks';
import { fetchPracticeCatalog } from '../../features/practice/practiceApi';
import type { Difficulty, PracticeCatalog, QuizType } from '../../features/practice/types';

const difficultyOptions: Array<{ value: Difficulty | ''; label: string }> = [
  { value: '', label: 'All difficulties' },
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];

export const PracticePage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [catalog, setCatalog] = useState<PracticeCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [weekNumber, setWeekNumber] = useState('');
  const [topicId, setTopicId] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty | ''>('');
  const [questionCount, setQuestionCount] = useState(10);
  const [mockMinutes, setMockMinutes] = useState(30);
  const [starting, setStarting] = useState<QuizType | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPracticeCatalog()
      .then((result) => {
        if (active) setCatalog(result);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load practice questions.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const publishedWeeks = catalog?.weeks ?? [];
  const selectedWeek = publishedWeeks.find((week) => String(week.week_number) === weekNumber);
  const selectedTopic = selectedWeek?.topics.find((topic) => topic.id === topicId);
  const availableCount = useMemo(() => {
    if (!catalog) return 0;
    let count = selectedWeek?.question_count ?? catalog.total_questions;
    if (topicId) count = selectedTopic?.question_count ?? 0;
    if (difficulty) {
      count = topicId
        ? selectedTopic?.difficulty_counts[difficulty] ?? 0
        : selectedWeek
          ? selectedWeek.difficulty_counts[difficulty]
          : catalog.difficulty_counts[difficulty];
    }
    return count;
  }, [catalog, difficulty, selectedTopic, selectedWeek, topicId]);

  function startQuiz(quizType: QuizType, options?: { weekId?: string; topic?: string }) {
    if (!catalog || starting) return;
    const params = new URLSearchParams({
      mode: quizType,
      count: String(Math.max(1, Math.min(100, questionCount))),
    });
    const chosenWeek = quizType === 'course'
      ? undefined
      : options?.weekId
        ? publishedWeeks.find((week) => week.id === options.weekId)
        : selectedWeek;
    if (chosenWeek) params.set('weekId', chosenWeek.id);
    const chosenTopic = quizType === 'course' ? '' : options?.topic ?? (options?.weekId ? '' : topicId);
    if (chosenTopic) params.set('topicId', chosenTopic);
    if (difficulty && quizType !== 'course') params.set('difficulty', difficulty);
    if (quizType === 'mock' || quizType === 'course') params.set('minutes', String(mockMinutes));
    setStarting(quizType);
    navigate(`/practice/quiz?${params.toString()}`);
  }

  function handleWeekChange(value: string) {
    setWeekNumber(value);
    setTopicId('');
  }

  const formatCount = (value: number) => `${value} ${value === 1 ? 'question' : 'questions'}`;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="mb-1 text-2xl font-bold text-slate-900">MCQ Practice</h1>
          <p className="text-slate-500">Build confidence with published course questions.</p>
        </div>
        {user && (
          <Link to="/practice/history" className="text-sm font-semibold text-indigo-600 hover:text-indigo-800">
            View quiz history
          </Link>
        )}
      </header>

      <Card className="mb-6 flex flex-wrap items-center justify-between gap-4 border-indigo-100 bg-white">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm"><BookCheck className="h-5 w-5" /></span>
          <div><h2 className="font-semibold text-slate-900">NPTEL Assignments</h2><p className="mt-1 text-sm text-slate-600">Attempt weekly questions, check each answer, and review your score and explanations.</p></div>
        </div>
        <Link to="/nptel-assignments"><Button variant="secondary">Browse assignments</Button></Link>
      </Card>

      {error && <div className="mb-6"><AuthMessage kind="error">{error}</AuthMessage></div>}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500" role="status">
          <LoaderCircle className="h-5 w-5 animate-spin" /> Loading published questions…
        </div>
      ) : !catalog ? (
        <Card className="py-8 text-center">
          <AlertCircle className="mx-auto mb-2 h-7 w-7 text-amber-500" />
          <p className="font-semibold text-slate-800">Practice questions are unavailable.</p>
          <p className="mt-1 text-sm text-slate-500">Check the Supabase connection and try again.</p>
        </Card>
      ) : (
        <>
          <section aria-label="Question totals" className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs font-medium text-slate-500">Published questions</p>
              <p className="mt-1 text-2xl font-bold text-indigo-700">{catalog.total_questions}</p>
            </Card>
            {(['easy', 'medium', 'hard'] as const).map((level) => (
              <Card key={level} className="p-4">
                <p className="text-xs font-medium capitalize text-slate-500">{level}</p>
                <p className="mt-1 text-2xl font-bold text-slate-800">{catalog.difficulty_counts[level]}</p>
              </Card>
            ))}
          </section>

          <Card className="mb-8">
            <div className="mb-5">
              <h2 className="text-base font-semibold text-slate-900">Choose your practice</h2>
              <p className="mt-1 text-sm text-slate-500">Filters use published question data from Supabase.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block text-sm font-medium text-slate-700">
                Week
                <select className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm" value={weekNumber} onChange={(event) => handleWeekChange(event.target.value)}>
                  <option value="">All published weeks</option>
                  {courseWeeks.map((courseWeek) => {
                    const published = publishedWeeks.find((week) => week.week_number === courseWeek.week_number);
                    return (
                      <option key={courseWeek.week_number} value={courseWeek.week_number} disabled={!published || published.question_count === 0}>
                        Week {courseWeek.week_number}: {published?.title ?? courseWeek.title} ({published?.question_count ?? 0})
                      </option>
                    );
                  })}
                </select>
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Topic
                <select className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm disabled:bg-slate-50" value={topicId} onChange={(event) => setTopicId(event.target.value)} disabled={!selectedWeek}>
                  <option value="">All topics</option>
                  {selectedWeek?.topics.map((topic) => (
                    <option key={topic.id} value={topic.id} disabled={topic.question_count === 0}>
                      {topic.title} ({topic.question_count})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Difficulty
                <select className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm" value={difficulty} onChange={(event) => setDifficulty(event.target.value as Difficulty | '')}>
                  {difficultyOptions.map((option) => (
                    <option key={option.value || 'all'} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Number of questions
                <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" type="number" min={1} max={100} value={questionCount} onChange={(event) => setQuestionCount(Number(event.target.value))} />
              </label>
            </div>
            <p className="mt-3 text-xs text-slate-500" aria-live="polite">
              {formatCount(availableCount)} match the selected filters.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button disabled={starting !== null || availableCount === 0 || !topicId} onClick={() => startQuiz('topic')}>
                <Tag className="h-4 w-4" /> {starting === 'topic' ? 'Starting…' : 'Practice selected topic'}
              </Button>
              <Button variant="secondary" disabled={starting !== null || availableCount === 0 || !selectedWeek} onClick={() => startQuiz('week')}>
                <BookOpen className="h-4 w-4" /> {starting === 'week' ? 'Starting…' : 'Practice selected week'}
              </Button>
              <Button variant="secondary" disabled={starting !== null || availableCount === 0} onClick={() => startQuiz('random')}>
                <Shuffle className="h-4 w-4" /> {starting === 'random' ? 'Starting…' : 'Random practice'}
              </Button>
            </div>
          </Card>

          <section aria-labelledby="week-practice-heading" className="mb-8">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 id="week-practice-heading" className="text-xs font-semibold uppercase tracking-wider text-slate-500">Week-wise practice</h2>
                <p className="mt-1 text-sm text-slate-500">Question counts reflect published Supabase questions; weeks without published questions are disabled.</p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {courseWeeks.map((courseWeek) => {
                const week = publishedWeeks.find((item) => item.week_number === courseWeek.week_number);
                const count = week?.question_count ?? 0;
                return (
                  <Card key={courseWeek.week_number} className="flex flex-col justify-between gap-4 p-4">
                    <div className="flex items-start gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                        <BookOpen className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-xs font-medium text-slate-400">WEEK {String(courseWeek.week_number).padStart(2, '0')}</p>
                        <h3 className="mt-0.5 text-sm font-semibold text-slate-900">{week?.title ?? courseWeek.title}</h3>
                        <p className="mt-1 text-xs text-slate-500">{formatCount(count)}{week ? ` · ${week.topics.length} topics` : ' · Not published'}</p>
                      </div>
                    </div>
                    <Button size="sm" variant="secondary" disabled={!week || count === 0 || starting !== null} onClick={() => {
                      setWeekNumber(String(courseWeek.week_number));
                      startQuiz('week', { weekId: week?.id });
                    }}>
                      Start week practice
                    </Button>
                  </Card>
                );
              })}
            </div>
          </section>

          <section aria-label="Timed assessments" className="grid gap-3 lg:grid-cols-2">
            <Card className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><Timer className="h-5 w-5" /></span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Timed mock test</h2>
                  <p className="text-xs text-slate-500">Questions are randomly selected from published weeks.</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-sm text-slate-600">
                  Time limit
                  <select className="ml-2 rounded-lg border border-slate-300 bg-white px-2 py-2" value={mockMinutes} onChange={(event) => setMockMinutes(Number(event.target.value))}>
                    {[10, 20, 30, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes} min</option>)}
                  </select>
                </label>
                <Button disabled={starting !== null || availableCount === 0} onClick={() => startQuiz('mock')}>
                  <ClipboardList className="h-4 w-4" /> Start mock test
                </Button>
              </div>
            </Card>
            <Card className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><BookOpen className="h-5 w-5" /></span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Complete Course Assessment – All 12 Weeks</h2>
                  <p className="text-xs text-slate-500">Random mixed-difficulty questions from every published week ({catalog.total_questions} available).</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-sm text-slate-600">
                  Time limit
                  <select className="ml-2 rounded-lg border border-slate-300 bg-white px-2 py-2" value={mockMinutes} onChange={(event) => setMockMinutes(Number(event.target.value))}>
                    {[10, 20, 30, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes} min</option>)}
                  </select>
                </label>
                <Button disabled={starting !== null || catalog.total_questions === 0} onClick={() => startQuiz('course')}>
                  <ClipboardList className="h-4 w-4" /> Start full assessment
                </Button>
              </div>
            </Card>
            <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Public practice is available without an account.
            </div>
          </section>
        </>
      )}
    </div>
  );
};
