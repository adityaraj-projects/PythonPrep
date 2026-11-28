import { requireSupabase } from '../../lib/supabase';
import type { AnswerOption } from '../practice/types';

export interface NptelAssignment {
  id: string;
  week_id: string;
  week_number: number;
  week_title: string;
  title: string;
  question_count: number;
}

export interface NptelAssignmentQuestion {
  id: string;
  question_number: number;
  question_type: 'single' | 'multiple';
  question_text: string;
  options: Record<AnswerOption, string>;
}

export interface StartedNptelAssignment {
  session_id: string;
  assignment_id: string;
  title: string;
  week_number: number;
  started_at: string;
  questions: NptelAssignmentQuestion[];
}

export interface NptelAnswerFeedback {
  is_correct: boolean;
  correct_options: AnswerOption[];
  explanation: string;
}

export interface NptelAssignmentReview extends NptelAssignmentQuestion {
  selected_options: AnswerOption[];
  correct_options: AnswerOption[];
  is_correct: boolean;
  explanation: string;
  source_page: number;
}

export interface NptelAssignmentResult {
  attempt_id?: string;
  assignment_id: string;
  total_questions: number;
  correct_answers: number;
  incorrect_answers: number;
  unanswered_questions: number;
  score: number;
  accuracy: number;
  time_taken_seconds: number;
  completed_at: string;
  review: NptelAssignmentReview[];
}

const optionOrder: AnswerOption[] = ['A', 'B', 'C', 'D'];
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export async function fetchNptelAssignments(): Promise<NptelAssignment[]> {
  const { data, error } = await requireSupabase().rpc('get_nptel_assignment_catalog');
  if (error) throw error;
  if (!Array.isArray(data)) throw new Error('The server returned an invalid assignment catalog.');
  return data as NptelAssignment[];
}

export async function startNptelAssignment(assignmentId: string): Promise<StartedNptelAssignment> {
  const { data, error } = await requireSupabase().rpc('start_nptel_assignment', { p_assignment_id: assignmentId });
  if (error) throw error;
  if (!isRecord(data) || typeof data.session_id !== 'string' || typeof data.assignment_id !== 'string'
    || typeof data.title !== 'string' || typeof data.week_number !== 'number'
    || typeof data.started_at !== 'string' || !Array.isArray(data.questions)) {
    throw new Error('The server returned an invalid assignment session.');
  }
  const questions = data.questions.map((row): NptelAssignmentQuestion => {
    const options = isRecord(row) ? row.options : null;
    if (!isRecord(row) || typeof row.id !== 'string' || typeof row.question_number !== 'number'
      || !['single', 'multiple'].includes(String(row.question_type)) || typeof row.question_text !== 'string'
      || !isRecord(options) || !optionOrder.every((option) => typeof options[option] === 'string')) {
      throw new Error('The server returned an invalid assignment question.');
    }
    return {
      id: row.id,
      question_number: row.question_number,
      question_type: row.question_type as NptelAssignmentQuestion['question_type'],
      question_text: row.question_text,
      options: Object.fromEntries(optionOrder.map((option) => [option, options[option]])) as Record<AnswerOption, string>,
    };
  });
  if (!questions.length) throw new Error('This assignment has no published questions.');
  return {
    session_id: data.session_id,
    assignment_id: data.assignment_id,
    title: data.title,
    week_number: data.week_number,
    started_at: data.started_at,
    questions,
  };
}

export async function checkNptelAssignmentAnswer(
  sessionId: string,
  questionId: string,
  selectedOptions: AnswerOption[],
): Promise<NptelAnswerFeedback> {
  const { data, error } = await requireSupabase().rpc('check_nptel_assignment_answer', {
    p_session_id: sessionId,
    p_question_id: questionId,
    p_selected_options: selectedOptions,
  });
  if (error) throw error;
  if (!isRecord(data) || typeof data.is_correct !== 'boolean' || !Array.isArray(data.correct_options)
    || !data.correct_options.every((option) => optionOrder.includes(option as AnswerOption))
    || typeof data.explanation !== 'string') throw new Error('The server returned invalid answer feedback.');
  return { is_correct: data.is_correct, correct_options: data.correct_options as AnswerOption[], explanation: data.explanation };
}

export async function submitNptelAssignment(sessionId: string): Promise<NptelAssignmentResult> {
  const { data, error } = await requireSupabase().rpc('submit_nptel_assignment', { p_session_id: sessionId });
  if (error) throw error;
  if (!isRecord(data) || typeof data.assignment_id !== 'string' || !Array.isArray(data.review)
    || typeof data.total_questions !== 'number' || typeof data.correct_answers !== 'number'
    || typeof data.incorrect_answers !== 'number' || typeof data.unanswered_questions !== 'number'
    || typeof data.score !== 'number' || typeof data.accuracy !== 'number'
    || typeof data.time_taken_seconds !== 'number' || typeof data.completed_at !== 'string') {
    throw new Error('The server returned an invalid assignment result.');
  }
  return data as unknown as NptelAssignmentResult;
}

export async function adminImportNptelAssignments(banks: unknown[]) {
  const { data, error } = await requireSupabase().rpc('admin_import_nptel_assignments', { p_banks: banks });
  if (error) throw error;
  if (!isRecord(data) || typeof data.imported_weeks !== 'number' || typeof data.already_present_weeks !== 'number') {
    throw new Error('The server returned an invalid assignment import result.');
  }
  return data as { imported_weeks: number; already_present_weeks: number; total_weeks: number };
}

export async function fetchAdminNptelAssignments() {
  const { data, error } = await requireSupabase().from('nptel_assignments')
    .select('id,week_id,title,source_file_name,question_count,is_published,updated_at')
    .order('updated_at', { ascending: false });
  if (error) throw error;
  const rows = data ?? [];
  const weekIds = [...new Set(rows.map((row) => row.week_id))];
  if (!weekIds.length) return [];
  const { data: weeks, error: weekError } = await requireSupabase().from('weeks')
    .select('id,week_number,title').in('id', weekIds);
  if (weekError) throw weekError;
  const weekById = new Map((weeks ?? []).map((week) => [week.id, week]));
  return rows.map((row) => ({ ...row, week: weekById.get(row.week_id) ?? null }));
}

export async function setNptelAssignmentPublished(assignmentId: string, published: boolean) {
  const { error } = await requireSupabase().from('nptel_assignments')
    .update({ is_published: published }).eq('id', assignmentId);
  if (error) throw error;
}
