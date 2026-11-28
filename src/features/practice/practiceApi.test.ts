// Runtime validation coverage for safe Supabase quiz loading and server-scored submissions.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('../../lib/supabase', () => ({
  requireSupabase: () => ({ rpc }),
}));

import {
  fetchPracticeCatalog,
  savePracticeAnswers,
  startPracticeQuiz,
  submitPracticeQuiz,
} from './practiceApi';

const safeQuestion = {
  id: 'question-1',
  week_id: 'week-1',
  topic_id: 'topic-1',
  question_text: 'Test fixture question',
  options: { A: 'First', B: 'Second', C: 'Third', D: 'Fourth' },
  difficulty: 'easy',
};

beforeEach(() => {
  rpc.mockReset();
});

describe('Supabase practice catalog', () => {
  it('returns published catalog counts from the database response', async () => {
    const catalog = {
      total_questions: 1,
      difficulty_counts: { easy: 1, medium: 0, hard: 0 },
      weeks: [{
        id: 'week-1',
        week_number: 1,
        title: 'Test week',
        question_count: 1,
        difficulty_counts: { easy: 1, medium: 0, hard: 0 },
        topics: [{
          id: 'topic-1',
          title: 'Test topic',
          question_count: 1,
          difficulty_counts: { easy: 1, medium: 0, hard: 0 },
        }],
      }],
    };
    rpc.mockResolvedValue({ data: catalog, error: null });

    await expect(fetchPracticeCatalog()).resolves.toEqual(catalog);
    expect(rpc).toHaveBeenCalledWith('get_practice_catalog');
  });
});

describe('Supabase quiz session', () => {
  it('checkpoints timed quiz answers through the database RPC', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const answers = { 'question-1': 'C' };

    await expect(savePracticeAnswers('session-1', answers)).resolves.toBeUndefined();
    expect(rpc).toHaveBeenCalledWith('save_practice_answers', {
      p_session_id: 'session-1',
      p_answers: answers,
    });
  });

  it('sends week, topic, difficulty, and count filters to the server and receives answer-safe questions', async () => {
    const started = {
      session_id: 'session-1',
      quiz_type: 'topic',
      started_at: '2026-01-01T00:00:00.000Z',
      time_limit_seconds: null,
      questions: [safeQuestion],
    };
    rpc.mockResolvedValue({ data: started, error: null });

    const quiz = await startPracticeQuiz({
      quizType: 'topic',
      questionCount: 7,
      weekId: 'week-1',
      topicId: 'topic-1',
      difficulty: 'easy',
    });

    expect(rpc).toHaveBeenCalledWith('start_practice_quiz', {
      p_quiz_type: 'topic',
      p_question_count: 7,
      p_week_id: 'week-1',
      p_topic_id: 'topic-1',
      p_difficulty: 'easy',
      p_time_limit_seconds: null,
    });
    expect(quiz.questions).toHaveLength(1);
    expect(quiz.questions[0].id).toBe('question-1');
    expect(quiz.questions[0]).not.toHaveProperty('correct_option');
    expect(quiz.questions[0]).not.toHaveProperty('explanation');
  });

  it('passes answers to the scoring RPC and uses its result without calculating a client score', async () => {
    const serverResult = {
      attempt_id: 'attempt-1',
      quiz_type: 'random',
      total_questions: 1,
      correct_answers: 1,
      incorrect_answers: 0,
      unanswered_questions: 0,
      score: 100,
      accuracy: 100,
      time_taken_seconds: 18,
      completed_at: '2026-01-01T00:00:18.000Z',
      review: [{
        question_id: 'question-1',
        question_text: 'Test fixture question',
        options: safeQuestion.options,
        selected_option: 'B',
        correct_option: 'B',
        is_correct: true,
        explanation: 'Server-provided test explanation.',
        difficulty: 'easy',
      }],
    };
    rpc.mockResolvedValue({ data: serverResult, error: null });

    await expect(submitPracticeQuiz('session-1', { 'question-1': 'B' })).resolves.toEqual(serverResult);
    expect(rpc).toHaveBeenCalledWith('submit_practice_quiz', {
      p_session_id: 'session-1',
      p_answers: { 'question-1': 'B' },
    });
  });

  it('rejects malformed question records rather than silently accepting them', async () => {
    rpc.mockResolvedValue({
      data: {
        session_id: 'session-1',
        quiz_type: 'random',
        started_at: '2026-01-01T00:00:00.000Z',
        time_limit_seconds: null,
        questions: [{ ...safeQuestion, options: { A: 'Only one option' } }],
      },
      error: null,
    });

    await expect(startPracticeQuiz({ quizType: 'random', questionCount: 1 }))
      .rejects.toThrow('The server returned invalid answer options.');
  });
});
