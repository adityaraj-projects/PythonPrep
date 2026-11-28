import type { AnswerOption, QuizQuestion } from './types';

export function countAnsweredQuestions(
  questions: readonly Pick<QuizQuestion, 'id'>[],
  answers: Readonly<Record<string, AnswerOption | undefined>>,
): number {
  return questions.reduce((count, question) => count + Number(Boolean(answers[question.id])), 0);
}

export function nextQuestionIndex(index: number, questionCount: number, direction: -1 | 1): number {
  return Math.max(0, Math.min(questionCount - 1, index + direction));
}

export function toggleQuestionReview(current: ReadonlySet<string>, questionId: string): Set<string> {
  const next = new Set(current);
  if (next.has(questionId)) next.delete(questionId);
  else next.add(questionId);
  return next;
}

export function getRemainingSeconds(startedAt: string, timeLimitSeconds: number, now = Date.now()): number {
  const deadline = Date.parse(startedAt) + timeLimitSeconds * 1000;
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
}
