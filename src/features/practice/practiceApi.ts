import { requireSupabase } from '../../lib/supabase';
import type {
  Difficulty,
  PracticeCatalog,
  QuizAttemptSummary,
  CheckedAnswer,
  QuizResult,
  QuizType,
  StartQuizOptions,
  StartedQuiz,
} from './types';

interface QuizAttemptRow {
  id: string;
  quiz_type: QuizType;
  total_questions: number;
  correct_answers: number;
  score: number;
  time_taken_seconds: number;
  completed_at: string;
  review_data: QuizResult['review'];
  week_breakdown?: QuizResult['week_breakdown'];
  topic_breakdown?: QuizResult['topic_breakdown'];
}

const difficulties: Difficulty[] = ['easy', 'medium', 'hard'];
const quizTypes: QuizType[] = ['week', 'topic', 'random', 'mock', 'course'];
const answerOptions = ['A', 'B', 'C', 'D'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asStartedQuiz(value: unknown): StartedQuiz {
  if (!isRecord(value) || typeof value.session_id !== 'string'
    || !quizTypes.includes(value.quiz_type as QuizType)
    || typeof value.started_at !== 'string'
    || !Array.isArray(value.questions)) {
    throw new Error('The server returned an invalid quiz session.');
  }

  const questions = value.questions.map((question): StartedQuiz['questions'][number] => {
    if (!isRecord(question) || typeof question.id !== 'string'
      || typeof question.week_id !== 'string'
      || (question.topic_id !== null && typeof question.topic_id !== 'string')
      || typeof question.question_text !== 'string'
      || !difficulties.includes(question.difficulty as Difficulty)) {
      throw new Error('The server returned an invalid question.');
    }
    const options = question.options;
    if (!isRecord(options) || !answerOptions.every((option) => typeof options[option] === 'string')) {
      throw new Error('The server returned invalid answer options.');
    }

    return {
      id: question.id,
      week_id: question.week_id,
      topic_id: question.topic_id,
      question_text: question.question_text,
      options: {
        A: options.A as string,
        B: options.B as string,
        C: options.C as string,
        D: options.D as string,
      },
      difficulty: question.difficulty as Difficulty,
    };
  });

  if (questions.length === 0) throw new Error('No published questions match these filters.');
  return {
    session_id: value.session_id,
    quiz_type: value.quiz_type as QuizType,
    started_at: value.started_at,
    time_limit_seconds: typeof value.time_limit_seconds === 'number' ? value.time_limit_seconds : null,
    questions,
  };
}

function asQuizResult(value: unknown): QuizResult {
  if (!isRecord(value) || !quizTypes.includes(value.quiz_type as QuizType)
    || !Array.isArray(value.review) || typeof value.total_questions !== 'number'
    || typeof value.correct_answers !== 'number' || typeof value.incorrect_answers !== 'number'
    || typeof value.unanswered_questions !== 'number' || typeof value.score !== 'number'
    || typeof value.accuracy !== 'number' || typeof value.time_taken_seconds !== 'number'
    || typeof value.completed_at !== 'string') {
    throw new Error('The server returned an invalid quiz result.');
  }
  return value as unknown as QuizResult;
}

function resultFromAttempt(row: QuizAttemptRow, attemptId: string): QuizAttemptSummary {
  return {
    attempt_id: attemptId,
    quiz_type: row.quiz_type,
    total_questions: row.total_questions,
    correct_answers: row.correct_answers,
    incorrect_answers: row.review_data.length === row.total_questions
      ? row.review_data.filter((review) => review.selected_option !== null && !review.is_correct).length
      : row.total_questions - row.correct_answers,
    unanswered_questions: row.review_data.length === row.total_questions
      ? row.review_data.filter((review) => review.selected_option === null).length
      : 0,
    score: Number(row.score),
    accuracy: (() => {
      const answered = row.review_data.length === row.total_questions
        ? row.review_data.filter((review) => review.selected_option !== null).length
        : row.total_questions;
      return answered > 0 ? Math.round((row.correct_answers / answered) * 10000) / 100 : 0;
    })(),
    time_taken_seconds: row.time_taken_seconds,
    completed_at: row.completed_at,
    review: row.review_data,
    week_breakdown: row.week_breakdown ?? [],
    topic_breakdown: row.topic_breakdown ?? [],
  };
}

export async function fetchPracticeCatalog() {
  const { data, error } = await requireSupabase().rpc('get_practice_catalog');
  if (error) throw error;
  if (!isRecord(data) || typeof data.total_questions !== 'number'
    || !isRecord(data.difficulty_counts) || !Array.isArray(data.weeks)) {
    throw new Error('The server returned an invalid practice catalog.');
  }
  return data as unknown as PracticeCatalog;
}

export async function startPracticeQuiz(options: StartQuizOptions): Promise<StartedQuiz> {
  const { data, error } = await requireSupabase().rpc('start_practice_quiz', {
    p_quiz_type: options.quizType,
    p_question_count: options.questionCount,
    p_week_id: options.weekId ?? null,
    p_topic_id: options.topicId ?? null,
    p_difficulty: options.difficulty ?? null,
    p_time_limit_seconds: options.timeLimitSeconds ?? null,
  });
  if (error) throw error;
  return asStartedQuiz(data);
}

export async function checkPracticeAnswer(
  sessionId: string,
  questionId: string,
  selectedOption: string,
): Promise<CheckedAnswer> {
  const { data, error } = await requireSupabase().rpc('check_practice_answer', {
    p_session_id: sessionId,
    p_question_id: questionId,
    p_selected_option: selectedOption,
  });
  if (error) throw error;
  if (!isRecord(data) || typeof data.is_correct !== 'boolean'
    || !answerOptions.includes(data.correct_option as (typeof answerOptions)[number])
    || typeof data.explanation !== 'string') {
    throw new Error('The server returned invalid answer feedback.');
  }
  return {
    is_correct: data.is_correct,
    correct_option: data.correct_option as CheckedAnswer['correct_option'],
    explanation: data.explanation,
  };
}

export async function submitPracticeQuiz(sessionId: string, answers: Record<string, string>) {
  const { data, error } = await requireSupabase().rpc('submit_practice_quiz', {
    p_session_id: sessionId,
    p_answers: answers,
  });
  if (error) throw error;
  return asQuizResult(data);
}

export async function savePracticeAnswers(sessionId: string, answers: Record<string, string>): Promise<void> {
  const { error } = await requireSupabase().rpc('save_practice_answers', {
    p_session_id: sessionId,
    p_answers: answers,
  });
  if (error) throw error;
}

export async function fetchQuizHistory(): Promise<QuizAttemptSummary[]> {
  const { data, error } = await requireSupabase()
    .from('quiz_attempts')
    .select('id, quiz_type, total_questions, correct_answers, score, time_taken_seconds, completed_at, review_data, week_breakdown, topic_breakdown')
    .order('completed_at', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as QuizAttemptRow[]).map((row) => resultFromAttempt(row, row.id));
}

export async function fetchQuizAttempt(attemptId: string): Promise<QuizAttemptSummary> {
  const { data, error } = await requireSupabase()
    .from('quiz_attempts')
    .select('id, quiz_type, total_questions, correct_answers, score, time_taken_seconds, completed_at, review_data, week_breakdown, topic_breakdown')
    .eq('id', attemptId)
    .single();
  if (error) throw error;
  const row = data as QuizAttemptRow;
  return resultFromAttempt(row, row.id);
}
