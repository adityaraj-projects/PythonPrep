import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bookmark, Download, FileText, LoaderCircle, Search } from 'lucide-react';
import { useAuth } from '../../auth/useAuth';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { SearchInput } from '../../components/common/SearchInput';
import { addMaterialBookmark, fetchStudentLearningData, removeMaterialBookmark } from '../../features/learning/learningApi';
import type { LearningMaterial, StudentLearningData } from '../../features/learning/types';

export const MaterialsPage: React.FC = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [data, setData] = useState<StudentLearningData | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const requestedWeek = Number(searchParams.get('week') ?? 0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void fetchStudentLearningData(user?.id ?? null).then((result) => {
      if (active) setData(result);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Unable to load published materials.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [user?.id]);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!data) return [];
    return data.materials.filter((material) => {
      const week = data.weeks.find((item) => item.id === material.week_id);
      return (!requestedWeek || week?.week_number === requestedWeek)
        && (!term || material.title.toLocaleLowerCase().includes(term)
          || material.description.toLocaleLowerCase().includes(term)
          || (material.file_name ?? '').toLocaleLowerCase().includes(term));
    });
  }, [data, requestedWeek, search]);

  async function toggleBookmark(material: LearningMaterial) {
    if (!user || !data) return;
    const saved = data.bookmarkedMaterialIds.includes(material.id);
    setSavingId(material.id);
    setError('');
    setNotice('');
    try {
      if (saved) await removeMaterialBookmark(user.id, material.id);
      else await addMaterialBookmark(user.id, material.id);
      setData((current) => current ? {
        ...current,
        bookmarkedMaterialIds: saved
          ? current.bookmarkedMaterialIds.filter((id) => id !== material.id)
          : [...current.bookmarkedMaterialIds, material.id],
      } : current);
      setNotice(saved ? 'Bookmark removed.' : 'Material bookmarked.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update bookmark.');
    } finally {
      setSavingId('');
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Study Materials</h1>
          <p className="mt-1 text-sm text-slate-500">Published resources organized by course week.</p>
        </div>
        {user && <Link to="/bookmarks" className="text-sm font-medium text-indigo-700 hover:text-indigo-900">View bookmarks</Link>}
      </header>
      <div className="mb-5"><SearchInput value={search} onChange={setSearch} placeholder="Search published materials…" className="sm:w-80" /></div>
      {error && <div className="mb-4"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {notice && <div className="mb-4"><AuthMessage kind="success">{notice}</AuthMessage></div>}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500" role="status"><LoaderCircle className="h-5 w-5 animate-spin" /> Loading published materials…</div>
      ) : filtered.length === 0 ? (
        <Card className="py-12 text-center">
          <Search className="mx-auto mb-2 h-7 w-7 text-slate-400" />
          <p className="text-sm text-slate-600">{!data ? 'Published materials could not be loaded.' : data.materials.length ? 'No materials match your search.' : 'No study materials have been published yet.'}</p>
        </Card>
      ) : (
        <div className="space-y-6">
          {data?.weeks.map((week) => {
            const weekMaterials = filtered.filter((material) => material.week_id === week.id);
            if (!weekMaterials.length) return null;
            return (
              <section key={week.id} aria-labelledby={`week-${week.week_number}`}>
                <h2 id={`week-${week.week_number}`} className="mb-3 text-lg font-semibold text-slate-900">Week {week.week_number} – {week.title}</h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {weekMaterials.map((material) => {
                    const topic = data.topics.find((item) => item.id === material.topic_id);
                    const bookmarked = data.bookmarkedMaterialIds.includes(material.id);
                    return (
                      <Card key={material.id} className="flex flex-col">
                        <div className="flex items-start gap-3">
                          <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600"><FileText className="h-5 w-5" /></span>
                          <div className="min-w-0 flex-1">
                            <Link to={`/materials/${material.id}`} className="font-semibold text-slate-900 hover:text-indigo-700">{material.title}</Link>
                            <p className="mt-1 text-xs text-slate-500">{topic?.title ?? 'Entire week'} · {material.file_type.toUpperCase()}</p>
                          </div>
                        </div>
                        <p className="my-3 flex-1 text-sm text-slate-600">{material.description}</p>
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                          <Link to={`/materials/${material.id}`} className="inline-flex items-center gap-2 text-sm font-medium text-indigo-700 hover:text-indigo-900">
                            <Download className="h-4 w-4" /> Open {material.file_name ?? 'material'}
                          </Link>
                          {user && <Button size="sm" variant="ghost" disabled={savingId === material.id} aria-label={`${bookmarked ? 'Remove bookmark for' : 'Bookmark'} ${material.title}`} onClick={() => void toggleBookmark(material)}>
                            <Bookmark className={`h-4 w-4 ${bookmarked ? 'fill-current text-indigo-600' : ''}`} /> {bookmarked ? 'Saved' : 'Save'}
                          </Button>}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
