import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, FileText, LoaderCircle } from 'lucide-react';
import { useAuth } from '../../auth/useAuth';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { fetchBookmarkedMaterials, removeMaterialBookmark } from '../../features/learning/learningApi';
import type { LearningMaterial } from '../../features/learning/types';

export const BookmarksPage: React.FC = () => {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [materials, setMaterials] = useState<LearningMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!userId) {
      setLoading(false);
      return () => { active = false; };
    }
    void fetchBookmarkedMaterials(userId).then((result) => {
      if (active) setMaterials(result);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Unable to load bookmarks.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [userId]);

  async function remove(materialId: string) {
    if (!user) return;
    setSavingId(materialId);
    setError('');
    try {
      await removeMaterialBookmark(user.id, materialId);
      setMaterials((current) => current.filter((material) => material.id !== materialId));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to remove bookmark.');
    } finally {
      setSavingId('');
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Bookmarked Materials</h1>
        <p className="mt-1 text-sm text-slate-500">Resources you saved for quick access.</p>
      </header>
      {error && <div className="mb-4"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500" role="status"><LoaderCircle className="h-5 w-5 animate-spin" /> Loading bookmarks…</div>
      ) : error ? (
        <Card className="py-12 text-center text-sm text-slate-600">Bookmarks could not be loaded. Check your connection and try again.</Card>
      ) : materials.length === 0 ? (
        <Card className="py-12 text-center">
          <Bookmark className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm text-slate-600">You have not bookmarked any published materials.</p>
          <Link to="/materials" className="mt-3 inline-block text-sm font-medium text-indigo-700">Browse study materials</Link>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {materials.map((material) => (
            <Card key={material.id} className="flex items-start gap-3">
              <FileText className="mt-1 h-5 w-5 shrink-0 text-indigo-600" />
              <div className="min-w-0 flex-1">
                <Link to={`/materials/${material.id}`} className="font-semibold text-slate-900 hover:text-indigo-700">{material.title}</Link>
                <p className="mt-1 text-sm text-slate-500">{material.description}</p>
                <div className="mt-3 flex gap-2">
                  <Link to={`/materials/${material.id}`}><Button size="sm">Open</Button></Link>
                  <Button size="sm" variant="secondary" disabled={savingId === material.id} onClick={() => void remove(material.id)}>Remove bookmark</Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
