import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  User,
  Mail,
  Calendar,
  Target,
  BookOpen,
  ClipboardList,
  Award,
  TrendingUp,
  Bookmark,
  Clock3,
  Edit3,
  LogOut,
  Save,
  X,
} from 'lucide-react';
import { Card } from '../../components/common/Card';
import { Badge } from '../../components/common/Badge';
import { ProgressBar } from '../../components/common/ProgressBar';
import { Button } from '../../components/common/Button';
import { useAuth } from '../../auth/useAuth';
import { supabase } from '../../lib/supabase';
import { AuthMessage } from '../../components/auth/AuthMessage';
import { fetchStudentLearningData } from '../../features/learning/learningApi';
import { getContinueActivity, getLearningSummary } from '../../features/learning/learningUtils';
import type { StudentLearningData } from '../../features/learning/types';
import { NotificationPreferencesCard } from '../../features/notifications/NotificationPreferencesCard';

interface ProfileRecord {
  full_name: string;
  avatar_url: string | null;
  created_at: string;
}

export const ProfilePage: React.FC = () => {
  const { user, role, signOut } = useAuth();
  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [fullName, setFullName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [attemptCount, setAttemptCount] = useState(0);
  const [totalAttempted, setTotalAttempted] = useState(0);
  const [totalCorrect, setTotalCorrect] = useState(0);
  const [learningData, setLearningData] = useState<StudentLearningData | null>(null);

  useEffect(() => {
    if (!user || !supabase) return;
    let active = true;

    void Promise.all([
      supabase.from('profiles').select('full_name, avatar_url, created_at').eq('id', user.id).single(),
      supabase.from('quiz_attempts').select('total_questions, correct_answers').eq('user_id', user.id),
      fetchStudentLearningData(user.id),
    ])
      .then(([profileResult, attemptsResult, learningResult]) => {
        if (!active) return;
        if (profileResult.error) {
          setError(`Unable to load your profile: ${profileResult.error.message}`);
        } else {
          const record = profileResult.data as ProfileRecord;
          setProfile(record);
          setFullName(record.full_name || '');
          setAvatarUrl(record.avatar_url || '');
        }
        if (attemptsResult.error) {
          setError(`Unable to load quiz history: ${attemptsResult.error.message}`);
        } else {
          const attempts = attemptsResult.data ?? [];
          setAttemptCount(attempts.length);
          setTotalAttempted(attempts.reduce((sum, attempt) => sum + attempt.total_questions, 0));
          setTotalCorrect(attempts.reduce((sum, attempt) => sum + attempt.correct_answers, 0));
        }
        setLearningData(learningResult);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? `Unable to load profile data: ${reason.message}` : 'Unable to load profile data.');
      });

    return () => {
      active = false;
    };
  }, [user]);

  if (!user) return null;

  const accuracy =
    totalAttempted > 0
      ? Math.round((totalCorrect / totalAttempted) * 100)
      : 0;

  const learningSummary = learningData
    ? getLearningSummary(learningData.weeks, learningData.topics, learningData.progress)
    : null;
  const continueActivity = learningData
    ? getContinueActivity(learningData.activity.filter((activity) =>
      learningData.weeks.some((week) => week.id === activity.week_id)
      && (!activity.topic_id || learningData.topics.some((topic) => topic.id === activity.topic_id))
      && (!activity.material_id || learningData.materials.some((material) => material.id === activity.material_id))))
    : null;
  const continueWeek = continueActivity
    ? learningData?.weeks.find((week) => week.id === continueActivity.week_id)
    : learningData?.weeks[0];
  const continueUrl = continueActivity?.material_id
    ? `/materials/${continueActivity.material_id}`
    : continueActivity?.topic_id && continueWeek
      && learningData?.topics.some((topic) => topic.id === continueActivity.topic_id)
      ? `/learning/${continueWeek.week_number}/topic/${continueActivity.topic_id}`
      : continueWeek ? `/learning/${continueWeek.week_number}` : '/learning';

  const stats = [
    {
      label: 'MCQs Attempted',
      value: totalAttempted,
      icon: <ClipboardList className="w-4 h-4 text-indigo-500" />,
      color: 'text-indigo-600',
    },
    {
      label: 'Correct Answers',
      value: totalCorrect,
      icon: <Target className="w-4 h-4 text-emerald-500" />,
      color: 'text-emerald-600',
    },
    {
      label: 'Accuracy',
      value: `${accuracy}%`,
      icon: <TrendingUp className="w-4 h-4 text-amber-500" />,
      color: 'text-amber-600',
    },
    {
      label: 'Quiz Attempts',
      value: attemptCount,
      icon: <BookOpen className="w-4 h-4 text-purple-500" />,
      color: 'text-purple-600',
    },
  ];

  async function saveProfile() {
    if (!user || !supabase) return;
    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const { data, error: updateError } = await supabase
        .from('profiles')
        .update({ full_name: fullName.trim(), avatar_url: avatarUrl.trim() || null })
        .eq('id', user.id)
        .select('full_name, avatar_url, created_at')
        .single();
      if (updateError) {
        setError(`Unable to save your profile: ${updateError.message}`);
        return;
      }
      setProfile(data as ProfileRecord);
      setFullName(data.full_name);
      setAvatarUrl(data.avatar_url || '');
      setEditing(false);
    } catch (reason) {
      setError(reason instanceof Error ? `Unable to save your profile: ${reason.message}` : 'Unable to save your profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 mb-1">My Profile</h1>
        <p className="text-slate-500">Track your learning journey and performance.</p>
      </div>
      {error && <div className="mb-5"><AuthMessage kind="error">{error}</AuthMessage></div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Profile card */}
        <div className="lg:col-span-1">
          <Card className="text-center">
            <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <User className="w-9 h-9 text-indigo-600" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 mb-0.5">
              {profile?.full_name || user.user_metadata.full_name || 'Student'}
            </h2>
            <div className="flex items-center justify-center gap-1.5 text-sm text-slate-500 mb-1">
              <Mail className="w-3.5 h-3.5" />
              {user.email}
            </div>
            <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400 mb-4">
              <Calendar className="w-3.5 h-3.5" />
              {user.created_at || profile?.created_at
                ? `Member since ${new Date(user.created_at || profile?.created_at || '').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}`
                : 'Member'}
            </div>
            <Badge variant="info" size="md">{role === 'admin' ? 'Admin account' : 'Student account'}</Badge>
            <div className="mt-4 pt-4 border-t border-slate-100">
              {editing ? (
                <div className="space-y-3 text-left">
                  <label className="block text-xs font-medium text-slate-600">
                    Full name
                    <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={fullName} onChange={(event) => setFullName(event.target.value)} />
                  </label>
                  <label className="block text-xs font-medium text-slate-600">
                    Avatar URL
                    <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" type="url" value={avatarUrl} onChange={(event) => setAvatarUrl(event.target.value)} />
                  </label>
                  <div className="flex gap-2">
                    <Button variant="secondary" size="sm" fullWidth disabled={saving} onClick={() => void saveProfile()}>
                      <Save className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'Save'}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => { setEditing(false); setFullName(profile?.full_name ?? ''); setAvatarUrl(profile?.avatar_url ?? ''); }}>
                      <X className="w-3.5 h-3.5" /> Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <Button variant="secondary" size="sm" fullWidth onClick={() => setEditing(true)}>
                    <Edit3 className="w-3.5 h-3.5" /> Edit Profile
                  </Button>
                  <Button variant="ghost" size="sm" fullWidth onClick={() => void signOut().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Unable to sign out.'))}>
                    <LogOut className="w-3.5 h-3.5" /> Sign out
                  </Button>
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Stats & progress */}
        <div className="lg:col-span-2 flex flex-col gap-4">
          {/* Stats grid */}
          <div className="grid grid-cols-2 gap-3">
            {stats.map((stat) => (
              <Card key={stat.label} className="flex items-center gap-3">
                <div className="w-9 h-9 bg-slate-50 rounded-xl flex items-center justify-center shrink-0">
                  {stat.icon}
                </div>
                <div>
                  <div className={`text-xl font-bold ${stat.color}`}>{stat.value}</div>
                  <div className="text-xs text-slate-500">{stat.label}</div>
                </div>
              </Card>
            ))}
          </div>

          <Card>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Course learning progress</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {learningSummary
                    ? `${learningSummary.completedWeeks}/${learningData?.weeks.length ?? 0} weeks · ${learningSummary.completedTopics}/${learningSummary.totalTopics} topics completed`
                    : 'Loading your learning progress…'}
                </p>
              </div>
              <Link to={continueUrl}><Button size="sm" variant="secondary">Continue</Button></Link>
            </div>
            <ProgressBar value={learningSummary?.overallProgress ?? 0} showLabel size="md" />
            <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
              <Link to="/bookmarks" className="inline-flex items-center gap-1 text-indigo-700 hover:text-indigo-900">
                <Bookmark className="h-3.5 w-3.5" /> {learningData?.bookmarkedMaterialIds.length ?? 0} bookmarked materials
              </Link>
              <Link to="/learning" className="font-medium text-indigo-700 hover:text-indigo-900">View full learning path →</Link>
            </div>
          </Card>

          <Card>
            <div className="mb-3 flex items-center gap-2">
              <Clock3 className="h-4 w-4 text-indigo-500" />
              <h3 className="text-sm font-semibold text-slate-900">Recent learning activity</h3>
            </div>
            {learningData?.activity.length ? (
              <ul className="space-y-2">
                {learningData.activity.slice(0, 5).map((activity) => {
                  const material = learningData.materials.find((item) => item.id === activity.material_id);
                  const topic = learningData.topics.find((item) => item.id === activity.topic_id);
                  const week = learningData.weeks.find((item) => item.id === activity.week_id);
                  const href = material
                    ? `/materials/${material.id}`
                    : topic && week
                      ? `/learning/${week.week_number}/topic/${topic.id}`
                      : week ? `/learning/${week.week_number}` : '/learning';
                  return (
                    <li key={activity.id} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 last:border-0">
                      <Link to={href} className="truncate text-sm font-medium text-slate-700 hover:text-indigo-700">
                        {material?.title ?? topic?.title ?? week?.title ?? 'Course activity'}
                      </Link>
                      <time className="shrink-0 text-xs text-slate-400" dateTime={activity.accessed_at}>
                        {new Date(activity.accessed_at).toLocaleDateString()}
                      </time>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-sm text-slate-500">Your accessed topics and materials will appear here.</p>}
          </Card>
        </div>
      </div>

      <div className="mt-6">
        <NotificationPreferencesCard />
      </div>

      <div className="mt-6">
        <Card>
          <div className="flex items-center gap-2 mb-4">
            <Award className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-semibold text-slate-900">Badges & Achievements</h3>
          </div>
          <p className="text-sm text-slate-500">Achievements will appear here when achievement tracking is added.</p>
        </Card>
      </div>
    </div>
  );
};
