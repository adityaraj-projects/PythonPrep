import { describe, expect, it } from 'vitest';
import { getAdjacentTopics, getAdjacentWeeks, getContinueActivity, getLearningSummary, getMaterialDocumentUrl, getWeekProgress } from './learningUtils';
import type { LearningActivity, LearningTopic, LearningWeek } from './types';

const weeks: LearningWeek[] = [
  { id: 'w1', week_number: 1, title: 'Week one', description: '', display_order: 1 },
  { id: 'w2', week_number: 2, title: 'Week two', description: '', display_order: 2 },
];
const topics: LearningTopic[] = [
  { id: 't1', week_id: 'w1', title: 'Topic one', description: '', display_order: 1 },
  { id: 't2', week_id: 'w1', title: 'Topic two', description: '', display_order: 2 },
  { id: 't3', week_id: 'w2', title: 'Topic three', description: '', display_order: 1 },
];

describe('learning navigation and progress calculations', () => {
  it('calculates topic, week, and course progress only from completed records', () => {
    const progress = [
      { week_id: 'w1', topic_id: 't1', is_completed: true, completed_at: '2026-11-10T00:00:00Z' },
      { week_id: 'w1', topic_id: 't2', is_completed: false, completed_at: null },
    ];
    expect(getWeekProgress('w1', topics, progress)).toBe(50);
    expect(getLearningSummary(weeks, topics, progress)).toEqual({
      totalTopics: 3,
      completedTopics: 1,
      completedWeeks: 0,
      overallProgress: 33,
    });
  });

  it('navigates between available topics without inventing a topic', () => {
    expect(getAdjacentTopics(topics, 't2')).toEqual({ previous: topics[0], next: topics[2] });
    expect(getAdjacentTopics(topics, 'missing')).toEqual({ previous: null, next: null });
    expect(getAdjacentWeeks(weeks, 'w1')).toEqual({ previous: null, next: weeks[1] });
    expect(getAdjacentWeeks(weeks, 'w2')).toEqual({ previous: weeks[0], next: null });
  });

  it('continues from the most recently accessed database activity', () => {
    const activity: LearningActivity[] = [
      { id: 'a1', week_id: 'w1', topic_id: 't1', material_id: null, accessed_at: '2026-11-09T10:00:00Z' },
      { id: 'a2', week_id: 'w2', topic_id: 't3', material_id: 'm1', accessed_at: '2026-11-10T10:00:00Z' },
    ];
    expect(getContinueActivity(activity)?.id).toBe('a2');
    expect(getContinueActivity([])).toBeNull();
  });

  it('uses the temporary signed PDF URL and refuses unsafe storage URL fallbacks', () => {
    expect(getMaterialDocumentUrl('https://signed.example/resource', 'storage://private/file.pdf'))
      .toBe('https://signed.example/resource');
    expect(getMaterialDocumentUrl(null, 'https://cdn.example/resource.pdf')).toBe('https://cdn.example/resource.pdf');
    expect(getMaterialDocumentUrl(null, 'storage://private/file.pdf')).toBeNull();
    expect(getMaterialDocumentUrl(null, 'http://untrusted.example/file.pdf')).toBeNull();
  });
});
