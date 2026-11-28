import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Brain,
  ClipboardList,
  FolderOpen,
  ArrowRight,
  BarChart3,
  Layers,
  Target,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { fetchStudentLearningData } from '../../features/learning/learningApi';
import type { StudentLearningData } from '../../features/learning/types';
import { fetchPracticeCatalog } from '../../features/practice/practiceApi';
import type { PracticeCatalog } from '../../features/practice/types';

const features = [
  {
    icon: <Brain className="w-5 h-5 text-indigo-600" />,
    title: 'Structured Learning',
    description: '12-week curriculum aligned with SWAYAM "Data Science Using Python" course.',
  },
  {
    icon: <ClipboardList className="w-5 h-5 text-indigo-600" />,
    title: 'MCQ Practice',
    description: 'Week-wise, topic-wise, random, and timed mock tests to sharpen your skills.',
  },
  {
    icon: <FolderOpen className="w-5 h-5 text-indigo-600" />,
    title: 'Study Materials',
    description: 'Browse administrator-published PDFs, notes, and reference materials by week and topic.',
  },
  {
    icon: <BarChart3 className="w-5 h-5 text-indigo-600" />,
    title: 'Progress Tracking',
    description: 'Visual progress indicators and performance analytics across all weeks.',
  },
];

export function HomePage() {
  const [course, setCourse] = useState<StudentLearningData | null>(null);
  const [practice, setPractice] = useState<PracticeCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void Promise.all([fetchStudentLearningData(null), fetchPracticeCatalog()])
      .then(([courseData, practiceData]) => {
        if (!active) return;
        setCourse(courseData);
        setPractice(practiceData);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load published course content.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const stats = course && practice ? [
    { label: 'Published Weeks', value: course.weeks.length.toLocaleString(), icon: <Layers className="w-5 h-5" /> },
    { label: 'Available Practice MCQs', value: practice.total_questions.toLocaleString(), icon: <ClipboardList className="w-5 h-5" /> },
    { label: 'Published Materials', value: course.materials.length.toLocaleString(), icon: <FolderOpen className="w-5 h-5" /> },
    { label: 'Published Topics', value: course.topics.length.toLocaleString(), icon: <Target className="w-5 h-5" /> },
  ] : [];

  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 bg-indigo-50 text-indigo-700 text-xs font-semibold px-3 py-1.5 rounded-full mb-6">
              <BookOpen className="w-3.5 h-3.5" />
              SWAYAM Course Platform
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-slate-900 leading-tight tracking-tight mb-6">
              Master Data Science
              <span className="block text-indigo-600">with DataPrep</span>
            </h1>
            <p className="text-lg text-slate-500 mb-8 leading-relaxed max-w-2xl">
              Learn. Practice. Evaluate. — Your complete companion for the 12-week SWAYAM course{' '}
              <span className="font-medium text-slate-700">"Data Science Using Python"</span>.
              Structured content, MCQ practice, and study materials in one place.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to="/learning">
                <Button size="lg">
                  Start Learning
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link to="/practice">
                <Button size="lg" variant="secondary">
                  Practice MCQs
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      {stats.length > 0 && <section className="bg-indigo-600">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {stats.map((stat) => (
              <div key={stat.label} className="flex flex-col items-center text-center text-white">
                <div className="text-3xl font-bold mb-1">{stat.value}</div>
                <div className="text-sm text-indigo-200">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>}

      {/* Course Overview */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="mb-10">
          <h2 className="text-2xl font-bold text-slate-900 mb-2">12-Week Course Overview</h2>
          <p className="text-slate-500">Browse the weeks published by your course administrators.</p>
        </div>
        {error && <div className="mb-5"><AuthMessage kind="error">{error}</AuthMessage></div>}
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500" role="status">Loading published course content…</div>
        ) : course?.weeks.length ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {course.weeks.map((week) => {
              const questionCount = practice?.weeks.find((item) => item.id === week.id)?.question_count ?? 0;
              const topicCount = course.topics.filter((topic) => topic.week_id === week.id).length;
              const materialCount = course.materials.filter((material) => material.week_id === week.id).length;
              return (
                <Link to={`/learning/${week.week_number}`} key={week.id}>
                  <Card hover className="h-full">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-lg flex items-center justify-center text-sm font-bold shrink-0 bg-indigo-50 text-indigo-700">
                        {week.week_number}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-400 mb-0.5">Week {week.week_number}</div>
                        <div className="text-sm font-semibold text-slate-900 leading-snug">{week.title}</div>
                      </div>
                    </div>
                    <p className="mt-3 text-sm text-slate-500 line-clamp-2">{week.description}</p>
                    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span>{topicCount} topics</span>
                      <span>{materialCount} materials</span>
                      <span>{questionCount} MCQs</span>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        ) : !error ? (
          <p className="py-12 text-center text-sm text-slate-500">Course weeks will appear here after administrators publish them.</p>
        ) : null}
        {course?.weeks.length ? <div className="mt-8 text-center">
          <Link to="/learning">
            <Button variant="secondary">
              View All Weeks
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </div> : null}
      </section>

      {/* Features */}
      <section className="bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="mb-10">
            <h2 className="text-2xl font-bold text-slate-900 mb-2">Everything you need to succeed</h2>
            <p className="text-slate-500">Built specifically for the SWAYAM Data Science course learners.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature) => (
              <Card key={feature.title} className="bg-slate-50 border-slate-100">
                <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-sm border border-slate-100 mb-4">
                  {feature.icon}
                </div>
                <h3 className="text-sm font-semibold text-slate-900 mb-1.5">{feature.title}</h3>
                <p className="text-sm text-slate-500 leading-relaxed">{feature.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="bg-indigo-600 rounded-2xl p-8 lg:p-12 text-center">
          <h2 className="text-2xl lg:text-3xl font-bold text-white mb-3">
            Ready to ace your Data Science exam?
          </h2>
          <p className="text-indigo-200 mb-8 max-w-lg mx-auto">
            Start with structured weekly learning, test yourself with MCQs, and track your progress every day.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link to="/learning">
              <Button
                size="lg"
                className="bg-white text-indigo-700 hover:bg-indigo-50 shadow-none border-0"
              >
                Browse Course
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
            <Link to="/practice">
              <Button size="lg" variant="ghost" className="text-indigo-100 hover:bg-indigo-500 hover:text-white">
                Practice Now
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
