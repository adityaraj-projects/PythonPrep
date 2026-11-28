import type {
  LearningActivity,
  LearningSummary,
  LearningTopic,
  LearningWeek,
  StudentLearningData,
} from './types';

export function getLearningSummary(
  weeks: readonly LearningWeek[],
  topics: readonly LearningTopic[],
  progress: StudentLearningData['progress'],
): LearningSummary {
  const completedTopicIds = new Set(
    progress.filter((item) => item.is_completed).map((item) => item.topic_id),
  );
  const completedTopics = topics.filter((topic) => completedTopicIds.has(topic.id)).length;
  const completedWeeks = weeks.filter((week) => {
    const weekTopics = topics.filter((topic) => topic.week_id === week.id);
    return weekTopics.length > 0 && weekTopics.every((topic) => completedTopicIds.has(topic.id));
  }).length;

  return {
    totalTopics: topics.length,
    completedTopics,
    completedWeeks,
    overallProgress: topics.length ? Math.round((completedTopics / topics.length) * 100) : 0,
  };
}

export function getWeekProgress(
  weekId: string,
  topics: readonly LearningTopic[],
  progress: StudentLearningData['progress'],
): number {
  const weekTopics = topics.filter((topic) => topic.week_id === weekId);
  if (!weekTopics.length) return 0;
  const completed = new Set(progress.filter((item) => item.is_completed).map((item) => item.topic_id));
  return Math.round((weekTopics.filter((topic) => completed.has(topic.id)).length / weekTopics.length) * 100);
}

export function getContinueActivity(
  activity: readonly LearningActivity[],
): LearningActivity | null {
  return [...activity].sort((a, b) => Date.parse(b.accessed_at) - Date.parse(a.accessed_at))[0] ?? null;
}

export function getAdjacentTopics(
  topics: readonly LearningTopic[],
  currentTopicId: string,
): { previous: LearningTopic | null; next: LearningTopic | null } {
  const index = topics.findIndex((topic) => topic.id === currentTopicId);
  return {
    previous: index > 0 ? topics[index - 1] : null,
    next: index >= 0 && index < topics.length - 1 ? topics[index + 1] : null,
  };
}

export function getAdjacentWeeks(
  weeks: readonly LearningWeek[],
  currentWeekId: string,
): { previous: LearningWeek | null; next: LearningWeek | null } {
  const index = weeks.findIndex((week) => week.id === currentWeekId);
  return {
    previous: index > 0 ? weeks[index - 1] : null,
    next: index >= 0 && index < weeks.length - 1 ? weeks[index + 1] : null,
  };
}

export function getMaterialDocumentUrl(signedUrl: string | null, originalUrl?: string): string | null {
  if (signedUrl) return signedUrl;
  return originalUrl?.startsWith('https://') ? originalUrl : null;
}
