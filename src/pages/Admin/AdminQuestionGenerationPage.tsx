import { useEffect, useMemo, useState } from 'react';
import { LoaderCircle, Sparkles } from 'lucide-react';
import { useAuth } from '../../auth/useAuth';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { validateGeneratedMcqs } from '../../features/questions/validateGeneratedMcqs';
import { supabase } from '../../lib/supabase';

interface Week { id: string; week_number: number; title: string }
interface Topic { id: string; week_id: string; title: string }
interface Material { id: string; week_id: string; topic_id: string | null; title: string; file_name: string | null }
interface Extraction { material_id: string; status: string }

export const AdminQuestionGenerationPage: React.FC = () => {
  const { user } = useAuth();
  const [weeks, setWeeks] = useState<Week[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [readyIds, setReadyIds] = useState<string[]>([]);
  const [weekId, setWeekId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [selectedMaterials, setSelectedMaterials] = useState<string[]>([]);
  const [questionCount, setQuestionCount] = useState(5);
  const [difficulty, setDifficulty] = useState({ easy: 2, medium: 2, hard: 1 });
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return; }
    void Promise.all([
      supabase.from('weeks').select('id, week_number, title').order('week_number'),
      supabase.from('topics').select('id, week_id, title').order('display_order'),
      supabase.from('materials').select('id, week_id, topic_id, title, file_name'),
      supabase.from('material_extractions').select('material_id, status'),
    ]).then(([weekResult, topicResult, materialResult, extractionResult]) => {
      if (!active) return;
      const failed = [weekResult.error, topicResult.error, materialResult.error, extractionResult.error].find(Boolean);
      if (failed) setError(`Unable to load source materials: ${failed.message}`);
      else {
        setWeeks((weekResult.data ?? []) as Week[]);
        setTopics((topicResult.data ?? []) as Topic[]);
        setMaterials((materialResult.data ?? []) as Material[]);
        setReadyIds(((extractionResult.data ?? []) as Extraction[]).filter((row) => row.status === 'ready').map((row) => row.material_id));
      }
      setLoading(false);
    }).catch((reason: unknown) => {
      if (active) { setError(reason instanceof Error ? reason.message : 'Unable to load question-generation sources.'); setLoading(false); }
    });
    return () => { active = false; };
  }, []);

  const allowedTopics = topics.filter((topic) => topic.week_id === weekId);
  const allowedMaterials = materials.filter((material) =>
    material.week_id === weekId && readyIds.includes(material.id)
      && (!topicId || !material.topic_id || material.topic_id === topicId));
  const selectedSum = useMemo(() => difficulty.easy + difficulty.medium + difficulty.hard, [difficulty]);

  function setDifficultyCount(level: keyof typeof difficulty, value: number) {
    setDifficulty((current) => ({ ...current, [level]: Math.max(0, Math.min(30, value)) }));
  }

  async function generate(event: React.FormEvent) {
    event.preventDefault();
    if (!supabase || !user || selectedMaterials.length === 0 || selectedSum !== questionCount) return;
    setGenerating(true);
    setError('');
    setNotice('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('generate-mcqs', {
        body: {
          week_id: weekId,
          topic_id: topicId || null,
          material_ids: selectedMaterials,
          question_count: questionCount,
          difficulty_counts: difficulty,
        },
      });
      if (invokeError) throw invokeError;
      const response = data as { questions?: unknown; error?: string } | null;
      if (response?.error) throw new Error(response.error);
      const questions = validateGeneratedMcqs(response?.questions, selectedMaterials);
      if (questions.length !== questionCount) throw new Error('The generator did not return the requested question count.');
      const { error: insertError } = await supabase.from('questions').insert(questions.map((question) => ({
        week_id: weekId,
        topic_id: topicId || null,
        question_text: question.question_text,
        option_a: question.option_a,
        option_b: question.option_b,
        option_c: question.option_c,
        option_d: question.option_d,
        correct_option: question.correct_option,
        explanation: question.explanation,
        difficulty: question.difficulty,
        source_material_id: question.source_material_id,
        source_page: question.source_page,
        generated_by: user.id,
        is_published: false,
        review_status: 'draft',
      })));
      if (insertError) throw insertError;
      setNotice(`${questions.length} source-linked drafts saved. They are not published; review them in MCQ Review.`);
      setSelectedMaterials([]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to generate question drafts.');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Generate MCQ Drafts</h1>
        <p className="mt-1 text-sm text-slate-500">Questions are generated only from selected, readable source text and always enter the review queue as drafts.</p>
      </header>
      {error && <div className="mb-4"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {notice && <div className="mb-4"><AuthMessage kind="success">{notice}</AuthMessage></div>}
      <Card>
        {loading ? <div role="status" className="flex justify-center gap-2 py-10 text-sm text-slate-500"><LoaderCircle className="h-5 w-5 animate-spin" /> Loading sources…</div> : (
          <form className="space-y-4" onSubmit={(event) => void generate(event)}>
            <label className="block text-sm text-slate-700">Week
              <select required className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" value={weekId} onChange={(event) => { setWeekId(event.target.value); setTopicId(''); setSelectedMaterials([]); }}>
                <option value="">Select a week</option>{weeks.map((week) => <option key={week.id} value={week.id}>Week {week.week_number}: {week.title}</option>)}
              </select>
            </label>
            <label className="block text-sm text-slate-700">Topic (optional; blank means whole week)
              <select className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" value={topicId} onChange={(event) => { setTopicId(event.target.value); setSelectedMaterials([]); }} disabled={!weekId}>
                <option value="">Entire week</option>{allowedTopics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}
              </select>
            </label>
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-slate-700">Readable source materials</legend>
              {allowedMaterials.length ? <div className="space-y-2">{allowedMaterials.map((material) => (
                <label key={material.id} className="flex items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm text-slate-700">
                  <input type="checkbox" checked={selectedMaterials.includes(material.id)} onChange={(event) => setSelectedMaterials((current) => event.target.checked ? [...current, material.id] : current.filter((id) => id !== material.id))} />
                  <span>{material.title} <span className="text-xs text-slate-400">{material.file_name}</span></span>
                </label>
              ))}</div> : <p className="text-sm text-slate-500">No extracted text is ready for this selection. Upload/process a text-based PDF or plain-text resource first. Scanned PDFs require OCR.</p>}
            </fieldset>
            <label className="block text-sm text-slate-700">Number of questions (1–30)
              <input type="number" min={1} max={30} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" value={questionCount} onChange={(event) => setQuestionCount(Number(event.target.value))} />
            </label>
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-slate-700">Difficulty distribution (must sum to {questionCount}; selected: {selectedSum})</legend>
              <div className="grid gap-3 sm:grid-cols-3">
                {(['easy', 'medium', 'hard'] as const).map((level) => <label key={level} className="text-sm capitalize text-slate-600">{level}<input type="number" min={0} max={questionCount} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" value={difficulty[level]} onChange={(event) => setDifficultyCount(level, Number(event.target.value))} /></label>)}
              </div>
            </fieldset>
            <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">AI service credentials are configured only as Edge Function secrets. If missing, generation reports a configuration error; no mock or fabricated questions are created.</div>
            <Button type="submit" disabled={generating || selectedMaterials.length === 0 || selectedSum !== questionCount || !weekId}>
              {generating ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Generating…</> : <><Sparkles className="h-4 w-4" /> Generate reviewable drafts</>}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
};
