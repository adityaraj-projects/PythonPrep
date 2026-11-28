import { useEffect, useMemo, useState } from 'react';
import { Check, FileUp, LoaderCircle, Plus, Send, Sparkles, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { supabase } from '../../lib/supabase';
import type { Difficulty } from '../../features/practice/types';

type QuestionStatus = 'draft' | 'approved' | 'rejected' | 'published';
interface Week { id: string; week_number: number; title: string }
interface Topic { id: string; week_id: string; title: string }
interface Question {
  id: string;
  week_id: string;
  topic_id: string | null;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: 'A' | 'B' | 'C' | 'D';
  explanation: string;
  difficulty: Difficulty;
  review_status: QuestionStatus;
  is_published: boolean;
  source_material_id: string | null;
  source_page: number | null;
}
interface QuestionBankRow {
  question_id: string;
  week_number: number;
  topic_name: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: 'A' | 'B' | 'C' | 'D';
  explanation: string;
  difficulty: Difficulty;
  source_material_name: string;
  source_page: number;
  is_published: false;
  review_status: 'draft';
}

const questionFields = 'id, week_id, topic_id, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, difficulty, review_status, is_published, source_material_id, source_page';

export const AdminMCQsPage: React.FC = () => {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [weeks, setWeeks] = useState<Week[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [filter, setFilter] = useState<'all' | QuestionStatus>('all');
  const [weekFilter, setWeekFilter] = useState('all');
  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importFiles, setImportFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({
    week_id: '', topic_id: '', question_text: '', option_a: '', option_b: '',
    option_c: '', option_d: '', correct_option: 'A' as Question['correct_option'],
    explanation: '', difficulty: 'medium' as Difficulty,
  });

  async function load() {
    if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return; }
    const [questionResult, weekResult, topicResult] = await Promise.all([
      supabase.from('questions').select(questionFields).order('created_at', { ascending: false }),
      supabase.from('weeks').select('id, week_number, title').order('week_number'),
      supabase.from('topics').select('id, week_id, title').order('display_order'),
    ]);
    const queryError = questionResult.error ?? weekResult.error ?? topicResult.error;
    if (queryError) setError(`Unable to load MCQs: ${queryError.message}`);
    else {
      setQuestions((questionResult.data ?? []) as Question[]);
      setWeeks((weekResult.data ?? []) as Week[]);
      setTopics((topicResult.data ?? []) as Topic[]);
    }
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  const visible = useMemo(() => questions.filter((question) =>
    (filter === 'all' || question.review_status === filter)
      && (weekFilter === 'all' || question.week_id === weekFilter)), [filter, questions, weekFilter]);
  const eligibleTopics = topics.filter((topic) => topic.week_id === form.week_id);

  async function importQuestionBankFile(importFile: File): Promise<{ weekNumber: number; count: number }> {
    if (!supabase) throw new Error('Supabase is not configured.');
    try {
      const parsed: unknown = JSON.parse(await importFile.text());
      if (!Array.isArray(parsed) || parsed.length !== 100) {
        throw new Error('Choose one week JSON file containing exactly 100 questions.');
      }
      if (parsed.some((row) => !row || typeof row !== 'object' || Array.isArray(row))) {
        throw new Error('Every question entry must be a JSON object.');
      }
      const rows = parsed as QuestionBankRow[];
      const weekNumber = rows[0]?.week_number;
      if (!Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > 12
        || rows.some((row) => row.week_number !== weekNumber)) {
        throw new Error('The file must contain questions for exactly one valid week.');
      }
      const week = weeks.find((item) => item.week_number === weekNumber);
      if (!week) throw new Error(`Week ${weekNumber} is not present in the website database.`);
      const normalize = (value: string) => value.toLocaleLowerCase('en')
        .replace(/\u2212|\u2013/g, '-')
        .replace(/[^a-z0-9-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const topicsByName = new Map(topics.filter((topic) => topic.week_id === week.id)
        .map((topic) => [normalize(topic.title), topic.id]));

      const difficultyCounts = { easy: 0, medium: 0, hard: 0 };
      const seenIds = new Set<string>();
      const seenStems = new Set<string>();
      for (const [index, row] of rows.entries()) {
        if (!row || typeof row !== 'object') throw new Error(`Question ${index + 1} is not an object.`);
        if (row.question_id !== `DP-W${String(weekNumber).padStart(2, '0')}-${String(index + 1).padStart(3, '0')}`) {
          throw new Error(`Question ${index + 1} has a missing or out-of-order question ID.`);
        }
        if (seenIds.has(row.question_id)) throw new Error(`Duplicate question ID: ${row.question_id}`);
        seenIds.add(row.question_id);
        for (const field of ['topic_name', 'question_text', 'explanation', 'source_material_name'] as const) {
          if (typeof row[field] !== 'string' || !row[field].trim()) throw new Error(`Question ${index + 1} is missing ${field}.`);
        }
        if (!['A', 'B', 'C', 'D'].includes(row.correct_option)) throw new Error(`Question ${index + 1} has an invalid correct option.`);
        if (!['easy', 'medium', 'hard'].includes(row.difficulty)) throw new Error(`Question ${index + 1} has an invalid difficulty.`);
        if (!Number.isInteger(row.source_page) || row.source_page < 1) throw new Error(`Question ${index + 1} has an invalid source page.`);
        if (row.is_published !== false || row.review_status !== 'draft') throw new Error(`Question ${index + 1} must be marked unpublished and draft.`);
        const options = [row.option_a, row.option_b, row.option_c, row.option_d];
        if (options.some((option) => typeof option !== 'string' || !option.trim())
          || new Set(options.map(normalize)).size !== 4) {
          throw new Error(`Question ${index + 1} must have four distinct, non-empty options.`);
        }
        const stem = normalize(row.question_text);
        if (seenStems.has(stem)) throw new Error(`The file repeats a question stem: ${row.question_id}`);
        seenStems.add(stem);
        difficultyCounts[row.difficulty] += 1;
      }
      if (difficultyCounts.easy !== 30 || difficultyCounts.medium !== 40 || difficultyCounts.hard !== 30) {
        throw new Error('The file must have 30 easy, 40 medium, and 30 hard questions.');
      }

      const existingStems = new Set(questions.filter((question) => question.week_id === week.id)
        .map((question) => normalize(question.question_text)));
      const existingDuplicate = rows.find((row) => existingStems.has(normalize(row.question_text)));
      if (existingDuplicate) throw new Error(`This question already exists in Week ${weekNumber}: ${existingDuplicate.question_id}`);

      const materialResult = await supabase.from('materials').select('id, file_name').eq('week_id', week.id);
      if (materialResult.error) throw new Error(`Unable to resolve Week ${weekNumber} PDFs: ${materialResult.error.message}`);
      const materialsByName = new Map<string, string>();
      for (const material of materialResult.data ?? []) {
        if (material.file_name) {
          if (materialsByName.has(material.file_name)) throw new Error(`More than one Week ${weekNumber} material has the filename ${material.file_name}.`);
          materialsByName.set(material.file_name, material.id);
        }
      }
      const sourceMaterialIds = [...new Set(rows.map((row) => materialsByName.get(row.source_material_name)).filter((id): id is string => Boolean(id)))];
      const missingMaterial = rows.find((row) => !materialsByName.has(row.source_material_name));
      if (missingMaterial) throw new Error(`Upload the source PDF first: ${missingMaterial.source_material_name}`);
      const extractionResult = await supabase.from('material_extractions')
        .select('material_id, status, extracted_pages')
        .in('material_id', sourceMaterialIds);
      if (extractionResult.error) throw new Error(`Unable to check PDF page extractions: ${extractionResult.error.message}`);
      const extractions = new Map((extractionResult.data ?? []).map((item) => [item.material_id, item]));
      const validatedRows = rows.map((row) => {
        const sourceMaterialId = materialsByName.get(row.source_material_name)!;
        const extraction = extractions.get(sourceMaterialId);
        const pages = Array.isArray(extraction?.extracted_pages) ? extraction.extracted_pages as Array<{ page: number; text: string }> : [];
        const page = pages.find((item) => item.page === row.source_page);
        if (extraction?.status !== 'ready' || !page?.text?.trim() || page.text.trim().length < 80) {
          throw new Error(`${row.source_material_name}, page ${row.source_page} is missing readable extracted text.`);
        }
        return { row, sourceMaterialId };
      });

      const missingTopicNames = [...new Set(rows.map((row) => row.topic_name.trim()))]
        .filter((name) => !topicsByName.has(normalize(name)));
      if (missingTopicNames.length) {
        const firstDisplayOrder = topicsByName.size + 1;
        const { data: insertedTopics, error: topicsError } = await supabase.from('topics').insert(
          missingTopicNames.map((name, index) => ({
            week_id: week.id,
            title: name,
            description: `Topic imported from the Week ${weekNumber} question bank.`,
            display_order: firstDisplayOrder + index,
          })),
        ).select('id, title');
        if (topicsError) throw new Error(`Unable to add Week ${weekNumber} topics: ${topicsError.message}`);
        for (const topic of insertedTopics ?? []) topicsByName.set(normalize(topic.title), topic.id);
      }

      const insertRows = validatedRows.map(({ row, sourceMaterialId }) => {
        return {
          week_id: week.id,
          topic_id: topicsByName.get(normalize(row.topic_name))!,
          question_text: row.question_text.trim(),
          option_a: row.option_a.trim(),
          option_b: row.option_b.trim(),
          option_c: row.option_c.trim(),
          option_d: row.option_d.trim(),
          correct_option: row.correct_option,
          explanation: row.explanation.trim(),
          difficulty: row.difficulty,
          source_material_id: sourceMaterialId,
          source_page: row.source_page,
          is_published: true,
          review_status: 'published',
        };
      });
      const { error: insertError } = await supabase.from('questions').insert(insertRows);
      if (insertError) throw new Error(`Unable to import published questions: ${insertError.message}`);
      return { weekNumber, count: insertRows.length };
    } catch (reason) {
      throw new Error(`${importFile.name}: ${reason instanceof Error ? reason.message : 'Unable to import this question bank.'}`);
    }
  }

  async function importQuestionBank(event: React.FormEvent) {
    event.preventDefault();
    if (!supabase || !importFiles.length) return;
    setSaving(true);
    setError('');
    setNotice('');
    const imported: Array<{ weekNumber: number; count: number }> = [];
    try {
      const orderedFiles = [...importFiles].sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true }));
      const seenWeeks = new Set<number>();
      for (const file of orderedFiles) {
        const parsed = JSON.parse(await file.text()) as QuestionBankRow[];
        const weekNumber = parsed[0]?.week_number;
        if (seenWeeks.has(weekNumber)) throw new Error(`More than one selected file contains Week ${weekNumber}.`);
        seenWeeks.add(weekNumber);
        imported.push(await importQuestionBankFile(file));
      }
      const total = imported.reduce((sum, item) => sum + item.count, 0);
      setNotice(`Imported and published ${total} questions across ${imported.length} week(s).`);
      setImportFiles([]);
      setShowImport(false);
      await load();
    } catch (reason) {
      const completed = imported.length ? `${imported.length} bank(s) imported before the error. ` : '';
      setError(`${completed}${reason instanceof Error ? reason.message : 'Unable to import the selected question banks.'}`);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function createManualDraft(event: React.FormEvent) {
    event.preventDefault();
    if (!supabase || !form.week_id) return;
    setSaving(true);
    setError('');
    const { error: insertError } = await supabase.from('questions').insert({
      week_id: form.week_id,
      topic_id: form.topic_id || null,
      question_text: form.question_text.trim(),
      option_a: form.option_a.trim(),
      option_b: form.option_b.trim(),
      option_c: form.option_c.trim(),
      option_d: form.option_d.trim(),
      correct_option: form.correct_option,
      explanation: form.explanation.trim(),
      difficulty: form.difficulty,
      is_published: false,
      review_status: 'draft',
    });
    if (insertError) setError(`Unable to create draft: ${insertError.message}`);
    else {
      setNotice('Manual MCQ saved as an unpublished draft.');
      setShowCreate(false);
      setForm({ week_id: '', topic_id: '', question_text: '', option_a: '', option_b: '', option_c: '', option_d: '', correct_option: 'A', explanation: '', difficulty: 'medium' });
      await load();
    }
    setSaving(false);
  }

  async function updateQuestion(question: Question, changes: Partial<Question>) {
    if (!supabase) return;
    setSaving(true);
    setError('');
    const next = { ...question, ...changes };
    const { error: updateError } = await supabase.from('questions').update({
      week_id: next.week_id,
      topic_id: next.topic_id,
      question_text: next.question_text.trim(),
      option_a: next.option_a.trim(),
      option_b: next.option_b.trim(),
      option_c: next.option_c.trim(),
      option_d: next.option_d.trim(),
      correct_option: next.correct_option,
      explanation: next.explanation.trim(),
      difficulty: next.difficulty,
      review_status: next.review_status,
      is_published: next.is_published,
    }).eq('id', question.id);
    if (updateError) setError(`Unable to update question: ${updateError.message}`);
    else {
      setQuestions((rows) => rows.map((row) => row.id === question.id ? next : row));
      setNotice('Question updated.');
    }
    setSaving(false);
  }

  async function setStatus(question: Question, status: QuestionStatus) {
    const isPublished = status === 'published';
    await updateQuestion(question, { review_status: status, is_published: isPublished });
  }

  async function bulkStatus(status: 'approved' | 'published') {
    if (!supabase) return;
    const eligible = visible.filter((question) =>
      status === 'approved' ? question.review_status === 'draft' : question.review_status === 'approved');
    if (!eligible.length) return;
    setSaving(true);
    const { error: updateError } = await supabase.from('questions').update({
      review_status: status,
      is_published: status === 'published',
    }).in('id', eligible.map((question) => question.id));
    if (updateError) setError(`Unable to bulk update questions: ${updateError.message}`);
    else {
      setNotice(`${eligible.length} questions ${status}.`);
      await load();
    }
    setSaving(false);
  }

  async function publishWeeksTwoToSix() {
    if (!supabase) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const targetWeeks = weeks.filter((week) => week.week_number >= 2 && week.week_number <= 6);
      if (targetWeeks.length !== 5) throw new Error('Weeks 2–6 are not all present in the course database.');
      const weekIds = targetWeeks.map((week) => week.id);
      const { data, error: queryError } = await supabase.from('questions')
        .select('id, week_id, topic_id, difficulty, review_status, source_material_id, source_page')
        .in('week_id', weekIds);
      if (queryError) throw new Error(`Unable to validate Weeks 2–6: ${queryError.message}`);
      const rows = data ?? [];
      if (rows.length !== 500) throw new Error(`Expected 500 questions across Weeks 2–6; found ${rows.length}. Nothing was published.`);
      for (const week of targetWeeks) {
        const weekRows = rows.filter((row) => row.week_id === week.id);
        if (weekRows.length !== 100) throw new Error(`Week ${week.week_number} has ${weekRows.length} questions; expected 100. Nothing was published.`);
        if (weekRows.some((row) => !row.topic_id)) throw new Error(`Week ${week.week_number} has questions without a topic. Nothing was published.`);
        if (weekRows.some((row) => !row.source_material_id || !row.source_page)) throw new Error(`Week ${week.week_number} has questions without a source PDF page. Nothing was published.`);
        if (weekRows.some((row) => row.review_status === 'rejected')) throw new Error(`Week ${week.week_number} contains rejected questions. Nothing was published.`);
        const counts = { easy: 0, medium: 0, hard: 0 };
        for (const row of weekRows) if (row.difficulty in counts) counts[row.difficulty as keyof typeof counts] += 1;
        if (counts.easy !== 30 || counts.medium !== 40 || counts.hard !== 30) {
          throw new Error(`Week ${week.week_number} difficulty split is ${counts.easy}/${counts.medium}/${counts.hard}; expected 30/40/30. Nothing was published.`);
        }
      }
      const { error: updateError } = await supabase.from('questions').update({
        review_status: 'published',
        is_published: true,
      }).in('id', rows.map((row) => row.id));
      if (updateError) throw new Error(`Unable to publish Weeks 2–6: ${updateError.message}`);

      const { data: catalogData, error: catalogError } = await supabase.rpc('get_practice_catalog');
      if (catalogError) throw new Error(`Questions were published, but the student catalog check failed: ${catalogError.message}`);
      const catalog = catalogData as { weeks?: Array<{ week_number: number; question_count: number }> } | null;
      const missing = targetWeeks.filter((week) =>
        (catalog?.weeks ?? []).find((item) => item.week_number === week.week_number)?.question_count !== 100);
      if (missing.length) throw new Error(`Questions were published, but student-visible counts need checking for Weeks ${missing.map((week) => week.week_number).join(', ')}.`);
      setNotice('Weeks 2–6 published: 100 questions per week (500 total). Student catalog verified at 100 per week.');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to publish Weeks 2–6.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteDraft(question: Question) {
    if (!supabase || question.review_status !== 'draft'
      || !window.confirm('Delete this draft? Questions referenced by student attempts cannot be deleted.')) return;
    const { error: deleteError } = await supabase.from('questions').delete().eq('id', question.id);
    if (deleteError) setError(`Unable to delete question: ${deleteError.message}`);
    else setQuestions((rows) => rows.filter((row) => row.id !== question.id));
  }

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-2xl font-bold text-slate-900">MCQ Management</h1><p className="mt-1 text-sm text-slate-500">Week question banks publish together after topic, source, and count checks.</p></div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setShowImport((current) => !current)}><FileUp className="h-4 w-4" /> Import week JSON</Button>
          <Button size="sm" disabled={saving} onClick={() => void publishWeeksTwoToSix()}><Send className="h-4 w-4" /> {saving ? 'Checking…' : 'Publish Weeks 2–6 (500)'}</Button>
          <Link to="/admin/generate" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-indigo-700"><Sparkles className="h-4 w-4" /> Generate from materials</Link>
          <Button size="sm" onClick={() => setShowCreate((current) => !current)}><Plus className="h-4 w-4" /> Manual MCQ</Button>
        </div>
      </header>
      {error && <div className="mb-4"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {notice && <div className="mb-4"><AuthMessage kind="success">{notice}</AuthMessage></div>}

      {showImport && (
        <Card className="mb-5">
          <h2 className="mb-2 font-semibold text-slate-900">Import a week question bank</h2>
          <p className="mb-3 text-sm text-slate-600">Select one or more 100-question week JSON files. Source PDFs must already be uploaded and have readable extracted pages. Missing topic names are created automatically; validated imports publish immediately.</p>
          <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={(event) => void importQuestionBank(event)}>
            <label className="flex-1 text-sm text-slate-700">Question bank JSON
              <input required type="file" multiple accept="application/json,.json" className="mt-1 block w-full rounded border border-slate-300 px-3 py-2 text-sm" onChange={(event) => setImportFiles(Array.from(event.target.files ?? []))} />
            </label>
            <Button disabled={saving || !importFiles.length}>{saving ? 'Importing…' : 'Import and publish'}</Button>
          </form>
        </Card>
      )}

      {showCreate && (
        <Card className="mb-5">
          <h2 className="mb-3 font-semibold text-slate-900">Create unpublished MCQ draft</h2>
          <form className="grid gap-3 md:grid-cols-2" onSubmit={(event) => void createManualDraft(event)}>
            <label className="text-sm text-slate-700">Week<select required className="mt-1 w-full rounded border px-3 py-2" value={form.week_id} onChange={(event) => setForm((value) => ({ ...value, week_id: event.target.value, topic_id: '' }))}><option value="">Select week</option>{weeks.map((week) => <option key={week.id} value={week.id}>Week {week.week_number}: {week.title}</option>)}</select></label>
            <label className="text-sm text-slate-700">Topic<select className="mt-1 w-full rounded border px-3 py-2" value={form.topic_id} onChange={(event) => setForm((value) => ({ ...value, topic_id: event.target.value }))}><option value="">Entire week</option>{eligibleTopics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}</select></label>
            <textarea required maxLength={10000} aria-label="Question" className="rounded border px-3 py-2 md:col-span-2" placeholder="Question statement" value={form.question_text} onChange={(event) => setForm((value) => ({ ...value, question_text: event.target.value }))} />
            {(['a', 'b', 'c', 'd'] as const).map((option) => <input required key={option} aria-label={`Option ${option.toUpperCase()}`} className="rounded border px-3 py-2" placeholder={`Option ${option.toUpperCase()}`} value={form[`option_${option}`]} onChange={(event) => setForm((value) => ({ ...value, [`option_${option}`]: event.target.value }))} />)}
            <label className="text-sm text-slate-700">Correct option<select className="mt-1 w-full rounded border px-3 py-2" value={form.correct_option} onChange={(event) => setForm((value) => ({ ...value, correct_option: event.target.value as Question['correct_option'] }))}>{['A', 'B', 'C', 'D'].map((option) => <option key={option}>{option}</option>)}</select></label>
            <label className="text-sm text-slate-700">Difficulty<select className="mt-1 w-full rounded border px-3 py-2" value={form.difficulty} onChange={(event) => setForm((value) => ({ ...value, difficulty: event.target.value as Difficulty }))}>{['easy', 'medium', 'hard'].map((level) => <option key={level}>{level}</option>)}</select></label>
            <textarea required aria-label="Explanation" className="rounded border px-3 py-2 md:col-span-2" placeholder="Explanation" value={form.explanation} onChange={(event) => setForm((value) => ({ ...value, explanation: event.target.value }))} />
            <div className="md:col-span-2"><Button disabled={saving}>Save draft</Button></div>
          </form>
        </Card>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="text-sm text-slate-600">Week
          <select className="ml-2 rounded-lg border border-slate-300 bg-white px-3 py-2" value={weekFilter} onChange={(event) => setWeekFilter(event.target.value)}>
            <option value="all">All weeks</option>
            {weeks.map((week) => <option key={week.id} value={week.id}>Week {week.week_number}: {week.title}</option>)}
          </select>
        </label>
        <label className="text-sm text-slate-600">Status
          <select className="ml-2 rounded-lg border border-slate-300 bg-white px-3 py-2" value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}>
            {['all', 'draft', 'approved', 'rejected', 'published'].map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <Button size="sm" variant="secondary" disabled={saving || !visible.some((question) => question.review_status === 'draft')} onClick={() => void bulkStatus('approved')}><Check className="h-4 w-4" /> Bulk approve drafts</Button>
        <Button size="sm" disabled={saving || !visible.some((question) => question.review_status === 'approved')} onClick={() => void bulkStatus('published')}><Send className="h-4 w-4" /> Publish approved</Button>
      </div>

      {loading ? <div role="status" className="flex justify-center gap-2 py-12 text-sm text-slate-500"><LoaderCircle className="h-5 w-5 animate-spin" /> Loading questions…</div>
        : visible.length === 0 ? <Card className="py-10 text-center text-sm text-slate-500">No questions in this review state.</Card>
          : <div className="space-y-4">{visible.map((question) => {
            const week = weeks.find((item) => item.id === question.week_id);
            return (
              <Card key={question.id}>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase text-slate-500">Week {week?.week_number ?? '—'} · {question.review_status}{question.is_published ? ' · visible to students' : ''}</p>
                  {question.source_material_id && <p className="text-xs text-slate-500">Source material · page {question.source_page ?? 'not specified'}</p>}
                </div>
                <textarea aria-label="Question text" className="mb-3 w-full rounded border border-slate-300 px-3 py-2 text-sm font-medium" value={question.question_text} onChange={(event) => setQuestions((rows) => rows.map((row) => row.id === question.id ? { ...row, question_text: event.target.value } : row))} />
                <div className="grid gap-2 sm:grid-cols-2">{(['a', 'b', 'c', 'd'] as const).map((letter) => <label key={letter} className="text-xs text-slate-500">Option {letter.toUpperCase()}<input aria-label={`Edit option ${letter.toUpperCase()}`} className="mt-1 w-full rounded border px-2 py-1.5 text-sm" value={question[`option_${letter}`]} onChange={(event) => setQuestions((rows) => rows.map((row) => row.id === question.id ? { ...row, [`option_${letter}`]: event.target.value } : row))} /></label>)}</div>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  <label className="text-xs text-slate-500">Correct answer<select className="mt-1 w-full rounded border px-2 py-1.5 text-sm" value={question.correct_option} onChange={(event) => setQuestions((rows) => rows.map((row) => row.id === question.id ? { ...row, correct_option: event.target.value as Question['correct_option'] } : row))}>{['A', 'B', 'C', 'D'].map((option) => <option key={option}>{option}</option>)}</select></label>
                  <label className="text-xs text-slate-500">Difficulty<select className="mt-1 w-full rounded border px-2 py-1.5 text-sm" value={question.difficulty} onChange={(event) => setQuestions((rows) => rows.map((row) => row.id === question.id ? { ...row, difficulty: event.target.value as Difficulty } : row))}>{['easy', 'medium', 'hard'].map((level) => <option key={level}>{level}</option>)}</select></label>
                  <label className="text-xs text-slate-500">Topic<select className="mt-1 w-full rounded border px-2 py-1.5 text-sm" value={question.topic_id ?? ''} onChange={(event) => setQuestions((rows) => rows.map((row) => row.id === question.id ? { ...row, topic_id: event.target.value || null } : row))}><option value="">Entire week</option>{topics.filter((topic) => topic.week_id === question.week_id).map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}</select></label>
                </div>
                <textarea aria-label="Explanation" className="mt-3 w-full rounded border border-slate-300 px-3 py-2 text-sm" value={question.explanation} onChange={(event) => setQuestions((rows) => rows.map((row) => row.id === question.id ? { ...row, explanation: event.target.value } : row))} />
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" disabled={saving} onClick={() => void updateQuestion(question, {})}>Save edits</Button>
                  {question.review_status === 'draft' && <Button size="sm" disabled={saving} onClick={() => void setStatus(question, 'approved')}><Check className="h-4 w-4" /> Approve</Button>}
                  {question.review_status === 'approved' && <Button size="sm" disabled={saving} onClick={() => void setStatus(question, 'published')}><Send className="h-4 w-4" /> Publish</Button>}
                  {(question.review_status === 'draft' || question.review_status === 'approved') && <Button size="sm" variant="secondary" disabled={saving} onClick={() => void setStatus(question, 'rejected')}><X className="h-4 w-4" /> Reject</Button>}
                  {question.review_status === 'draft' && <Button size="sm" variant="danger" onClick={() => void deleteDraft(question)}><Trash2 className="h-4 w-4" /> Delete draft</Button>}
                </div>
              </Card>
            );
          })}</div>}
    </div>
  );
};
