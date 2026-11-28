import { useEffect, useRef, useState } from 'react';
import { FileText, LoaderCircle, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../auth/useAuth';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { extractPdfText, PdfExtractionError, validateMaterialFile } from '../../features/materials/extractPdfText';
import type { ExtractedPdfPage } from '../../features/materials/extractPdfText';
import { supabase } from '../../lib/supabase';

interface WeekOption { id: string; week_number: number; title: string }
interface TopicOption { id: string; week_id: string; title: string }
interface MaterialRow {
  id: string;
  week_id: string;
  topic_id: string | null;
  title: string;
  description: string;
  file_name: string | null;
  file_size: number | null;
  file_type: string;
  is_published: boolean;
  storage_path: string | null;
}
interface ExtractionRow {
  material_id: string;
  status: string;
  extracted_pages: ExtractedPdfPage[];
  extracted_text: string;
  processing_error: string | null;
}

const bucket = 'dataprep-materials';

export const AdminMaterialsPage: React.FC = () => {
  const { user } = useAuth();
  const [weeks, setWeeks] = useState<WeekOption[]>([]);
  const [topics, setTopics] = useState<TopicOption[]>([]);
  const [materials, setMaterials] = useState<MaterialRow[]>([]);
  const [extractions, setExtractions] = useState<Record<string, ExtractionRow>>({});
  const [selectedWeek, setSelectedWeek] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [folderProgress, setFolderProgress] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState<ExtractionRow | null>(null);
  const folderInput = useRef<HTMLInputElement>(null);

  async function load() {
    if (!supabase) {
      setError('Supabase is not configured.');
      setLoading(false);
      return;
    }
    const [weekResult, topicResult, materialResult] = await Promise.all([
      supabase.from('weeks').select('id, week_number, title').order('week_number'),
      supabase.from('topics').select('id, week_id, title').order('display_order'),
      supabase.from('materials').select('id, week_id, topic_id, title, description, file_name, file_size, file_type, is_published, storage_path').order('created_at', { ascending: false }),
    ]);
    const queryError = weekResult.error ?? topicResult.error ?? materialResult.error;
    if (queryError) {
      setError(`Unable to load materials: ${queryError.message}`);
      setLoading(false);
      return;
    }
    const materialRows = (materialResult.data ?? []) as MaterialRow[];
    const extractionResult = materialRows.length
      ? await supabase.from('material_extractions').select('material_id, status, extracted_pages, extracted_text, processing_error').in('material_id', materialRows.map((item) => item.id))
      : { data: [], error: null };
    if (extractionResult.error) setError(`Unable to load processing status: ${extractionResult.error.message}`);
    else setExtractions(Object.fromEntries((extractionResult.data ?? []).map((item) => [item.material_id, item as ExtractionRow])));
    setWeeks((weekResult.data ?? []) as WeekOption[]);
    setTopics((topicResult.data ?? []) as TopicOption[]);
    setMaterials(materialRows);
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  useEffect(() => {
    folderInput.current?.setAttribute('webkitdirectory', '');
    folderInput.current?.setAttribute('directory', '');
  }, []);

  async function persistMaterial(file: File, weekId: string, materialTitle: string, materialDescription: string, topicId: string | null = null, publish = false) {
    if (!supabase || !user) throw new Error('Please sign in with an admin account.');
    validateMaterialFile(file);
    let pages: ExtractedPdfPage[] = [];
    let extractionStatus: ExtractionRow['status'] = 'not_applicable';
    let processingError: string | null = null;
    if (file.type === 'application/pdf') {
      try {
        pages = await extractPdfText(file);
        extractionStatus = 'ready';
      } catch (reason) {
        if (reason instanceof PdfExtractionError && reason.status === 'needs_ocr') {
          extractionStatus = 'needs_ocr';
          processingError = reason.message;
        } else throw reason;
      }
    } else if (file.type === 'text/plain') {
      const text = (await file.text()).trim();
      if (!text) throw new Error('The text file is empty; it cannot be used as a study source.');
      pages = [{ page: 1, text }];
      extractionStatus = 'ready';
    }

    const storagePath = `${weekId}/${crypto.randomUUID()}/${file.name.replace(/[^\w.-]+/g, '_')}`;
    const fileType = file.type === 'application/pdf' ? 'pdf'
      : file.type.startsWith('image/') ? 'image' : 'notes';
    const { data: inserted, error: insertError } = await supabase.from('materials').insert({
      week_id: weekId,
      topic_id: topicId,
      title: materialTitle.trim(),
      description: materialDescription.trim(),
      file_url: `storage://${bucket}/${storagePath}`,
      file_type: fileType,
      is_published: false,
      uploaded_by: user.id,
      storage_path: storagePath,
      file_name: file.name,
      file_size: file.size,
    }).select('id').single();
    if (insertError) throw insertError;

    const { error: storageError } = await supabase.storage.from(bucket).upload(storagePath, file, {
      contentType: file.type,
      upsert: false,
    });
    if (storageError) {
      await supabase.from('materials').delete().eq('id', inserted.id);
      throw storageError;
    }

    const { error: extractionError } = await supabase.from('material_extractions').insert({
      material_id: inserted.id,
      status: extractionStatus,
      extracted_pages: pages,
      extracted_text: pages.map((page) => page.text).join('\n\n'),
      processing_error: processingError,
    });
    if (extractionError) {
      await supabase.storage.from(bucket).remove([storagePath]);
      await supabase.from('materials').delete().eq('id', inserted.id);
      throw extractionError;
    }
    if (publish) {
      const { error: publishError } = await supabase.from('materials').update({ is_published: true }).eq('id', inserted.id);
      if (publishError) throw publishError;
    }
    return extractionStatus;
  }

  async function uploadMaterial(event: React.FormEvent) {
    event.preventDefault();
    if (!supabase || !user || !file || !selectedWeek || !title.trim()) return;
    setSaving(true);
    setError('');
    setNotice('');

    try {
      const extractionStatus = await persistMaterial(file, selectedWeek, title, description, selectedTopic || null);

      setTitle('');
      setDescription('');
      setFile(null);
      setNotice(extractionStatus === 'needs_ocr'
        ? 'Material uploaded. The PDF appears scanned; OCR is required before generating questions.'
        : 'Material uploaded as an unpublished resource.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to upload material.');
    } finally {
      setSaving(false);
    }
  }

  async function uploadNptelFolder(event: React.ChangeEvent<HTMLInputElement>) {
    const selectedFiles = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (!supabase || !user || !selectedFiles.length) return;
    setSaving(true);
    setError('');
    setNotice('');
    let uploaded = 0;
    let alreadyPresent = 0;
    let publishedExisting = 0;
    const failures: string[] = [];
    const seen = new Set<string>();

    try {
      const pdfFiles = selectedFiles.filter((item) => item.name.toLowerCase().endsWith('.pdf'));
      for (const [index, candidate] of pdfFiles.entries()) {
        const relativePath = (candidate as File & { webkitRelativePath?: string }).webkitRelativePath ?? '';
        const weekMatch = relativePath.match(/(?:^|\/)NPTEL Week\s*(\d+)(?:\/|$)/i);
        const weekNumber = weekMatch ? Number(weekMatch[1]) : NaN;
        const week = weeks.find((item) => item.week_number === weekNumber);
        if (!week) {
          failures.push(`${candidate.name}: folder path must contain “NPTEL Week N”.`);
          continue;
        }
        const key = `${week.id}:${candidate.name.toLocaleLowerCase('en')}`;
        if (seen.has(key)) { alreadyPresent += 1; continue; }
        seen.add(key);
        setFolderProgress(`Processing ${index + 1} of ${pdfFiles.length}: Week ${weekNumber} · ${candidate.name}`);

        const existing = materials.find((item) => item.week_id === week.id && item.file_name?.toLocaleLowerCase('en') === candidate.name.toLocaleLowerCase('en'));
        if (existing) {
          alreadyPresent += 1;
          if (!existing.is_published) {
            const { error: publishError } = await supabase.from('materials').update({ is_published: true }).eq('id', existing.id);
            if (publishError) failures.push(`${candidate.name}: ${publishError.message}`);
            else publishedExisting += 1;
          }
          continue;
        }

        const materialTitle = candidate.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
        try {
          await persistMaterial(candidate, week.id, materialTitle, `Week ${weekNumber} course PDF: ${materialTitle}.`, null, true);
          uploaded += 1;
        } catch (reason) {
          failures.push(`${candidate.name}: ${reason instanceof Error ? reason.message : 'Upload failed.'}`);
        }
      }
      await load();
      setNotice(`Folder complete: ${uploaded} new PDFs uploaded and published; ${publishedExisting} existing PDFs published; ${alreadyPresent} existing/duplicate files skipped.`);
      if (failures.length) setError(`${failures.length} file(s) need attention: ${failures.slice(0, 5).join(' · ')}`);
    } finally {
      setFolderProgress('');
      setSaving(false);
    }
  }

  async function setPublished(material: MaterialRow, isPublished: boolean) {
    if (!supabase) return;
    const { error: updateError } = await supabase.from('materials').update({ is_published: isPublished }).eq('id', material.id);
    if (updateError) setError(`Unable to update publication status: ${updateError.message}`);
    else setMaterials((rows) => rows.map((row) => row.id === material.id ? { ...row, is_published: isPublished } : row));
  }

  async function saveMetadata(material: MaterialRow) {
    if (!supabase) return;
    const { error: updateError } = await supabase.from('materials')
      .update({ title: material.title.trim(), description: material.description.trim(), topic_id: material.topic_id })
      .eq('id', material.id);
    if (updateError) setError(`Unable to update material metadata: ${updateError.message}`);
    else setNotice('Material metadata saved.');
  }

  async function replaceFile(material: MaterialRow, replacement: File) {
    if (!supabase) return;
    setSaving(true);
    setError('');
    try {
      const { count, error: sourceError } = await supabase.from('questions')
        .select('id', { count: 'exact', head: true }).eq('source_material_id', material.id);
      if (sourceError) throw sourceError;
      if ((count ?? 0) > 0) throw new Error('This material is cited by MCQs. Create a new material version to preserve their source reference.');

      validateMaterialFile(replacement);
      let pages: ExtractedPdfPage[] = [];
      let status: ExtractionRow['status'] = 'not_applicable';
      let processingError: string | null = null;
      if (replacement.type === 'application/pdf') {
        try {
          pages = await extractPdfText(replacement);
          status = 'ready';
        } catch (reason) {
          if (reason instanceof PdfExtractionError && reason.status === 'needs_ocr') {
            status = 'needs_ocr';
            processingError = reason.message;
          } else throw reason;
        }
      } else if (replacement.type === 'text/plain') {
        const text = (await replacement.text()).trim();
        if (!text) throw new Error('The text file is empty.');
        pages = [{ page: 1, text }];
        status = 'ready';
      }

      const path = `${material.week_id}/${crypto.randomUUID()}/${replacement.name.replace(/[^\w.-]+/g, '_')}`;
      const type = replacement.type === 'application/pdf' ? 'pdf'
        : replacement.type.startsWith('image/') ? 'image' : 'notes';
      const { error: uploadError } = await supabase.storage.from(bucket).upload(path, replacement, { contentType: replacement.type });
      if (uploadError) throw uploadError;

      const { error: updateError } = await supabase.from('materials').update({
        file_url: `storage://${bucket}/${path}`,
        storage_path: path,
        file_name: replacement.name,
        file_size: replacement.size,
        file_type: type,
      }).eq('id', material.id);
      if (updateError) {
        await supabase.storage.from(bucket).remove([path]);
        throw updateError;
      }

      const { error: extractionError } = await supabase.from('material_extractions').upsert({
        material_id: material.id,
        status,
        extracted_pages: pages,
        extracted_text: pages.map((page) => page.text).join('\n\n'),
        processing_error: processingError,
      });
      if (extractionError) {
        await supabase.from('material_extractions').update({
          status: 'failed',
          processing_error: `Replacement uploaded, but text processing metadata failed: ${extractionError.message}`,
        }).eq('material_id', material.id);
        throw extractionError;
      }
      if (material.storage_path) await supabase.storage.from(bucket).remove([material.storage_path]);
      setNotice(status === 'needs_ocr' ? 'Replacement uploaded; OCR is required.' : 'Material file replaced.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to replace material file.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteMaterial(material: MaterialRow) {
    if (!supabase || !window.confirm(`Delete "${material.title}"? Materials referenced by generated questions cannot be deleted.`)) return;
    setSaving(true);
    setError('');
    const { error: deleteError } = await supabase.from('materials').delete().eq('id', material.id);
    if (deleteError) {
      setError(`Unable to delete material: ${deleteError.message}`);
    } else {
      if (material.storage_path) {
        const { error: storageError } = await supabase.storage.from(bucket).remove([material.storage_path]);
        if (storageError) setError(`Metadata was deleted, but the storage object needs cleanup: ${storageError.message}`);
      }
      await load();
    }
    setSaving(false);
  }

  const allowedTopics = topics.filter((topic) => topic.week_id === selectedWeek);

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Study Materials</h1>
        <p className="mt-1 text-sm text-slate-500">Upload private resources, inspect PDF extraction, and publish materials by week.</p>
      </header>
      {error && <div className="mb-4"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {notice && <div className="mb-4"><AuthMessage kind="success">{notice}</AuthMessage></div>}
      <Card className="mb-6">
        <h2 className="mb-4 text-base font-semibold text-slate-900">Upload a study material</h2>
        <div className="mb-4 rounded-lg border border-indigo-100 bg-indigo-50 p-3">
          <input ref={folderInput} type="file" multiple accept=".pdf,application/pdf" className="hidden" onChange={(event) => void uploadNptelFolder(event)} />
          <Button type="button" variant="secondary" disabled={saving || loading} onClick={() => folderInput.current?.click()}><Upload className="h-4 w-4" /> Upload and publish all week PDFs</Button>
          <p className="mt-2 text-xs text-slate-600">Select the unzipped NPTEL Data folder once. PDFs are assigned from their “NPTEL Week N” folder, text is extracted, and existing same-name materials are skipped and published.</p>
          {folderProgress && <p className="mt-2 text-xs font-medium text-indigo-700" role="status">{folderProgress}</p>}
        </div>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={(event) => void uploadMaterial(event)}>
          <label className="text-sm text-slate-700">Week
            <select required className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" value={selectedWeek} onChange={(event) => { setSelectedWeek(event.target.value); setSelectedTopic(''); }}>
              <option value="">Select week</option>
              {weeks.map((week) => <option key={week.id} value={week.id}>Week {week.week_number}: {week.title}</option>)}
            </select>
          </label>
          <label className="text-sm text-slate-700">Topic (optional)
            <select className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" value={selectedTopic} onChange={(event) => setSelectedTopic(event.target.value)} disabled={!selectedWeek}>
              <option value="">Entire week</option>
              {allowedTopics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
            </select>
          </label>
          <label className="text-sm text-slate-700">Title
            <input required maxLength={200} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className="text-sm text-slate-700">Description
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" value={description} onChange={(event) => setDescription(event.target.value)} />
          </label>
          <label className="text-sm text-slate-700 md:col-span-2">File (PDF, image, or text; max 20 MB)
            <input required type="file" accept=".pdf,.txt,image/jpeg,image/png,image/webp" className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          </label>
          <div className="md:col-span-2"><Button type="submit" disabled={saving || !file}><Upload className="h-4 w-4" /> {saving ? 'Uploading and processing…' : 'Upload unpublished material'}</Button></div>
        </form>
        <p className="mt-3 text-xs text-slate-500">PDF text is extracted page-by-page in the admin browser and stored in an admin-only table. Scanned PDFs require OCR; images are not OCR-processed.</p>
      </Card>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500" role="status"><LoaderCircle className="h-5 w-5 animate-spin" /> Loading materials…</div>
      ) : materials.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-500">No materials have been uploaded.</Card>
      ) : (
        <div className="space-y-3">
          {materials.map((material) => {
            const week = weeks.find((item) => item.id === material.week_id);
            const extraction = extractions[material.id];
            return (
              <Card key={material.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="mb-2 grid gap-2 sm:grid-cols-2">
                    <input aria-label={`Title ${material.title}`} className="rounded border border-slate-300 px-2 py-1 text-sm font-semibold" value={material.title} onChange={(event) => setMaterials((rows) => rows.map((row) => row.id === material.id ? { ...row, title: event.target.value } : row))} />
                    <input aria-label={`Description ${material.title}`} className="rounded border border-slate-300 px-2 py-1 text-sm" value={material.description} onChange={(event) => setMaterials((rows) => rows.map((row) => row.id === material.id ? { ...row, description: event.target.value } : row))} />
                    <select aria-label={`Topic for ${material.title}`} className="rounded border border-slate-300 px-2 py-1 text-sm sm:col-span-2" value={material.topic_id ?? ''} onChange={(event) => setMaterials((rows) => rows.map((row) => row.id === material.id ? { ...row, topic_id: event.target.value || null } : row))}>
                      <option value="">Entire week</option>
                      {topics.filter((topic) => topic.week_id === material.week_id).map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
                    </select>
                  </div>
                  <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600"><FileText className="h-5 w-5" /></span>
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">Week {week?.week_number ?? '—'} · {material.file_name ?? material.file_type} · {extraction?.status ?? 'processing'} · {material.is_published ? 'Published' : 'Unpublished'}</p>
                    {extraction?.processing_error && <p className="mt-1 text-xs text-amber-700">{extraction.processing_error}</p>}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" disabled={saving} onClick={() => void saveMetadata(material)}>Save metadata</Button>
                  <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700">
                    Replace file
                    <input className="sr-only" type="file" accept=".pdf,.txt,image/jpeg,image/png,image/webp" disabled={saving} onChange={(event) => { const replacement = event.target.files?.[0]; if (replacement) void replaceFile(material, replacement); event.currentTarget.value = ''; }} />
                  </label>
                  {extraction?.status === 'ready' && <Button size="sm" variant="secondary" onClick={() => setPreview(extraction)}>Preview extracted text</Button>}
                  <Button size="sm" variant="secondary" onClick={() => void setPublished(material, !material.is_published)}>{material.is_published ? 'Unpublish' : 'Publish'}</Button>
                  <Button size="sm" variant="danger" disabled={saving} aria-label={`Delete ${material.title}`} onClick={() => void deleteMaterial(material)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-label="Extracted material preview">
          <Card className="max-h-[85vh] w-full max-w-3xl overflow-auto">
            <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold text-slate-900">Extracted material preview</h2><Button size="sm" variant="secondary" onClick={() => setPreview(null)}>Close</Button></div>
            {preview.extracted_pages.map((page) => <section key={page.page} className="mb-4"><h3 className="text-xs font-semibold uppercase text-slate-500">Page {page.page}</h3><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{page.text}</p></section>)}
          </Card>
        </div>
      )}
    </div>
  );
};
