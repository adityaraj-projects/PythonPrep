import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowDownToLine, ArrowLeft, Bookmark, Download, FileText, LoaderCircle, Trash2 } from 'lucide-react';
import { useAuth } from '../../auth/useAuth';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { addMaterialBookmark, fetchMaterialBookmarkStatus, fetchPublishedMaterial, recordLearningActivity, removeMaterialBookmark } from '../../features/learning/learningApi';
import { getMaterialDocumentUrl } from '../../features/learning/learningUtils';
import type { LearningMaterial, LearningTopic, LearningWeek } from '../../features/learning/types';
import { readOfflineMaterial, removeOfflineMaterial, saveOfflineMaterial } from '../../features/offline/offlineStore';

interface MaterialView {
  material: LearningMaterial;
  week: LearningWeek;
  topic: LearningTopic | null;
  signedUrl: string | null;
  downloadUrl: string | null;
}

export const MaterialViewerPage: React.FC = () => {
  const { materialId } = useParams<{ materialId: string }>();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [view, setView] = useState<MaterialView | null>(null);
  const [bookmarked, setBookmarked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [offlineSaved, setOfflineSaved] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    if (!materialId) {
      setError('Material was not found.');
      setLoading(false);
      return () => { active = false; };
    }
    void fetchPublishedMaterial(materialId).then((result) => {
      if (!active) return;
      setView(result);
      void readOfflineMaterial(result.material.id).then((cached) => {
        if (active) setOfflineSaved(Boolean(cached));
      }).catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to check offline availability.');
      });
      if (userId && navigator.onLine) {
        void recordLearningActivity(userId, result.material.week_id, result.material.topic_id, result.material.id)
          .catch((reason: unknown) => {
            if (active) setError(reason instanceof Error ? reason.message : 'Unable to save learning activity.');
          });
      }
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Unable to load this material.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [materialId, userId]);

  useEffect(() => () => {
    if (view?.signedUrl?.startsWith('blob:')) URL.revokeObjectURL(view.signedUrl);
  }, [view?.signedUrl]);

  useEffect(() => {
    let active = true;
    if (!userId || !materialId || !navigator.onLine) {
      setBookmarked(false);
      return () => { active = false; };
    }
    void fetchMaterialBookmarkStatus(userId, materialId).then((isBookmarked) => {
      if (active) setBookmarked(isBookmarked);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Unable to load bookmark status.');
    });
    return () => { active = false; };
  }, [materialId, userId]);

  async function toggleBookmark() {
    if (!user || !view) return;
    setSaving(true);
    setError('');
    try {
      if (bookmarked) await removeMaterialBookmark(user.id, view.material.id);
      else await addMaterialBookmark(user.id, view.material.id);
      setBookmarked(!bookmarked);
      setNotice(bookmarked ? 'Bookmark removed.' : 'Material bookmarked.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update bookmark.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleOfflineCopy() {
    if (!view) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (offlineSaved) {
        await removeOfflineMaterial(view.material.id);
        setOfflineSaved(false);
        setNotice('Offline copy removed from this device.');
        return;
      }
      if (!navigator.onLine || !view.material.storage_path || view.material.file_type !== 'pdf' || !view.signedUrl) {
        throw new Error('Only an online, published PDF in DataPrep Storage can be saved for offline use.');
      }
      const response = await fetch(view.signedUrl);
      if (!response.ok) throw new Error(`Unable to download the PDF (${response.status}).`);
      const file = await response.blob();
      const header = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer());
      if (header !== '%PDF-') throw new Error('The downloaded file is not a valid PDF.');
      await saveOfflineMaterial({
        material: view.material,
        week: view.week,
        topic: view.topic,
        blob: new Blob([file], { type: 'application/pdf' }),
      });
      setOfflineSaved(true);
      setNotice('This PDF is saved on this device for up to 7 days.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save the PDF offline.');
    } finally {
      setSaving(false);
    }
  }

  const documentUrl = view ? getMaterialDocumentUrl(view.signedUrl, view.material.file_url) : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <Link to="/materials" className="mb-5 inline-flex items-center gap-2 text-sm text-slate-600 hover:text-indigo-700">
        <ArrowLeft className="h-4 w-4" /> All study materials
      </Link>
      {error && <div className="mb-4"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {notice && <div className="mb-4"><AuthMessage kind="success">{notice}</AuthMessage></div>}
      {!navigator.onLine && view && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
          Offline saved copy. It may be outdated until DataPrep reconnects and checks the published version.
        </div>
      )}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500" role="status"><LoaderCircle className="h-5 w-5 animate-spin" /> Loading secure material…</div>
      ) : error && !view ? (
        <Card className="py-12 text-center">
          <h1 className="text-xl font-semibold text-slate-900">Unable to load material</h1>
          <p className="mt-2 text-sm text-slate-500">Check your connection, publication status, and Storage permissions.</p>
        </Card>
      ) : view ? (
        <>
          <Card className="mb-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Week {view.week.week_number} · {view.week.title}</p>
                <h1 className="mt-1 text-2xl font-bold text-slate-900">{view.material.title}</h1>
                {view.topic && <p className="mt-1 text-sm text-slate-500">Topic: {view.topic.title}</p>}
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{view.material.description}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                {user && <Button variant="secondary" disabled={saving} onClick={() => void toggleBookmark()}>
                  <Bookmark className={`h-4 w-4 ${bookmarked ? 'fill-current text-indigo-600' : ''}`} /> {bookmarked ? 'Bookmarked' : 'Bookmark'}
                </Button>}
                {view.material.file_type === 'pdf' && (view.material.storage_path || offlineSaved) && (
                  <Button variant="secondary" disabled={saving} onClick={() => void toggleOfflineCopy()}>
                    {offlineSaved ? <Trash2 className="h-4 w-4" /> : <ArrowDownToLine className="h-4 w-4" />}
                    {offlineSaved ? 'Remove offline copy' : 'Save offline'}
                  </Button>
                )}
                {documentUrl && <a
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  href={view.downloadUrl ?? documentUrl}
                  download={view.material.file_name ?? view.material.title}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Download className="h-4 w-4" /> Download
                </a>}
              </div>
            </div>
          </Card>
          {view.material.file_type === 'pdf' && documentUrl ? (
            <Card padding="none" className="overflow-hidden">
              <iframe
                title={`PDF preview: ${view.material.title}`}
                src={`${documentUrl}#toolbar=1&navpanes=0`}
                className="h-[65vh] min-h-[420px] w-full sm:h-[75vh]"
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            </Card>
          ) : view.material.file_type === 'image' && documentUrl ? (
            <Card className="flex justify-center bg-slate-100">
              <img src={documentUrl} alt={view.material.title} className="max-h-[75vh] max-w-full object-contain" />
            </Card>
          ) : documentUrl ? (
            <Card className="py-12 text-center">
              <FileText className="mx-auto h-10 w-10 text-indigo-600" />
              <p className="mt-3 text-sm text-slate-600">Open or download this learning resource.</p>
              <a className="mt-4 inline-block text-sm font-medium text-indigo-700 underline" href={documentUrl} target="_blank" rel="noreferrer">
                Open {view.material.file_name ?? 'document'}
              </a>
            </Card>
          ) : (
            <Card className="py-12 text-center text-sm text-slate-500">No downloadable file is attached to this material.</Card>
          )}
        </>
      ) : (
        <Card className="py-12 text-center text-sm text-slate-600">This resource is unavailable or has not been published.</Card>
      )}
    </div>
  );
};
