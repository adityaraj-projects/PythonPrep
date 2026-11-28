// Runtime validation coverage for quiz answer state, navigation, review flags, and timer behavior.
import { describe, expect, it } from 'vitest';
import {
  countAnsweredQuestions,
  formatDuration,
  getRemainingSeconds,
  nextQuestionIndex,
  toggleQuestionReview,
} from './quizUtils';

const questions = [{ id: 'q-1' }, { id: 'q-2' }, { id: 'q-3' }];

describe('quiz answer state', () => {
  it('counts selected answers without exposing or calculating correctness', () => {
    expect(countAnsweredQuestions(questions, {})).toBe(0);
    expect(countAnsweredQuestions(questions, { 'q-1': 'B', 'q-3': 'D' })).toBe(2);
    expect(countAnsweredQuestions(questions, { 'q-1': 'C' })).toBe(1);
  });

  it('keeps previous and next navigation within the question range', () => {
    expect(nextQuestionIndex(0, 3, -1)).toBe(0);
    expect(nextQuestionIndex(1, 3, 1)).toBe(2);
    expect(nextQuestionIndex(2, 3, 1)).toBe(2);
  });

  it('toggles review flags without mutating the previous set', () => {
    const marked = new Set(['q-1']);
    const next = toggleQuestionReview(marked, 'q-2');
    expect([...marked]).toEqual(['q-1']);
    expect([...next]).toEqual(['q-1', 'q-2']);
    expect([...toggleQuestionReview(next, 'q-1')]).toEqual(['q-2']);
  });
});

describe('quiz timer', () => {
  it('counts down to zero from the server-issued start time', () => {
    const startedAt = '2026-01-01T00:00:00.000Z';
    const start = Date.parse(startedAt);
    expect(getRemainingSeconds(startedAt, 10, start)).toBe(10);
    expect(getRemainingSeconds(startedAt, 10, start + 9_001)).toBe(1);
    expect(getRemainingSeconds(startedAt, 10, start + 10_001)).toBe(0);
  });

  it('formats elapsed seconds as minutes and seconds', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(65)).toBe('01:05');
    expect(formatDuration(3600)).toBe('60:00');
  });
});
