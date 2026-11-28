import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Circle,
  Clock3,
  Flag,
  LoaderCircle,
  X,
} from 'lucide-react';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import {
  fetchQuizAttempt,
  checkPracticeAnswer,
  savePracticeAnswers,
  startPracticeQuiz,
  submitPracticeQuiz,
} from '../../features/practice/practiceApi';
import {
  countAnsweredQuestions,
  formatDuration,
  getRemainingSeconds,
  nextQuestionIndex,
  toggleQuestionReview,
} from '../../features/practice/quizUtils';
import type {
  AnswerOption,
  CheckedAnswer,
  QuizResult,
  QuizType,
  StartedQuiz,
} from '../../features/practice/types';

type QuizPhase = 'loading' | 'ready' | 'submitting' | 'result' | 'error';
type QuizPhaseState = { key: string; phase: QuizPhase };
type QuizLaunch = { kind: 'quiz'; quiz: StartedQuiz } | { kind: 'result'; result: QuizResult };

const optionOrder: AnswerOption[] = ['A', 'B', 'C', 'D'];

function isQuizType(value: string | null): value is QuizType {
  return value === 'week' || value === 'topic' || value === 'random' || value === 'mock' || value === 'course';
}

function quizTitle(quiz: StartedQuiz): string {
  switch (quiz.quiz_type) {
    case 'week': return 'Week practice';
    case 'topic': return 'Topic practice';
    case 'random': return 'Random practice';
    case 'mock': return 'Timed mock test';
    case 'course': return 'Complete Course Assessment';
  }
}

