import { requireSupabase } from '../../lib/supabase';
import type {
  LearningActivity,
  LearningMaterial,
  LearningTopic,
  LearningWeek,
  StudentLearningData,
  TopicProgress,
} from './types';
import {
  queueTopicProgress,
  readOfflineMaterial,
  readPublicLearningSnapshot,
  readQueuedTopicProgress,
  removeOfflineMaterial,
  removeQueuedTopicProgress,
  savePublicLearningSnapshot,
  shouldApplyQueuedProgress,
} from '../offline/offlineStore';

function throwOnError(error: { message: string } | null, label: string): void {
  if (error) throw new Error(`${label}: ${error.message}`);
}

export async function fetchStudentLearningData(userId: string | null): Promise<StudentLearningData> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const snapshot = await readPublicLearningSnapshot();
    if (!snapshot) throw new Error('You are offline and no recently viewed public course content is available on this device.');
    const queuedProgress = userId ? await readQueuedTopicProgress(userId) : [];
    return {
      ...snapshot,
      progress: queuedProgress.map((item) => ({
        week_id: item.weekId,
        topic_id: item.topicId,
        is_completed: item.isCompleted,
        completed_at: item.isCompleted ? new Date(item.updatedAt).toISOString() : null,
      })),
      bookmarkedMaterialIds: [],
      activity: [],
    };
  }

  const client = requireSupabase();
  const [weekResult, topicResult, materialResult] = await Promise.all([
    client.from('weeks')
      .select('id, week_number, title, description, display_order')
      .eq('is_published', true)
      .order('display_order')
      .order('week_number'),
    client.from('topics')
      .select('id, week_id, title, description, display_order')
      .order('display_order'),
    client.from('materials')
      .select('id, week_id, topic_id, title, description, file_name, file_type, file_url, storage_path, created_at, updated_at')
      .eq('is_published', true)
      .order('created_at', { ascending: false }),
  ]);
  throwOnError(weekResult.error, 'Unable to load published weeks');
  throwOnError(topicResult.error, 'Unable to load published topics');
  throwOnError(materialResult.error, 'Unable to load published materials');

  const weeks = (weekResult.data ?? []) as LearningWeek[];
  const weekIds = new Set(weeks.map((week) => week.id));
  const topics = ((topicResult.data ?? []) as LearningTopic[]).filter((topic) => weekIds.has(topic.week_id));
  const materials = ((materialResult.data ?? []) as LearningMaterial[]).filter((material) => weekIds.has(material.week_id));
  try {
    await savePublicLearningSnapshot({ weeks, topics, materials });
  } catch (reason) {
    console.warn('Unable to save public course content for offline use:', reason);
  }

  let progress: TopicProgress[] = [];
  let bookmarkedMaterialIds: string[] = [];
  let activity: LearningActivity[] = [];
  if (userId) {
    const [progressResult, bookmarkResult, activityResult] = await Promise.all([
      client.from('student_topic_progress')
        .select('week_id, topic_id, is_completed, completed_at')
        .eq('user_id', userId),
      client.from('student_material_bookmarks')
        .select('material_id')
        .eq('user_id', userId),
      client.from('student_learning_activity')
        .select('id, week_id, topic_id, material_id, accessed_at')
        .eq('user_id', userId)
        .order('accessed_at', { ascending: false })
        .limit(20),
    ]);
    throwOnError(progressResult.error, 'Unable to load your topic progress');
    throwOnError(bookmarkResult.error, 'Unable to load your bookmarks');
    throwOnError(activityResult.error, 'Unable to load your learning activity');
    progress = (progressResult.data ?? []) as TopicProgress[];
    const publishedMaterialIds = new Set(materials.map((material) => material.id));
    bookmarkedMaterialIds = (bookmarkResult.data ?? [])
      .map((item) => item.material_id as string)
      .filter((materialId) => publishedMaterialIds.has(materialId));
    activity = (activityResult.data ?? []) as LearningActivity[];
  }

  return { weeks, topics, materials, progress, bookmarkedMaterialIds, activity };
}

export async function setTopicCompleted(
  userId: string,
  weekId: string,
  topicId: string,
  isCompleted: boolean,
): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await queueTopicProgress({ userId, weekId, topicId, isCompleted });
    return;
  }
  const { error } = await requireSupabase().from('student_topic_progress').upsert({
    user_id: userId,
    week_id: weekId,
    topic_id: topicId,
    is_completed: isCompleted,
  }, { onConflict: 'user_id,topic_id' });
  throwOnError(error, 'Unable to save topic progress');
}

export async function syncQueuedTopicProgress(userId: string): Promise<number> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 0;
  const queue = await readQueuedTopicProgress(userId);
  const client = requireSupabase();
  let synced = 0;
  for (const progress of queue) {
    const { data: current, error: readError } = await client.from('student_topic_progress')
      .select('updated_at')
      .eq('user_id', userId)
      .eq('topic_id', progress.topicId)
      .maybeSingle();
    if (readError) throw new Error(`Unable to check topic progress before sync: ${readError.message}`);
    if (current && !shouldApplyQueuedProgress(progress.updatedAt, current.updated_at)) {
      await removeQueuedTopicProgress(progress.id);
      synced += 1;
      continue;
    }
    const { error } = await client.from('student_topic_progress').upsert({
      user_id: userId,
      week_id: progress.weekId,
      topic_id: progress.topicId,
      is_completed: progress.isCompleted,
    }, { onConflict: 'user_id,topic_id' });
    if (error) throw new Error(`Unable to sync topic progress: ${error.message}`);
    await removeQueuedTopicProgress(progress.id);
    synced += 1;
  }
  return synced;
}

