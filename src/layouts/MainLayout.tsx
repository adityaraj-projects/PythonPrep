import React, { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { useAuth } from '../auth/useAuth';
import { syncQueuedTopicProgress } from '../features/learning/learningApi';

export const MainLayout: React.FC = () => {
  const { user } = useAuth();
  const [online, setOnline] = useState(() => navigator.onLine);
  const [syncMessage, setSyncMessage] = useState('');

  useEffect(() => {
    function updateOnlineStatus() {
      setOnline(navigator.onLine);
      if (!navigator.onLine) setSyncMessage('');
    }

    async function syncProgress() {
      if (!navigator.onLine || !user) return;
      try {
        const syncedCount = await syncQueuedTopicProgress(user.id);
        if (syncedCount > 0) setSyncMessage(`${syncedCount} offline progress update${syncedCount === 1 ? '' : 's'} synced.`);
      } catch (reason) {
        setSyncMessage(reason instanceof Error ? `Progress sync failed: ${reason.message}` : 'Progress sync failed.');
      }
    }

    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
    window.addEventListener('online', syncProgress);
    void syncProgress();
    return () => {
      window.removeEventListener('online', updateOnlineStatus);
      window.removeEventListener('offline', updateOnlineStatus);
      window.removeEventListener('online', syncProgress);
    };
  }, [user]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />
      <div
        role="status"
        aria-live="polite"
        className={`px-4 py-1.5 text-center text-xs font-medium ${online ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}
      >
        {online
          ? syncMessage || 'Online'
          : 'You are offline. Cached public lessons and explicitly saved PDFs may be available; quizzes and assessments require a connection.'}
      </div>
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};
