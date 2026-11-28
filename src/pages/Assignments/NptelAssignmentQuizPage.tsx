import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Circle, LoaderCircle, X } from 'lucide-react';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import {
  checkNptelAssignmentAnswer,
  startNptelAssignment,
  submitNptelAssignment,
} from '../../features/assignments/assignmentApi';
import type {
  NptelAnswerFeedback,
  NptelAssignmentResult,
  StartedNptelAssignment,
} from '../../features/assignments/assignmentApi';
import type { AnswerOption } from '../../features/practice/types';

type Phase = 'loading' | 'quiz' | 'submitting' | 'result' | 'error';
const letters: AnswerOption[] = ['A', 'B', 'C', 'D'];

export function NptelAssignmentQuizPage() {
  const { assignmentId = '' } = useParams();
  const [assignment, setAssignment] = useState<StartedNptelAssignment | null>(null);
  const [result, setResult] = useState<NptelAssignmentResult | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState('');
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, AnswerOption[]>>({});
  const [feedback, setFeedback] = useState<Record<string, NptelAnswerFeedback>>({});
  const [checking, setChecking] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const launchRef = useRef<{ id: string; promise: Promise<StartedNptelAssignment> } | null>(null);

  useEffect(() => {
    let active = true;
    setPhase('loading');
    setError('');
    if (!launchRef.current || launchRef.current.id !== assignmentId) {
      launchRef.current = { id: assignmentId, promise: startNptelAssignment(assignmentId) };
    }
    void launchRef.current.promise.then((started) => {
      if (!active) return;
      setAssignment(started);
      setAnswers({});
      setFeedback({});
      setIndex(0);
      setPhase('quiz');
    }).catch((reason: unknown) => {
      if (!active) return;
      setError(reason instanceof Error ? reason.message : 'Unable to start this assignment.');
      setPhase('error');
    });
    return () => { active = false; };
  }, [assignmentId]);

  const question = assignment?.questions[index];
  const checked = question ? feedback[question.id] : undefined;
  const answeredCount = assignment?.questions.filter((item) => Boolean(answers[item.id]?.length)).length ?? 0;
  const progress = assignment ? (answeredCount / assignment.questions.length) * 100 : 0;

  function toggleOption(questionId: string, option: AnswerOption, multiple: boolean) {
    if (feedback[questionId]) return;
    setAnswers((current) => {
      const selected = current[questionId] ?? [];
      const next = multiple
        ? selected.includes(option) ? selected.filter((item) => item !== option) : [...selected, option].sort()
        : [option];
      return { ...current, [questionId]: next };
    });
  }

  async function finishAssignment() {
    if (!assignment || phase === 'submitting') return;
    setPhase('submitting');
    setError('');
    setConfirmFinish(false);
    try {
      const submitted = await submitNptelAssignment(assignment.session_id);
      setResult(submitted);
      setPhase('result');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to submit the assignment.');
      setPhase('quiz');
    }
  }

  async function checkOrContinue() {
    if (!assignment || !question || checking || phase !== 'quiz') return;
    if (checked) {
      if (index === assignment.questions.length - 1) await finishAssignment();
      else setIndex((current) => current + 1);
      return;
    }
    const selected = answers[question.id] ?? [];
    if (!selected.length) {
      if (index === assignment.questions.length - 1) setConfirmFinish(true);
      else setIndex((current) => current + 1);
      return;
    }
    setChecking(true);
    setError('');
    try {
      const checkedAnswer = await checkNptelAssignmentAnswer(assignment.session_id, question.id, selected);
      setFeedback((current) => ({ ...current, [question.id]: checkedAnswer }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to check this answer.');
    } finally {
      setChecking(false);
    }
  }

  if (phase === 'loading') return <div role="status" className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-slate-500"><LoaderCircle className="h-5 w-5 animate-spin" /> Loading assignment…</div>;
  if (phase === 'error') return <div className="mx-auto max-w-2xl px-4 py-8"><Link to="/nptel-assignments" className="mb-5 inline-flex items-center gap-2 text-sm text-slate-500"><ArrowLeft className="h-4 w-4" /> All assignments</Link><AuthMessage kind="error">{error}</AuthMessage></div>;
  if (phase === 'result' && result) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Assignment complete</p><h1 className="mt-1 text-2xl font-bold text-slate-900">Week {assignment?.week_number} results</h1><p className="mt-1 text-sm text-slate-500">{new Date(result.completed_at).toLocaleString()}</p></div>
          <div className="text-right"><p className="text-3xl font-bold text-indigo-700">{result.score}%</p><p className="text-xs text-slate-500">Score</p></div>
        </header>
        <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Assignment score summary">
          <ResultStat label="Total" value={result.total_questions} />
          <ResultStat label="Correct" value={result.correct_answers} />
          <ResultStat label="Incorrect" value={result.incorrect_answers} />
          <ResultStat label="Unanswered" value={result.unanswered_questions} />
        </section>
        <div className="mb-6 flex flex-wrap gap-2"><Link to="/nptel-assignments"><Button>Back to NPTEL Assignments</Button></Link></div>
        <h2 className="mb-3 text-lg font-semibold text-slate-900">Full answer review</h2>
        <div className="space-y-3">
          {result.review.map((item) => (
            <Card key={item.id} className="p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Question {item.question_number} · {item.question_type === 'multiple' ? 'Select all that apply' : 'Single answer'}</span><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.is_correct ? 'bg-emerald-50 text-emerald-800' : item.selected_options.length ? 'bg-red-50 text-red-800' : 'bg-slate-100 text-slate-600'}`}>{item.is_correct ? 'Correct' : item.selected_options.length ? 'Incorrect' : 'Unanswered'}</span></div>
              <p className="font-medium leading-relaxed text-slate-900">{item.question_text}</p>
              <div className="mt-3 space-y-2">
                {letters.map((letter) => {
                  const correct = item.correct_options.includes(letter);
                  const selected = item.selected_options.includes(letter);
                  return <div key={letter} className={`flex items-start gap-2 rounded-lg border p-2.5 text-sm ${correct ? 'border-emerald-200 bg-emerald-50 text-emerald-950' : selected ? 'border-red-200 bg-red-50 text-red-950' : 'border-slate-100 text-slate-600'}`}><span className="font-semibold">{letter}.</span><span>{item.options[letter]}</span>{correct && <Check className="ml-auto h-4 w-4 shrink-0 text-emerald-700" />}{selected && !correct && <X className="ml-auto h-4 w-4 shrink-0 text-red-700" />}</div>;
                })}
              </div>
              <p className="mt-3 text-sm text-slate-700"><strong>Correct answer{item.correct_options.length > 1 ? 's' : ''}:</strong> {item.correct_options.map((letter) => `${letter}. ${item.options[letter]}`).join('; ')}</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-600"><strong>Explanation:</strong> {item.explanation}</p>
            </Card>
          ))}
        </div>
      </main>
    );
  }
  if (!assignment || !question) return null;

  const selected = answers[question.id] ?? [];
  const unanswered = assignment.questions.length - answeredCount;
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div><Link to="/nptel-assignments" className="mb-2 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"><ArrowLeft className="h-3.5 w-3.5" /> All assignments</Link><h1 className="text-xl font-bold text-slate-900">Week {assignment.week_number} · {assignment.title}</h1><p className="text-sm text-slate-500">Question {index + 1} of {assignment.questions.length} · {answeredCount} answered</p></div>
        <span className="rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700">{question.question_type === 'multiple' ? 'Select all that apply' : 'Choose one answer'}</span>
      </header>
      <div
        className="mb-5 h-2 overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-label="Assignment questions answered"
        aria-valuemin={0}
        aria-valuemax={assignment.questions.length}
        aria-valuenow={answeredCount}
      >
        <div className="h-full rounded-full bg-indigo-600 transition-[width]" style={{ width: `${progress}%` }} />
      </div>
      {error && <div className="mb-4"><AuthMessage kind="error">{error}</AuthMessage></div>}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_250px]">
        <Card className="p-4 sm:p-6">
          <h2 className="mb-6 text-base font-semibold leading-relaxed text-slate-900 sm:text-lg">{question.question_text}</h2>
          <div role={question.question_type === 'multiple' ? 'group' : 'radiogroup'} aria-label="Answer options" className="space-y-3">
            {letters.map((letter) => {
              const isSelected = selected.includes(letter);
              const isCorrect = checked?.correct_options.includes(letter) ?? false;
              const style = checked
                ? isCorrect ? 'border-emerald-300 bg-emerald-50 text-emerald-950' : isSelected ? 'border-red-300 bg-red-50 text-red-950' : 'border-slate-200 bg-white text-slate-600'
                : isSelected ? 'border-indigo-500 bg-indigo-50 text-indigo-950 ring-1 ring-indigo-500' : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-200 hover:bg-slate-50';
              return <button key={letter} type="button" role={question.question_type === 'multiple' ? 'checkbox' : 'radio'} aria-checked={isSelected} disabled={Boolean(checked) || checking || phase !== 'quiz'} onClick={() => toggleOption(question.id, letter, question.question_type === 'multiple')} className={`flex min-h-12 w-full items-start gap-3 rounded-xl border p-3 text-left text-sm transition-colors disabled:cursor-not-allowed sm:p-4 ${style}`}><span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${checked && isCorrect ? 'border-emerald-600 bg-emerald-600 text-white' : checked && isSelected ? 'border-red-600 bg-red-600 text-white' : isSelected ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 text-slate-500'}`}>{checked && isCorrect ? <Check className="h-3.5 w-3.5" /> : checked && isSelected ? <X className="h-3.5 w-3.5" /> : isSelected ? <Check className="h-3.5 w-3.5" /> : letter}</span><span className="pt-0.5">{question.options[letter]}</span>{checked && isCorrect && <span className="ml-auto text-xs font-semibold">Correct option</span>}</button>;
            })}
          </div>
          {checked && <div role="status" aria-live="polite" className={`mt-5 rounded-xl border p-4 ${checked.is_correct ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'}`}><h3 className={`font-semibold ${checked.is_correct ? 'text-emerald-900' : 'text-red-900'}`}>{checked.is_correct ? 'Correct!' : 'Not quite — review the correct answer.'}</h3><p className="mt-1 text-sm text-slate-700"><strong>Correct answer{checked.correct_options.length > 1 ? 's' : ''}:</strong> {checked.correct_options.map((letter) => `${letter}. ${question.options[letter]}`).join('; ')}</p><p className="mt-2 text-sm leading-relaxed text-slate-700">{checked.explanation}</p></div>}
          <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4"><Button variant="secondary" disabled={index === 0 || checking || phase === 'submitting'} onClick={() => setIndex((current) => current - 1)}>Previous</Button><Button variant="secondary" disabled={checking || phase === 'submitting'} onClick={() => void checkOrContinue()}>{checking ? 'Checking answer…' : checked ? index === assignment.questions.length - 1 ? 'Finish assignment' : 'Next question' : selected.length ? 'Check answer' : index === assignment.questions.length - 1 ? 'Finish assignment' : 'Skip question'}</Button></div>
        </Card>
        <aside><Card className="p-4"><h2 className="mb-3 text-sm font-semibold text-slate-900">Question list</h2><div className="grid grid-cols-5 gap-2 sm:grid-cols-6 lg:grid-cols-5">{assignment.questions.map((item, itemIndex) => {const done = Boolean(feedback[item.id]);const hasAnswer = Boolean(answers[item.id]?.length);return <button key={item.id} type="button" aria-current={itemIndex === index ? 'step' : undefined} onClick={() => setIndex(itemIndex)} className={`relative flex h-10 w-10 items-center justify-center rounded-lg border text-sm font-semibold ${itemIndex === index ? 'border-indigo-600 bg-indigo-600 text-white' : done ? feedback[item.id].is_correct ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800' : hasAnswer ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-slate-200 bg-white text-slate-600'}`}>{itemIndex + 1}</button>;})}</div><div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500"><p className="flex items-center gap-2"><Circle className="h-3 w-3 fill-emerald-100 text-emerald-600" /> Answer checked</p><p className="flex items-center gap-2"><Circle className="h-3 w-3 text-amber-500" /> Answer selected</p><p className="mt-2">{unanswered} unanswered</p></div></Card></aside>
      </div>
      {confirmFinish && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" role="presentation" onMouseDown={(event) => {if(event.target===event.currentTarget)setConfirmFinish(false);}}><section role="dialog" aria-modal="true" aria-labelledby="assignment-submit-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"><h2 id="assignment-submit-title" className="text-lg font-bold text-slate-900">Finish this assignment?</h2><p className="mt-2 text-sm text-slate-600">{unanswered} question{unanswered===1?' is':'s are'} unanswered and will be shown as unanswered in your result.</p><div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => setConfirmFinish(false)}>Continue assignment</Button><Button onClick={() => void finishAssignment()}>Submit and see score</Button></div></section></div>}
    </div>
  );
}

function ResultStat({ label, value }: { label: string; value: number }) {
  return <Card className="p-4"><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold text-slate-900">{value}</p></Card>;
}