export async function addMaterialBookmark(userId: string, materialId: string): Promise<void> {
  const { error } = await requireSupabase().from('student_material_bookmarks').upsert({
    user_id: userId,
    material_id: materialId,
  }, { onConflict: 'user_id,material_id', ignoreDuplicates: true });
  throwOnError(error, 'Unable to bookmark this material');
}

export async function removeMaterialBookmark(userId: string, materialId: string): Promise<void> {
  const { error } = await requireSupabase().from('student_material_bookmarks')
    .delete()
    .eq('user_id', userId)
    .eq('material_id', materialId);
  throwOnError(error, 'Unable to remove this bookmark');
}

export async function recordLearningActivity(
  userId: string,
  weekId: string,
  topicId: string | null = null,
  materialId: string | null = null,
): Promise<void> {
  const { error } = await requireSupabase().from('student_learning_activity').upsert({
    user_id: userId,
    week_id: weekId,
    topic_id: topicId,
    material_id: materialId,
  }, { onConflict: 'user_id,activity_key' });
  throwOnError(error, 'Unable to record learning activity');
}

export async function fetchPublishedMaterial(materialId: string): Promise<{
  material: LearningMaterial;
  week: LearningWeek;
  topic: LearningTopic | null;
  signedUrl: string | null;
  downloadUrl: string | null;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const cached = await readOfflineMaterial(materialId);
    if (!cached) throw new Error('This material is unavailable offline. Connect to the internet to open it.');
    const offlineUrl = URL.createObjectURL(cached.blob);
    return {
      material: cached.material,
      week: cached.week,
      topic: cached.topic,
      signedUrl: offlineUrl,
      downloadUrl: offlineUrl,
    };
  }

  const client = requireSupabase();
  const { data: rawMaterial, error: materialError } = await client.from('materials')
    .select('id, week_id, topic_id, title, description, file_name, file_type, file_url, storage_path, updated_at')
    .eq('id', materialId)
    .eq('is_published', true)
    .maybeSingle();
  throwOnError(materialError, 'Unable to load published material');
  if (!rawMaterial) {
    if ('indexedDB' in globalThis) {
      try {
        await removeOfflineMaterial(materialId);
      } catch (reason) {
        console.warn('Unable to remove a stale offline material copy:', reason);
      }
    }
    throw new Error('This material is unavailable or has not been published.');
  }
  const material = rawMaterial as LearningMaterial;
  if ('indexedDB' in globalThis) {
    try {
      const cachedMaterial = await readOfflineMaterial(materialId);
      if (cachedMaterial && cachedMaterial.material.updated_at !== material.updated_at) {
        await removeOfflineMaterial(materialId);
      }
    } catch (reason) {
      console.warn('Unable to check the saved offline material version:', reason);
    }
  }

  const [weekResult, topicResult] = await Promise.all([
    client.from('weeks')
      .select('id, week_number, title, description, display_order')
      .eq('id', material.week_id)
      .eq('is_published', true)
      .maybeSingle(),
    material.topic_id
      ? client.from('topics').select('id, week_id, title, description, display_order').eq('id', material.topic_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  throwOnError(weekResult.error, 'Unable to load the material week');
  throwOnError(topicResult.error, 'Unable to load the material topic');
  if (!weekResult.data) {
    if ('indexedDB' in globalThis) {
      try {
        await removeOfflineMaterial(materialId);
      } catch (reason) {
        console.warn('Unable to remove a material from an unpublished week:', reason);
      }
    }
    throw new Error('This material is unavailable because its week is not published.');
  }

  let signedUrl: string | null = null;
  let downloadUrl: string | null = null;
  if (material.storage_path) {
    const storage = client.storage.from('dataprep-materials');
    const [previewResult, downloadResult] = await Promise.all([
      storage.createSignedUrl(material.storage_path, 300),
      storage.createSignedUrl(material.storage_path, 300, { download: material.file_name ?? material.title }),
    ]);
    throwOnError(previewResult.error, 'Unable to create a secure material preview link');
    throwOnError(downloadResult.error, 'Unable to create a secure material download link');
    if (!previewResult.data || !downloadResult.data) {
      throw new Error('Unable to create secure material links: Supabase returned no signed URL.');
    }
    signedUrl = previewResult.data.signedUrl;
    downloadUrl = downloadResult.data.signedUrl;
  } else if (material.file_url?.startsWith('https://')) {
    signedUrl = material.file_url;
    downloadUrl = material.file_url;
  }
  return {
    material,
    week: weekResult.data as LearningWeek,
    topic: (topicResult.data as LearningTopic | null) ?? null,
    signedUrl,
    downloadUrl,
  };
}

export async function fetchBookmarkedMaterials(userId: string): Promise<LearningMaterial[]> {
  const { data, error } = await requireSupabase().from('student_material_bookmarks')
    .select('material_id, materials!inner(id, week_id, topic_id, title, description, file_name, file_type, file_url, storage_path, updated_at)')
    .eq('user_id', userId)
    .eq('materials.is_published', true);
  throwOnError(error, 'Unable to load bookmarked materials');
  return (data ?? []).map((row) => row.materials as unknown as LearningMaterial);
}

export async function fetchMaterialBookmarkStatus(userId: string, materialId: string): Promise<boolean> {
  const { data, error } = await requireSupabase().from('student_material_bookmarks')
    .select('material_id')
    .eq('user_id', userId)
    .eq('material_id', materialId)
    .maybeSingle();
  throwOnError(error, 'Unable to load bookmark status');
  return Boolean(data);
}
