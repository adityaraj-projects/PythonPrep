import { beforeEach, describe, expect, it, vi } from 'vitest';

const { from, storageFrom, createSignedUrl } = vi.hoisted(() => ({
  from: vi.fn(),
  storageFrom: vi.fn(),
  createSignedUrl: vi.fn(),
}));
vi.mock('../../lib/supabase', () => ({
  requireSupabase: () => ({ from, storage: { from: storageFrom } }),
}));

import {
  addMaterialBookmark,
  fetchBookmarkedMaterials,
  fetchPublishedMaterial,
  fetchStudentLearningData,
  recordLearningActivity,
  removeMaterialBookmark,
  setTopicCompleted,
} from './learningApi';

function makeQuery(result: { data?: unknown; error: { message: string } | null }, calls: Record<string, ReturnType<typeof vi.fn>>) {
  const query: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'order', 'limit', 'upsert', 'delete', 'insert', 'maybeSingle']) {
    calls[method] ??= vi.fn();
    calls[method].mockImplementation(() => query);
    query[method] = calls[method];
  }
  query.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return query;
}

beforeEach(() => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  from.mockReset();
  storageFrom.mockReset();
  createSignedUrl.mockReset();
});

describe('student learning persistence', () => {
  it('persists topic completion and undo with the correct completion timestamp state', async () => {
    const calls: Record<string, ReturnType<typeof vi.fn>> = {};
    from.mockReturnValue(makeQuery({ data: null, error: null }, calls));

    await setTopicCompleted('student-1', 'week-1', 'topic-1', true);
    expect(calls.upsert).toHaveBeenLastCalledWith(expect.objectContaining({
      user_id: 'student-1',
      week_id: 'week-1',
      topic_id: 'topic-1',
      is_completed: true,
    }), { onConflict: 'user_id,topic_id' });

    await setTopicCompleted('student-1', 'week-1', 'topic-1', false);
    expect(calls.upsert).toHaveBeenLastCalledWith(expect.objectContaining({
      user_id: 'student-1',
      topic_id: 'topic-1',
      is_completed: false,
    }), { onConflict: 'user_id,topic_id' });
  });

  it('creates duplicate-safe bookmarks and deletes only the selected user/material pair', async () => {
    const calls: Record<string, ReturnType<typeof vi.fn>> = {};
    from.mockReturnValue(makeQuery({ data: null, error: null }, calls));

    await addMaterialBookmark('student-1', 'material-1');
    expect(from).toHaveBeenCalledWith('student_material_bookmarks');
    expect(calls.upsert).toHaveBeenCalledWith(
      { user_id: 'student-1', material_id: 'material-1' },
      { onConflict: 'user_id,material_id', ignoreDuplicates: true },
    );

    await removeMaterialBookmark('student-1', 'material-1');
    expect(calls.delete).toHaveBeenCalled();
    expect(calls.eq).toHaveBeenNthCalledWith(1, 'user_id', 'student-1');
    expect(calls.eq).toHaveBeenNthCalledWith(2, 'material_id', 'material-1');
  });

  it('lists only the current student bookmarks whose materials remain published', async () => {
    const calls: Record<string, ReturnType<typeof vi.fn>> = {};
    from.mockReturnValue(makeQuery({
      data: [{
        material_id: 'material-1',
        materials: {
          id: 'material-1',
          week_id: 'week-1',
          topic_id: null,
          title: 'Published notes',
          description: '',
          file_name: 'notes.pdf',
          file_type: 'pdf',
          file_url: 'storage://private/path',
          storage_path: 'week-1/notes.pdf',
        },
      }],
      error: null,
    }, calls));

    await expect(fetchBookmarkedMaterials('student-1')).resolves.toMatchObject([
      { id: 'material-1', title: 'Published notes' },
    ]);
    expect(calls.eq).toHaveBeenNthCalledWith(1, 'user_id', 'student-1');
    expect(calls.eq).toHaveBeenNthCalledWith(2, 'materials.is_published', true);
  });

  it('creates separate short-lived PDF preview and attachment download URLs', async () => {
    const material = {
      id: 'material-1',
      week_id: 'week-1',
      topic_id: null,
      title: 'Course notes',
      description: 'Study notes',
      file_name: 'course-notes.pdf',
      file_type: 'pdf',
      file_url: 'storage://dataprep-materials/path/course-notes.pdf',
      storage_path: 'path/course-notes.pdf',
    };
    from.mockImplementation((table: string) => makeQuery({
      data: table === 'materials' ? material : {
        id: 'week-1',
        week_number: 1,
        title: 'Week 1',
        description: '',
        display_order: 1,
      },
      error: null,
    }, {}));
    storageFrom.mockReturnValue({ createSignedUrl });
    createSignedUrl
      .mockResolvedValueOnce({ data: { signedUrl: 'https://storage.example/preview' }, error: null })
      .mockResolvedValueOnce({ data: { signedUrl: 'https://storage.example/download' }, error: null });

    await expect(fetchPublishedMaterial('material-1')).resolves.toMatchObject({
      signedUrl: 'https://storage.example/preview',
      downloadUrl: 'https://storage.example/download',
    });
    expect(storageFrom).toHaveBeenCalledWith('dataprep-materials');
    expect(createSignedUrl).toHaveBeenNthCalledWith(1, 'path/course-notes.pdf', 300);
    expect(createSignedUrl).toHaveBeenNthCalledWith(2, 'path/course-notes.pdf', 300, { download: 'course-notes.pdf' });
  });

  it('records only the authenticated user id supplied by the session context', async () => {
    const calls: Record<string, ReturnType<typeof vi.fn>> = {};
    from.mockReturnValue(makeQuery({ data: null, error: null }, calls));
    await recordLearningActivity('student-1', 'week-1', 'topic-1', 'material-1');

    expect(from).toHaveBeenCalledWith('student_learning_activity');
    expect(calls.upsert).toHaveBeenCalledWith({
      user_id: 'student-1',
      week_id: 'week-1',
      topic_id: 'topic-1',
      material_id: 'material-1',
    }, { onConflict: 'user_id,activity_key' });
  });

  it('does not request private student tables for a public visitor', async () => {
    const calls: string[] = [];
    from.mockImplementation((table: string) => {
      calls.push(table);
      const result = table === 'weeks'
        ? { data: [{ id: 'week-1', week_number: 1, title: 'Week 1', description: '', display_order: 1 }], error: null }
        : table === 'topics'
          ? { data: [
            { id: 'topic-1', week_id: 'week-1', title: 'Topic', description: '', display_order: 1 },
            { id: 'topic-private', week_id: 'unpublished-week', title: 'Hidden', description: '', display_order: 1 },
          ], error: null }
          : { data: [
            { id: 'material-1', week_id: 'week-1', topic_id: null, title: 'Notes', description: '', file_name: null, file_type: 'pdf', file_url: '', storage_path: null },
            { id: 'material-private', week_id: 'unpublished-week', topic_id: null, title: 'Hidden', description: '', file_name: null, file_type: 'pdf', file_url: '', storage_path: null },
          ], error: null };
      return makeQuery(result, {});
    });

    const result = await fetchStudentLearningData(null);
    expect(result.weeks).toHaveLength(1);
    expect(result.topics).toHaveLength(1);
    expect(result.materials).toHaveLength(1);
    expect(result.progress).toEqual([]);
    expect(result.bookmarkedMaterialIds).toEqual([]);
    expect(calls).toEqual(['weeks', 'topics', 'materials']);
  });

  it('scopes every student-owned fetch to the current session user', async () => {
    const scopedFilters: Array<[string, string, string]> = [];
    from.mockImplementation((table: string) => {
      const calls: Record<string, ReturnType<typeof vi.fn>> = {};
      const query = makeQuery({ data: [], error: null }, calls);
      calls.eq.mockImplementation((column: string, value: string) => {
        if (column === 'user_id') scopedFilters.push([table, column, value]);
        return query;
      });
      return query;
    });

    await fetchStudentLearningData('student-42');
    expect(scopedFilters).toEqual([
      ['student_topic_progress', 'user_id', 'student-42'],
      ['student_material_bookmarks', 'user_id', 'student-42'],
      ['student_learning_activity', 'user_id', 'student-42'],
    ]);
  });

  it('surfaces row-level security or database errors instead of hiding them', async () => {
    from.mockReturnValue(makeQuery({ data: null, error: { message: 'row violates row-level security policy' } }, {}));
    await expect(setTopicCompleted('student-1', 'week-1', 'topic-1', true))
      .rejects.toThrow('Unable to save topic progress: row violates row-level security policy');
  });
});
