import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ClipboardList, Clock3, LoaderCircle } from 'lucide-react';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { fetchQuizHistory } from '../../features/practice/practiceApi';
import { formatDuration } from '../../features/practice/quizUtils';
import type { QuizAttemptSummary, QuizType } from '../../features/practice/types';

const typeLabels: Record<QuizType, string> = {
  week: 'Week practice',
  topic: 'Topic practice',
  random: 'Random practice',
  mock: 'Mock test',
  course: 'Complete Course Assessment',
};

function accuracyFor(attempt: QuizAttemptSummary): number {
  const answered = attempt.review.filter((item) => item.selected_option !== null).length;
  return answered > 0
    ? Math.round((attempt.correct_answers / answered) * 100)
    : 0;
}

export function QuizHistoryPage() {
  const [attempts, setAttempts] = useState<QuizAttemptSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void fetchQuizHistory()
      .then((history) => {
        if (active) setAttempts(history);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load quiz history.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <Link to="/practice" className="mb-5 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Back to practice
      </Link>
      <header className="mb-7">
        <h1 className="text-2xl font-bold text-slate-900">Quiz history</h1>
        <p className="mt-1 text-sm text-slate-500">Your completed quiz attempts and answer reviews.</p>
      </header>

      {error && <div className="mb-5"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500" role="status">
          <LoaderCircle className="h-5 w-5 animate-spin" /> Loading quiz history…
        </div>
      ) : attempts.length === 0 ? (
        <Card className="py-12 text-center">
          <ClipboardList className="mx-auto mb-3 h-8 w-8 text-slate-400" />
          <h2 className="font-semibold text-slate-900">No saved attempts yet</h2>
          <p className="mt-1 text-sm text-slate-500">Complete a practice quiz while signed in to save it here.</p>
          <Link to="/practice" className="mt-4 inline-block"><Button>Start practicing</Button></Link>
        </Card>
      ) : (
        <div className="space-y-3">
          {attempts.map((attempt) => (
            <Card key={attempt.attempt_id} className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold text-slate-900">{typeLabels[attempt.quiz_type]}</h2>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">{attempt.score}%</span>
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  {attempt.correct_answers}/{attempt.total_questions} correct · {accuracyFor(attempt)}% accuracy
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                  <span>{new Date(attempt.completed_at).toLocaleString()}</span>
                  <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" /> {formatDuration(attempt.time_taken_seconds)}</span>
                </p>
              </div>
              <Link to={`/practice/quiz?attempt=${encodeURIComponent(attempt.attempt_id)}`} className="shrink-0">
                <Button variant="secondary" size="sm">Review result</Button>
              </Link>
            </Card>
          ))}
        </div>
      )}
    </main>
  );
}
