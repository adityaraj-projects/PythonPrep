import { describe, expect, it } from 'vitest';
import { isOfflineCacheFresh, makeQueuedTopicProgress, shouldApplyQueuedProgress } from './offlineStore';

describe('offline learning data boundaries', () => {
  it('replaces queued completion changes by user and topic and records the latest value', () => {
    expect(makeQueuedTopicProgress({
      userId: 'student-1',
      weekId: 'week-1',
      topicId: 'topic-1',
      isCompleted: false,
    }, 1000)).toEqual({
      id: 'student-1:topic-1',
      userId: 'student-1',
      weekId: 'week-1',
      topicId: 'topic-1',
      isCompleted: false,
      updatedAt: 1000,
    });
    expect(makeQueuedTopicProgress({
      userId: 'student-1',
      weekId: 'week-1',
      topicId: 'topic-1',
      isCompleted: true,
    }, 2000).id).toBe('student-1:topic-1');
  });

  it('expires offline cache records and rejects future timestamps', () => {
    expect(isOfflineCacheFresh(1000, 1000, 1500)).toBe(true);
    expect(isOfflineCacheFresh(1000, 1000, 2000)).toBe(false);
    expect(isOfflineCacheFresh(2000, 1000, 1500)).toBe(false);
  });

  it('uses the newer remote value when an offline update is stale', () => {
    const queuedAt = Date.parse('2026-11-11T10:00:00Z');
    expect(shouldApplyQueuedProgress(queuedAt, '2026-11-11T09:59:59Z')).toBe(true);
    expect(shouldApplyQueuedProgress(queuedAt, '2026-11-11T10:00:01Z')).toBe(false);
    expect(shouldApplyQueuedProgress(queuedAt, null)).toBe(true);
  });
});
