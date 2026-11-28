import { useEffect, useState } from 'react';
import { BookOpen, ClipboardList, FileText, LoaderCircle, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Card } from '../../components/common/Card';
import { supabase } from '../../lib/supabase';

interface DashboardCounts {
  weeks: number;
  topics: number;
  materials: number;
  processing: number;
  drafts: number;
  approved: number;
  published: number;
  pending: number;
}

const initialCounts: DashboardCounts = {
  weeks: 0, topics: 0, materials: 0, processing: 0, drafts: 0,
  approved: 0, published: 0, pending: 0,
};

const links = [
  { to: '/admin/weeks', title: 'Weeks and Topics', description: 'Manage the existing course structure.', icon: BookOpen },
  { to: '/admin/materials', title: 'Study Materials', description: 'Upload, process, and publish resources.', icon: FileText },
  { to: '/admin/generate', title: 'Generate MCQ Drafts', description: 'Create reviewable questions from selected materials.', icon: Sparkles },
  { to: '/admin/mcqs', title: 'MCQ Review', description: 'Edit, approve, reject, and publish questions.', icon: ClipboardList },
];

export const AdminDashboard: React.FC = () => {
  const [counts, setCounts] = useState(initialCounts);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!supabase) {
      setError('Supabase is not configured.');
      setLoading(false);
      return;
    }

    void Promise.all([
      supabase.from('weeks').select('id', { count: 'exact', head: true }),
      supabase.from('topics').select('id', { count: 'exact', head: true }),
      supabase.from('materials').select('id, is_published'),
      supabase.from('material_extractions').select('status'),
      supabase.from('questions').select('review_status'),
    ]).then(([weeks, topics, materials, extractionRows, questionRows]) => {
      if (!active) return;
      const failed = [weeks.error, topics.error, materials.error, extractionRows.error, questionRows.error].find(Boolean);
      if (failed) {
        setError(`Unable to load management statistics: ${failed.message}`);
      } else {
        const questions = questionRows.data ?? [];
        const drafts = questions.filter((question) => question.review_status === 'draft').length;
        const approved = questions.filter((question) => question.review_status === 'approved').length;
        const published = questions.filter((question) => question.review_status === 'published').length;
        setCounts({
          weeks: weeks.count ?? 0,
          topics: topics.count ?? 0,
          materials: (materials.data ?? []).filter((row) => row.is_published).length,
          processing: (extractionRows.data ?? []).filter((row) => row.status === 'processing' || row.status === 'pending').length,
          drafts,
          approved,
          published,
          pending: drafts,
        });
      }
      setLoading(false);
    }).catch((reason: unknown) => {
      if (!active) return;
      setError(reason instanceof Error ? reason.message : 'Unable to load management statistics.');
      setLoading(false);
    });

    return () => { active = false; };
  }, []);

  const stats: Array<[string, number]> = [
    ['Weeks', counts.weeks],
    ['Topics', counts.topics],
    ['Published materials', counts.materials],
    ['Processing materials', counts.processing],
    ['Generated drafts', counts.drafts],
    ['Approved MCQs', counts.approved],
    ['Published MCQs', counts.published],
    ['Pending reviews', counts.pending],
  ];

  return (
    <div>
      <header className="mb-7">
        <h1 className="text-2xl font-bold text-slate-900">Admin Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">Content management and review status from Supabase.</p>
      </header>
      {error && <div className="mb-5"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500" role="status"><LoaderCircle className="h-5 w-5 animate-spin" /> Loading statistics…</div>
      ) : (
        <>
          <section aria-label="Content management statistics" className="mb-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stats.map(([label, value]) => <Card key={label} className="p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold text-slate-900">{value}</p></Card>)}
          </section>
          <section className="grid gap-3 md:grid-cols-2">
            {links.map(({ to, title, description, icon: Icon }) => (
              <Link key={to} to={to} className="rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <Card hover className="flex h-full items-start gap-3">
                  <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600"><Icon className="h-5 w-5" /></span>
                  <div><h2 className="font-semibold text-slate-900">{title}</h2><p className="mt-1 text-sm text-slate-500">{description}</p></div>
                </Card>
              </Link>
            ))}
          </section>
        </>
      )}
    </div>
  );
};
