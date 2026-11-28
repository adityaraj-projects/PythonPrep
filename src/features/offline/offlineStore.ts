import type { LearningMaterial, LearningTopic, LearningWeek } from '../learning/types';

const DATABASE_NAME = 'dataprep-offline';
const DATABASE_VERSION = 1;
const CONTENT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MATERIAL_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface PublicLearningSnapshot {
  weeks: LearningWeek[];
  topics: LearningTopic[];
  materials: LearningMaterial[];
  savedAt: number;
}

interface SnapshotRecord {
  key: 'published-learning';
  value: PublicLearningSnapshot;
}

export interface QueuedTopicProgress {
  id: string;
  userId: string;
  weekId: string;
  topicId: string;
  isCompleted: boolean;
  updatedAt: number;
}

export function makeQueuedTopicProgress(
  progress: Omit<QueuedTopicProgress, 'id' | 'updatedAt'>,
  now = Date.now(),
): QueuedTopicProgress {
  return {
    ...progress,
    id: `${progress.userId}:${progress.topicId}`,
    updatedAt: now,
  };
}

export function shouldApplyQueuedProgress(queuedUpdatedAt: number, remoteUpdatedAt: string | null): boolean {
  return remoteUpdatedAt === null || Date.parse(remoteUpdatedAt) <= queuedUpdatedAt;
}

interface OfflineMaterialRecord {
  id: string;
  material: LearningMaterial;
  week: LearningWeek;
  topic: LearningTopic | null;
  blob: Blob;
  savedAt: number;
  expiresAt: number;
}

function openDatabase(): Promise<IDBDatabase> {
  if (!('indexedDB' in globalThis)) return Promise.reject(new Error('Offline storage is not available in this browser.'));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      database.createObjectStore('snapshots', { keyPath: 'key' });
      database.createObjectStore('progressQueue', { keyPath: 'id' });
      database.createObjectStore('materials', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Unable to open offline storage.'));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Offline storage request failed.'));
  });
}

function isFresh(savedAt: number, ttlMs: number, now = Date.now()): boolean {
  return savedAt <= now && now - savedAt < ttlMs;
}

export async function savePublicLearningSnapshot(data: {
  weeks: LearningWeek[];
  topics: LearningTopic[];
  materials: LearningMaterial[];
}): Promise<void> {
  const database = await openDatabase();
  const snapshot: SnapshotRecord = {
    key: 'published-learning',
    value: {
      weeks: data.weeks,
      topics: data.topics,
      materials: data.materials.map((material) => ({ ...material, file_url: '', storage_path: null })),
      savedAt: Date.now(),
    },
  };
  await requestResult(database.transaction('snapshots', 'readwrite').objectStore('snapshots').put(snapshot));
  const cachedMaterials = await requestResult(database.transaction('materials').objectStore('materials').getAll()) as OfflineMaterialRecord[];
  database.close();
  const publishedMaterials = new Map(data.materials.map((material) => [material.id, material.updated_at]));
  await Promise.all(cachedMaterials
    .filter((record) => !publishedMaterials.has(record.id)
      || publishedMaterials.get(record.id) !== record.material.updated_at)
    .map((record) => removeOfflineMaterial(record.id)));
}

export async function readPublicLearningSnapshot(): Promise<{
  weeks: LearningWeek[];
  topics: LearningTopic[];
  materials: LearningMaterial[];
} | null> {
  const database = await openDatabase();
  const record = await requestResult(database.transaction('snapshots').objectStore('snapshots').get('published-learning')) as SnapshotRecord | undefined;
  database.close();
  if (!record || !isFresh(record.value.savedAt, CONTENT_TTL_MS)) return null;
  const { weeks, topics, materials } = record.value;
  return { weeks, topics, materials };
}

export async function queueTopicProgress(progress: Omit<QueuedTopicProgress, 'id' | 'updatedAt'>): Promise<void> {
  const database = await openDatabase();
  const item = makeQueuedTopicProgress(progress);
  await requestResult(database.transaction('progressQueue', 'readwrite').objectStore('progressQueue').put(item));
  database.close();
}

export async function readQueuedTopicProgress(userId: string): Promise<QueuedTopicProgress[]> {
  const database = await openDatabase();
  const records = await requestResult(database.transaction('progressQueue').objectStore('progressQueue').getAll()) as QueuedTopicProgress[];
  database.close();
  return records.filter((record) => record.userId === userId);
}

export async function removeQueuedTopicProgress(id: string): Promise<void> {
  const database = await openDatabase();
  await requestResult(database.transaction('progressQueue', 'readwrite').objectStore('progressQueue').delete(id));
  database.close();
}

export async function clearQueuedTopicProgress(userId: string): Promise<void> {
  const records = await readQueuedTopicProgress(userId);
  const database = await openDatabase();
  const store = database.transaction('progressQueue', 'readwrite').objectStore('progressQueue');
  await Promise.all(records.map((record) => requestResult(store.delete(record.id))));
  database.close();
}

export async function saveOfflineMaterial(input: {
  material: LearningMaterial;
  week: LearningWeek;
  topic: LearningTopic | null;
  blob: Blob;
}): Promise<void> {
  const database = await openDatabase();
  const record: OfflineMaterialRecord = {
    id: input.material.id,
    ...input,
    material: { ...input.material, file_url: '', storage_path: null },
    savedAt: Date.now(),
    expiresAt: Date.now() + MATERIAL_TTL_MS,
  };
  await requestResult(database.transaction('materials', 'readwrite').objectStore('materials').put(record));
  database.close();
}

export async function readOfflineMaterial(materialId: string): Promise<{
  material: LearningMaterial;
  week: LearningWeek;
  topic: LearningTopic | null;
  blob: Blob;
} | null> {
  const database = await openDatabase();
  const record = await requestResult(database.transaction('materials').objectStore('materials').get(materialId)) as OfflineMaterialRecord | undefined;
  database.close();
  if (!record) return null;
  if (record.expiresAt <= Date.now()) {
    await removeOfflineMaterial(materialId);
    return null;
  }
  return { material: record.material, week: record.week, topic: record.topic, blob: record.blob };
}

export async function removeOfflineMaterial(materialId: string): Promise<void> {
  const database = await openDatabase();
  await requestResult(database.transaction('materials', 'readwrite').objectStore('materials').delete(materialId));
  database.close();
}

export function isOfflineCacheFresh(savedAt: number, ttlMs: number, now = Date.now()): boolean {
  return isFresh(savedAt, ttlMs, now);
}
