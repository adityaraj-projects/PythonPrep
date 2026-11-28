import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookCheck, ClipboardList, LoaderCircle } from 'lucide-react';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { fetchNptelAssignments } from '../../features/assignments/assignmentApi';
import type { NptelAssignment } from '../../features/assignments/assignmentApi';

export function NptelAssignmentsPage() {
  const [assignments, setAssignments] = useState<NptelAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void fetchNptelAssignments().then((rows) => {
      if (active) setAssignments(rows);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Unable to load NPTEL assignments.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-7">
        <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700"><BookCheck className="h-4 w-4" /> 12-week course</p>
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">NPTEL Assignments</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500">Attempt weekly assignment questions from the course PDFs. Check answers as you go, then review your score and every explanation at the end.</p>
      </header>
      {error && <div className="mb-5"><AuthMessage kind="error">{error}</AuthMessage></div>}
      {loading ? (
        <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-500" role="status"><LoaderCircle className="h-5 w-5 animate-spin" /> Loading assignments…</div>
      ) : assignments.length === 0 ? (
        <Card className="py-12 text-center">
          <BookCheck className="mx-auto mb-3 h-9 w-9 text-indigo-500" />
          <h2 className="text-lg font-semibold text-slate-900">Assignments are being prepared</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-500">Published assignments will appear here week by week. Check back after the admin imports the assignment banks.</p>
        </Card>
      ) : (
        <section aria-label="Weekly NPTEL assignments" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {assignments.map((assignment) => (
            <Card key={assignment.id} className="flex min-h-52 flex-col justify-between gap-5 p-5 transition-shadow hover:shadow-md">
              <div>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold tracking-wide text-indigo-700">WEEK {String(assignment.week_number).padStart(2, '0')}</span>
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500"><ClipboardList className="h-3.5 w-3.5" /> {assignment.question_count} questions</span>
                </div>
                <h2 className="text-lg font-semibold text-slate-900">{assignment.title}</h2>
                <p className="mt-1 text-sm text-slate-500">{assignment.week_title}</p>
                <p className="mt-3 text-xs text-slate-500">Single-choice and select-all questions · Instant answer feedback</p>
              </div>
              <Link to={`/nptel-assignments/${assignment.id}`} className="w-full">
                <Button className="w-full justify-between">Start assignment <ArrowRight className="h-4 w-4" /></Button>
              </Link>
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}
