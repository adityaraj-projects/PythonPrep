import { useEffect, useState } from 'react';
import { BookCheck, FileUp, LoaderCircle, RefreshCw } from 'lucide-react';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import {
  adminImportNptelAssignments,
  fetchAdminNptelAssignments,
  setNptelAssignmentPublished,
} from '../../features/assignments/assignmentApi';

interface AssignmentBank {
  week_number: number;
  title: string;
  source_file: string;
  question_count: number;
  questions: Array<{
    question_number: number;
    question_type: 'single' | 'multiple';
    question_text: string;
    options: string[];
    correct_options: string[];
    explanation: string;
    source_page: number;
  }>;
  validation_errors?: string[];
}

interface ManagedAssignment {
  id: string;
  week_id: string;
  title: string;
  source_file_name: string;
  question_count: number;
  is_published: boolean;
  updated_at: string;
  week: { week_number: number; title: string } | null;
}

function validateBanks(value: unknown): AssignmentBank[] {
  const banks = Array.isArray(value) ? value : [value];
  if (banks.length < 1 || banks.length > 12) throw new Error('Choose between 1 and 12 week assignment banks.');
  const weeks = new Set<number>();
  for (const bank of banks as AssignmentBank[]) {
    if (!bank || !Number.isInteger(bank.week_number) || bank.week_number < 1 || bank.week_number > 12) throw new Error('A bank has an invalid week number.');
    if (weeks.has(bank.week_number)) throw new Error(`Week ${bank.week_number} appears more than once in the selected files.`);
    weeks.add(bank.week_number);
    if (!bank.title?.trim() || !bank.source_file?.trim() || bank.question_count !== 15 || !Array.isArray(bank.questions) || bank.questions.length !== 15) {
      throw new Error(`Week ${bank.week_number} must include its PDF name and exactly 15 questions.`);
    }
    if (bank.validation_errors?.length) throw new Error(`Week ${bank.week_number} contains extraction issues: ${bank.validation_errors.join('; ')}`);
    for (const [index, question] of bank.questions.entries()) {
      if (question.question_number !== index + 1 || !['single', 'multiple'].includes(question.question_type)
        || !question.question_text?.trim() || !Array.isArray(question.options) || question.options.length !== 4
        || question.options.some((option) => !option?.trim()) || !question.explanation?.trim()
        || !Array.isArray(question.correct_options) || !question.correct_options.length
        || question.correct_options.some((answer) => !['A', 'B', 'C', 'D'].includes(answer))) {
        throw new Error(`Week ${bank.week_number}, question ${index + 1} is incomplete or invalid.`);
      }
      if ((question.question_type === 'single' && question.correct_options.length !== 1)
        || (question.question_type === 'multiple' && question.correct_options.length < 2)
        || new Set(question.correct_options).size !== question.correct_options.length) {
        throw new Error(`Week ${bank.week_number}, question ${index + 1} answer key does not match its question type.`);
      }
    }
  }
  return (banks as AssignmentBank[]).sort((left, right) => left.week_number - right.week_number);
}

export function AdminAssignmentsPage() {
  const [rows, setRows] = useState<ManagedAssignment[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    setLoading(true);
    try {
      setRows(await fetchAdminNptelAssignments() as ManagedAssignment[]);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load assignment management.');
    } finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  async function importBanks(event: React.FormEvent) {
    event.preventDefault();
    if (!files.length || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const banks: AssignmentBank[] = [];
      for (const file of files) {
        const parsed: unknown = JSON.parse(await file.text());
        banks.push(...validateBanks(parsed));
      }
      const uniqueBanks = validateBanks(banks);
      const result = await adminImportNptelAssignments(uniqueBanks);
      setNotice(`Import complete: ${result.imported_weeks} week(s) added and published; ${result.already_present_weeks} already-present week(s) skipped.`);
      setFiles([]);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to import assignment banks.');
    } finally { setSaving(false); }
  }

  async function togglePublished(row: ManagedAssignment) {
    setSaving(true);
    setError('');
    try {
      await setNptelAssignmentPublished(row.id, !row.is_published);
      setNotice(`Week ${row.week?.week_number ?? ''} assignment ${row.is_published ? 'unpublished' : 'published'}.`);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update assignment visibility.');
    } finally { setSaving(false); }
  }

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div><p className="mb-1 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-indigo-600"><BookCheck className="h-4 w-4" /> Course content</p><h1 className="text-2xl font-bold text-slate-900">NPTEL Assignments</h1><p className="mt-1 text-sm text-slate-500">Import solution-PDF question banks, protect answer keys, and manage week-wise publication.</p></div>
        <Button size="sm" variant="secondary" disabled={loading || saving} onClick={() => void load()}><RefreshCw className="h-4 w-4" /> Refresh</Button>
      </header>
      {error && <div className="mb-4"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {notice && <div className="mb-4"><AuthMessage kind="success">{notice}</AuthMessage></div>}

      <Card className="mb-6">
        <h2 className="mb-1 font-semibold text-slate-900">Import assignment question banks</h2>
        <p className="mb-4 text-sm leading-relaxed text-slate-500">Select the combined 12-week JSON file, or select individual week JSON files. The import checks 15 questions per week, all four options, MCQ/MSQ answer keys and explanations. Validated banks are published together; the correct answers remain server-side until students check them.</p>
        <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(event) => void importBanks(event)}>
          <label className="min-w-0 flex-1 text-sm text-slate-700">Assignment bank JSON
            <input type="file" required multiple accept="application/json,.json" className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" onChange={(event) => setFiles(Array.from(event.target.files ?? []))} />
          </label>
          <Button disabled={saving || !files.length}><FileUp className="h-4 w-4" /> {saving ? 'Validating and importing…' : `Import and publish${files.length ? ` (${files.length} file${files.length === 1 ? '' : 's'})` : ''}`}</Button>
        </form>
      </Card>

      <section aria-labelledby="assignment-list-title">
        <div className="mb-3 flex items-center justify-between"><div><h2 id="assignment-list-title" className="font-semibold text-slate-900">Published and draft assignments</h2><p className="text-xs text-slate-500">{rows.length} of 12 week assignments configured</p></div></div>
        {loading ? <div role="status" className="flex justify-center gap-2 py-10 text-sm text-slate-500"><LoaderCircle className="h-5 w-5 animate-spin" /> Loading assignments…</div>
          : rows.length === 0 ? <Card className="py-10 text-center text-sm text-slate-500">No NPTEL assignment banks imported yet.</Card>
            : <div className="space-y-3">{[...rows].sort((a,b)=>(a.week?.week_number??0)-(b.week?.week_number??0)).map((row) => <Card key={row.id} className="flex flex-wrap items-center justify-between gap-4 p-4"><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Week {row.week?.week_number ?? '—'} · {row.is_published ? 'Published' : 'Draft'}</p><h3 className="mt-1 font-semibold text-slate-900">{row.title}</h3><p className="mt-1 break-all text-xs text-slate-500">{row.source_file_name} · {row.question_count} questions · updated {new Date(row.updated_at).toLocaleDateString()}</p></div><Button size="sm" variant={row.is_published ? 'secondary' : 'primary'} disabled={saving || row.question_count !== 15} onClick={() => void togglePublished(row)}>{row.is_published ? 'Unpublish' : 'Publish'}</Button></Card>)}</div>}
      </section>
    </div>
  );
}