export const QuizStartPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const modeParam = searchParams.get('mode') ?? 'random';
  const countParam = Number(searchParams.get('count') ?? 10);
  const minutesParam = Number(searchParams.get('minutes') ?? 30);
  const attemptId = searchParams.get('attempt');
  const weekId = searchParams.get('weekId') ?? undefined;
  const topicId = searchParams.get('topicId') ?? undefined;
  const difficultyParam = searchParams.get('difficulty') ?? undefined;
  const launchKey = searchParams.toString();
  const [phaseState, setPhaseState] = useState<QuizPhaseState>(() => ({ key: launchKey, phase: 'loading' }));
  const phase: QuizPhase = phaseState.key === launchKey ? phaseState.phase : 'loading';
  const setPhase = useCallback((nextPhase: QuizPhase) => {
    setPhaseState({ key: launchKey, phase: nextPhase });
  }, [launchKey]);
  const [quiz, setQuiz] = useState<StartedQuiz | null>(null);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [error, setError] = useState('');
  const [answers, setAnswers] = useState<Record<string, AnswerOption>>({});
  const [checkedAnswers, setCheckedAnswers] = useState<Record<string, CheckedAnswer>>({});
  const [checkingAnswer, setCheckingAnswer] = useState(false);
  const [markedForReview, setMarkedForReview] = useState<Set<string>>(() => new Set());
  const [questionIndex, setQuestionIndex] = useState(0);
  const [showSubmitConfirmation, setShowSubmitConfirmation] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const [timerExpired, setTimerExpired] = useState(false);
  const answersRef = useRef<Record<string, AnswerOption>>({});
  const quizRef = useRef<StartedQuiz | null>(null);
  const submissionLock = useRef(false);
  const autoSubmitAttempted = useRef(false);
  const answerSaveQueue = useRef<Promise<void>>(Promise.resolve());
  const answerSaveError = useRef<unknown>(null);
  const launchRequest = useRef<{ key: string; promise: Promise<QuizLaunch> } | null>(null);

  const submitQuiz = useCallback(async () => {
    const activeQuiz = quizRef.current;
    if (!activeQuiz || submissionLock.current) return;
    submissionLock.current = true;
    setShowSubmitConfirmation(false);
    setPhase('submitting');
    setError('');
    try {
      try {
        await answerSaveQueue.current;
      } catch (reason) {
        if (!autoSubmitAttempted.current) throw reason;
      }
      if (answerSaveError.current && !autoSubmitAttempted.current) {
        throw answerSaveError.current;
      }
      const submittedResult = await submitPracticeQuiz(activeQuiz.session_id, answersRef.current);
      setResult(submittedResult);
      setPhase('result');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to submit your quiz.');
      setPhase('ready');
      submissionLock.current = false;
    }
  }, [setPhase]);

  useEffect(() => {
    let active = true;
    quizRef.current = null;
    answersRef.current = {};
    autoSubmitAttempted.current = false;
    submissionLock.current = false;

    if (!launchRequest.current || launchRequest.current.key !== launchKey) {
      const promise: Promise<QuizLaunch> = Promise.resolve().then(async () => {
        if (attemptId) {
          return { kind: 'result', result: await fetchQuizAttempt(attemptId) };
        }
        if (!isQuizType(modeParam)) throw new Error('Choose a valid quiz type from the practice page.');
        if (!Number.isInteger(countParam) || countParam < 1 || countParam > 100) {
          throw new Error('Question count must be between 1 and 100.');
        }
        if ((modeParam === 'mock' || modeParam === 'course') && (!Number.isInteger(minutesParam) || minutesParam < 1 || minutesParam > 240)) {
          throw new Error('Timed assessment limit must be between 1 and 240 minutes.');
        }

        return {
          kind: 'quiz',
          quiz: await startPracticeQuiz({
            quizType: modeParam,
            questionCount: countParam,
            weekId,
            topicId,
            difficulty: difficultyParam as 'easy' | 'medium' | 'hard' | undefined,
            timeLimitSeconds: modeParam === 'mock' || modeParam === 'course' ? minutesParam * 60 : undefined,
          }),
        };
      });
      launchRequest.current = { key: launchKey, promise };
    }

    void launchRequest.current.promise
      .then((launched) => {
        if (!active) return;
        if (launched.kind === 'result') {
          setResult(launched.result);
          setPhase('result');
        } else {
          quizRef.current = launched.quiz;
          setQuiz(launched.quiz);
          setAnswers({});
          setCheckedAnswers({});
          setCheckingAnswer(false);
          setMarkedForReview(new Set());
          setQuestionIndex(0);
          answerSaveQueue.current = Promise.resolve();
          answerSaveError.current = null;
          setSecondsRemaining(launched.quiz.time_limit_seconds);
          setTimerExpired(false);
          setPhase('ready');
        }
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : 'Unable to start the quiz.');
        setPhase('error');
      });

    return () => {
      active = false;
    };
  }, [attemptId, countParam, difficultyParam, launchKey, minutesParam, modeParam, setPhase, topicId, weekId]);

  useEffect(() => {
    if (!quiz || phase !== 'ready' || quiz.time_limit_seconds === null) return;

    const updateRemaining = () => {
      const remaining = getRemainingSeconds(quiz.started_at, quiz.time_limit_seconds ?? 0);
      setSecondsRemaining(remaining);
      if (remaining === 0 && !autoSubmitAttempted.current) {
        autoSubmitAttempted.current = true;
        setTimerExpired(true);
        void submitQuiz();
      }
    };

    updateRemaining();
    const timerId = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timerId);
  }, [phase, quiz, submitQuiz]);

  const currentQuestion = quiz?.questions[questionIndex];
  const answeredCount = quiz ? countAnsweredQuestions(quiz.questions, answers) : 0;
  const currentFeedback = currentQuestion ? checkedAnswers[currentQuestion.id] : undefined;

  function chooseAnswer(questionId: string, option: AnswerOption) {
    const nextAnswers = { ...answersRef.current, [questionId]: option };
    answersRef.current = nextAnswers;
    setAnswers(nextAnswers);
    if (quiz?.time_limit_seconds !== null && quiz) {
      const saveRequest = answerSaveQueue.current
        .catch(() => undefined)
        .then(async () => {
          await savePracticeAnswers(quiz.session_id, nextAnswers);
          if (answerSaveError.current) setError('');
          answerSaveError.current = null;
        });
      answerSaveQueue.current = saveRequest;
      void saveRequest.catch((reason: unknown) => {
        answerSaveError.current = reason;
        setError(reason instanceof Error ? reason.message : 'Unable to save your timed quiz answer.');
      });
    }
  }

  function toggleReview(questionId: string) {
    setMarkedForReview((previous) => toggleQuestionReview(previous, questionId));
  }

  async function handleNextQuestion() {
    if (!quiz || !currentQuestion || checkingAnswer || phase === 'submitting') return;
    const lastQuestion = questionIndex === quiz.questions.length - 1;
    const feedback = checkedAnswers[currentQuestion.id];
    if (feedback) {
      if (lastQuestion) void submitQuiz();
      else setQuestionIndex((index) => nextQuestionIndex(index, quiz.questions.length, 1));
      return;
    }

    const selectedOption = answersRef.current[currentQuestion.id];
    if (!selectedOption) {
      if (lastQuestion) setShowSubmitConfirmation(true);
      else setQuestionIndex((index) => nextQuestionIndex(index, quiz.questions.length, 1));
      return;
    }

    setCheckingAnswer(true);
    setError('');
    try {
      await answerSaveQueue.current;
      if (answerSaveError.current) throw answerSaveError.current;
      const checked = await checkPracticeAnswer(quiz.session_id, currentQuestion.id, selectedOption);
      setCheckedAnswers((current) => ({ ...current, [currentQuestion.id]: checked }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to check this answer.');
    } finally {
      setCheckingAnswer(false);
    }
  }

  if (phase === 'loading') {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-3xl items-center justify-center gap-2 px-4 text-sm text-slate-500" role="status">
        <LoaderCircle className="h-5 w-5 animate-spin" /> Loading your quiz…
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <Link to="/practice" className="mb-5 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Back to practice</Link>
        <AuthMessage kind="error">{error}</AuthMessage>
      </div>
    );
  }

  if (phase === 'result' && result) {
    return (
      <ResultScreen
        result={result}
        onBack={() => navigate('/practice')}
        onRetry={() => navigate('/practice')}
        isSaved={Boolean(result.attempt_id)}
      />
    );
  }

  if (!quiz || !currentQuestion) return null;

  const unansweredCount = quiz.questions.length - answeredCount;
  const progress = (answeredCount / quiz.questions.length) * 100;
  const autoSubmitFailed = quiz.time_limit_seconds !== null
    && timerExpired && phase === 'ready' && Boolean(error);

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:px-8">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/practice" className="mb-2 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"><ArrowLeft className="h-3.5 w-3.5" /> Practice dashboard</Link>
          <h1 className="text-xl font-bold text-slate-900">{quizTitle(quiz)}</h1>
          <p className="text-sm text-slate-500">{quiz.questions.length} questions · {answeredCount} answered · {unansweredCount} unanswered</p>
        </div>
        {quiz.time_limit_seconds !== null && (
          <div className={`flex items-center gap-2 rounded-xl border px-4 py-2 font-mono text-lg font-bold ${
            secondsRemaining !== null && secondsRemaining <= 60
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-slate-200 bg-white text-slate-800'
          }`} role="timer" aria-live="polite">
            <Clock3 className="h-5 w-5" /> {formatDuration(secondsRemaining ?? quiz.time_limit_seconds)}
          </div>
        )}
      </header>

      <div
        className="mb-5 h-2 overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-label="Quiz questions answered"
        aria-valuemin={0}
        aria-valuemax={quiz.questions.length}
        aria-valuenow={answeredCount}
      >
        <div className="h-full rounded-full bg-indigo-600 transition-[width] duration-200" style={{ width: `${progress}%` }} />
      </div>

      {error && <div className="mb-4"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {autoSubmitFailed && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          The timer expired but automatic submission failed. Retry to submit your recorded answers.
          <Button size="sm" onClick={() => void submitQuiz()}>Retry submission</Button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <Card className="p-4 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-semibold text-slate-500">
              Question {questionIndex + 1} of {quiz.questions.length}
            </span>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium capitalize text-slate-600">{currentQuestion.difficulty}</span>
              <button
                type="button"
                aria-pressed={markedForReview.has(currentQuestion.id)}
                disabled={phase === 'submitting'}
                onClick={() => toggleReview(currentQuestion.id)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  markedForReview.has(currentQuestion.id)
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                {markedForReview.has(currentQuestion.id) ? 'Marked for review' : 'Mark for review'}
              </button>
            </div>
          </div>

          <h2 className="mb-6 text-base font-semibold leading-relaxed text-slate-900 sm:text-lg">{currentQuestion.question_text}</h2>
          <div role="radiogroup" aria-label="Answer options" className="space-y-3">
            {optionOrder.map((option) => {
              const selected = answers[currentQuestion.id] === option;
              const isCorrectOption = currentFeedback?.correct_option === option;
              const isSelectedWrong = Boolean(currentFeedback && selected && !currentFeedback.is_correct);
              const optionStyle = currentFeedback
                ? isCorrectOption
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                  : isSelectedWrong
                    ? 'border-red-300 bg-red-50 text-red-950'
                    : 'border-slate-200 bg-white text-slate-600'
                : selected
                  ? 'border-indigo-500 bg-indigo-50 text-indigo-950 ring-1 ring-indigo-500'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-200 hover:bg-slate-50';
              return (
                <button
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={phase === 'submitting' || checkingAnswer || Boolean(currentFeedback)}
                  key={option}
                  onClick={() => chooseAnswer(currentQuestion.id, option)}
                  className={`flex min-h-12 w-full items-start gap-3 rounded-xl border p-3 text-left text-sm transition-colors disabled:cursor-not-allowed sm:p-4 ${optionStyle}`}
                >
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                    currentFeedback && isCorrectOption
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : isSelectedWrong
                        ? 'border-red-600 bg-red-600 text-white'
                        : selected
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-300 text-slate-500'
                  }`}>
                    {currentFeedback && isCorrectOption ? <Check className="h-3.5 w-3.5" /> : isSelectedWrong ? <X className="h-3.5 w-3.5" /> : selected ? <Check className="h-3.5 w-3.5" /> : option}
                  </span>
                  <span className="pt-0.5">{currentQuestion.options[option]}</span>
                  {currentFeedback && isCorrectOption && <span className="ml-auto text-xs font-semibold">Correct answer</span>}
                  {isSelectedWrong && <span className="ml-auto text-xs font-semibold">Your answer</span>}
                </button>
              );
            })}
          </div>

          {currentFeedback && (
            <div role="status" aria-live="polite" className={`mt-5 rounded-xl border p-4 ${currentFeedback.is_correct ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'}`}>
              <h3 className={`font-semibold ${currentFeedback.is_correct ? 'text-emerald-900' : 'text-red-900'}`}>
                {currentFeedback.is_correct ? 'Correct!' : 'Not quite — review the correct answer.'}
              </h3>
              <p className="mt-1 text-sm text-slate-700">
                Correct answer: <strong>{currentFeedback.correct_option}. {currentQuestion.options[currentFeedback.correct_option]}</strong>
              </p>
              {currentFeedback.explanation && <p className="mt-2 text-sm leading-relaxed text-slate-700">{currentFeedback.explanation}</p>}
            </div>
          )}

          <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <Button variant="secondary" disabled={questionIndex === 0 || phase === 'submitting' || checkingAnswer} onClick={() => setQuestionIndex((index) => nextQuestionIndex(index, quiz.questions.length, -1))}>Previous</Button>
            <Button variant="secondary" className="sm:order-3" disabled={phase === 'submitting' || checkingAnswer} onClick={() => void handleNextQuestion()}>
              {checkingAnswer ? 'Checking answer…' : currentFeedback ? (questionIndex === quiz.questions.length - 1 ? 'Finish test' : 'Next question') : answers[currentQuestion.id] ? 'Check answer' : (questionIndex === quiz.questions.length - 1 ? 'Finish test' : 'Skip question')}
            </Button>
          </div>
        </Card>

        <aside className="space-y-4">
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Question palette</h2>
            <div className="grid grid-cols-5 gap-2 sm:grid-cols-6 lg:grid-cols-5">
              {quiz.questions.map((question, index) => {
                const answered = Boolean(answers[question.id]);
                const flagged = markedForReview.has(question.id);
                return (
                  <button
                    key={question.id}
                    type="button"
                    aria-current={index === questionIndex ? 'step' : undefined}
                    disabled={phase === 'submitting' || checkingAnswer || index > questionIndex}
                    aria-label={`Question ${index + 1}${answered ? ', answered' : ', unanswered'}${checkedAnswers[question.id] ? checkedAnswers[question.id].is_correct ? ', correct' : ', incorrect' : ''}${flagged ? ', marked for review' : ''}`}
                    onClick={() => setQuestionIndex(index)}
                    className={`relative flex h-10 w-10 items-center justify-center rounded-lg border text-sm font-semibold transition-colors disabled:cursor-not-allowed ${
                      index === questionIndex
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : checkedAnswers[question.id]
                          ? checkedAnswers[question.id].is_correct
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-red-200 bg-red-50 text-red-800'
                          : answered
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {index + 1}
                    {flagged && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border border-white bg-amber-500" />}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
              <p className="flex items-center gap-2"><Circle className="h-3 w-3 fill-emerald-100 text-emerald-600" /> Answered</p>
              <p className="flex items-center gap-2"><Circle className="h-3 w-3 text-slate-300" /> Unanswered</p>
              <p className="flex items-center gap-2"><Flag className="h-3 w-3 text-amber-500" /> Marked for review</p>
            </div>
          </Card>
        </aside>
      </div>

      {showSubmitConfirmation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowSubmitConfirmation(false);
        }}>
          <section role="dialog" aria-modal="true" aria-labelledby="submit-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 id="submit-title" className="text-lg font-bold text-slate-900">Submit this quiz?</h2>
            <p className="mt-2 text-sm text-slate-600">
              {unansweredCount > 0
                ? `You have ${unansweredCount} unanswered ${unansweredCount === 1 ? 'question' : 'questions'}. They will be counted as unanswered.`
                : 'All questions have an answer.'}
            </p>
            {markedForReview.size > 0 && <p className="mt-2 text-sm text-amber-700">{markedForReview.size} question{markedForReview.size === 1 ? '' : 's'} marked for review.</p>}
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowSubmitConfirmation(false)}>Continue quiz</Button>
              <Button onClick={() => void submitQuiz()}>Submit now</Button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

function ResultScreen({
  result,
  onBack,
  onRetry,
  isSaved,
}: {
  result: QuizResult;
  onBack: () => void;
  onRetry: () => void;
  isSaved: boolean;
}) {
  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Quiz complete</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Your results</h1>
          <p className="mt-1 text-sm text-slate-500">{new Date(result.completed_at).toLocaleString()}</p>
        </div>
        <div className="text-right">
          <p className="text-3xl font-bold text-indigo-700">{result.score}%</p>
          <p className="text-xs text-slate-500">Score</p>
        </div>
      </header>

      <section aria-label="Quiz results summary" className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <ResultStat label="Total" value={result.total_questions} />
        <ResultStat label="Correct" value={result.correct_answers} color="text-emerald-700" />
        <ResultStat label="Incorrect" value={result.incorrect_answers} color="text-red-700" />
        <ResultStat label="Unanswered" value={result.unanswered_questions} color="text-slate-600" />
        <ResultStat label="Accuracy" value={`${result.accuracy}%`} />
      </section>
      <Card className="mb-6 flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="text-sm font-semibold text-slate-900">Time taken: {formatDuration(result.time_taken_seconds)}</p>
          <p className="text-xs text-slate-500">{result.quiz_type.charAt(0).toUpperCase() + result.quiz_type.slice(1)} quiz</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={onBack}>Practice dashboard</Button>
          <Button onClick={onRetry}>Start another quiz</Button>
        </div>
      </Card>

      {result.quiz_type === 'course' && (
        <section className="mb-6 grid gap-4 md:grid-cols-2" aria-label="Course assessment performance breakdown">
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Week-wise performance</h2>
            <div className="space-y-2">
              {(result.week_breakdown ?? []).map((item) => (
                <div key={item.week_id} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 text-sm">
                  <span className="text-slate-700">Week {item.week_number}: {item.title}</span>
                  <span className="shrink-0 font-semibold text-slate-900">{item.correct_answers}/{item.total_questions} · {item.score}%</span>
                </div>
              ))}
              {(!result.week_breakdown || result.week_breakdown.length === 0) && <p className="text-sm text-slate-500">No week breakdown is available.</p>}
            </div>
          </Card>
          <Card>
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Topic-wise performance</h2>
            <div className="space-y-2">
              {(result.topic_breakdown ?? []).map((item) => (
                <div key={item.topic_id ?? item.title} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 text-sm">
                  <span className="text-slate-700">{item.title}</span>
                  <span className="shrink-0 font-semibold text-slate-900">{item.correct_answers}/{item.total_questions} · {item.score}%</span>
                </div>
              ))}
              {(!result.topic_breakdown || result.topic_breakdown.length === 0) && <p className="text-sm text-slate-500">No topic breakdown is available.</p>}
            </div>
          </Card>
        </section>
      )}

      {!isSaved && (
        <div className="mb-6">
          <AuthMessage kind="success">
            Your result is available for this session. <Link className="font-semibold underline" to="/register">Create a student account</Link> to save future quiz history.
          </AuthMessage>
        </div>
      )}

      <section aria-labelledby="review-heading">
        <h2 id="review-heading" className="mb-3 text-base font-semibold text-slate-900">Question-by-question review</h2>
        <div className="space-y-3">
          {result.review.map((item, index) => (
            <details key={item.question_id} className="group rounded-xl border border-slate-200 bg-white p-4 open:border-indigo-200">
              <summary className="flex cursor-pointer list-none items-start gap-3">
                <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                  item.is_correct ? 'bg-emerald-100 text-emerald-700' : item.selected_option ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-500'
                }`}>
                  {item.is_correct ? <Check className="h-4 w-4" /> : item.selected_option ? <X className="h-4 w-4" /> : <span className="text-xs">–</span>}
                </span>
                <span className="flex-1 text-sm font-semibold text-slate-900">Question {index + 1}: {item.question_text}</span>
                <span className="text-xs text-slate-400 group-open:hidden">Review</span>
              </summary>
              <div className="ml-9 mt-3 space-y-2">
                {optionOrder.map((option) => (
                  <p key={option} className={`rounded-lg px-3 py-2 text-sm ${
                    option === item.correct_option
                      ? 'bg-emerald-50 font-medium text-emerald-900'
                      : option === item.selected_option
                        ? 'bg-red-50 text-red-800'
                        : 'text-slate-600'
                  }`}>
                    <span className="font-semibold">{option}.</span> {item.options[option]}
                    {option === item.correct_option && <span className="ml-2 text-xs">Correct answer</span>}
                    {option === item.selected_option && !item.is_correct && <span className="ml-2 text-xs">Your answer</span>}
                  </p>
                ))}
                {!item.selected_option && <p className="text-xs text-slate-500">No answer selected.</p>}
                {item.explanation && (
                  <div className="rounded-lg border border-indigo-100 bg-indigo-50/60 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Explanation</p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-700">{item.explanation}</p>
                  </div>
                )}
              </div>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}

function ResultStat({ label, value, color = 'text-slate-900' }: { label: string; value: string | number; color?: string }) {
  return (
    <Card className="p-4">
      <p className={`text-xl font-bold ${color}`}>{value}</p>
      <p className="mt-1 text-xs text-slate-500">{label}</p>
    </Card>
  );
}
