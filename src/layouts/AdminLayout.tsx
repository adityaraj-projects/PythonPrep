import React, { useState } from 'react';
import { NavLink, Outlet, Link } from 'react-router-dom';
import {
  BookOpen,
  LayoutDashboard,
  ClipboardList,
  BookCheck,
  FolderOpen,
  BookOpenCheck,
  Sparkles,
  Bell,
  ArrowLeft,
  Menu,
  ChevronRight,
} from 'lucide-react';
import { clsx } from 'clsx';
import { ThemeToggle } from '../components/layout/ThemeToggle';
import { InstallAppButton } from '../components/layout/InstallAppButton';

interface SidebarItem {
  label: string;
  to: string;
  icon: React.ReactNode;
  description?: string;
}

const sidebarItems: SidebarItem[] = [
  {
    label: 'Dashboard',
    to: '/admin',
    icon: <LayoutDashboard className="w-4 h-4" />,
    description: 'Overview & stats',
  },
  {
    label: 'Weeks & Topics',
    to: '/admin/weeks',
    icon: <BookOpenCheck className="w-4 h-4" />,
    description: 'Course structure',
  },
  {
    label: 'MCQ Management',
    to: '/admin/mcqs',
    icon: <ClipboardList className="w-4 h-4" />,
    description: 'Add & manage MCQs',
  },
  {
    label: 'NPTEL Assignments',
    to: '/admin/assignments',
    icon: <BookCheck className="w-4 h-4" />,
    description: 'Weekly assignment quizzes',
  },
  {
    label: 'MCQ Generation',
    to: '/admin/generate',
    icon: <Sparkles className="w-4 h-4" />,
    description: 'Generate source-linked drafts',
  },
  {
    label: 'Materials',
    to: '/admin/materials',
    icon: <FolderOpen className="w-4 h-4" />,
    description: 'Study material library',
  },
  {
    label: 'Notifications',
    to: '/admin/notifications',
    icon: <Bell className="w-4 h-4" />,
    description: 'Send announcements',
  },
];

const sidebarLinkClass = ({ isActive }: { isActive: boolean }) =>
  clsx(
    'group flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150',
    isActive
      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-200'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  );

export const AdminLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Logo */}
          <div className="flex items-center gap-2 px-4 py-5 border-b border-slate-200">
        <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
          <BookOpen className="w-4 h-4 text-white" />
        </div>
        <div>
          <div className="text-sm font-bold text-slate-900">DataPrep</div>
          <div className="text-xs text-slate-400">Admin Panel</div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-4 space-y-1">
        {sidebarItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/admin'}
            className={sidebarLinkClass}
            onClick={() => setSidebarOpen(false)}
          >
            <span className="shrink-0">{item.icon}</span>
            <div className="min-w-0">
              <div>{item.label}</div>
              {item.description && (
                <div className="text-xs opacity-60 font-normal truncate">{item.description}</div>
              )}
            </div>
            <ChevronRight className="w-3.5 h-3.5 ml-auto opacity-30 group-hover:opacity-60" />
          </NavLink>
        ))}
      </nav>

      {/* Back link */}
      <div className="p-4 border-t border-slate-200">
        <Link
          to="/"
          className="flex items-center gap-2 px-3 py-2 text-sm text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Site
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col w-60 bg-white border-r border-slate-200 shrink-0 fixed top-0 bottom-0 left-0 z-30">
        <SidebarContent />
      </aside>

      {/* Mobile sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/20 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative h-full w-[min(18rem,calc(100vw-3rem))] bg-white border-r border-slate-200 shadow-xl">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 lg:ml-60 flex flex-col">
        {/* Mobile topbar */}
        <div className="lg:hidden flex items-center gap-3 px-4 py-3 bg-white border-b border-slate-200 sticky top-0 z-20">
          <button
            className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 bg-indigo-600 rounded-lg flex items-center justify-center">
              <BookOpen className="w-3.5 h-3.5 text-white" />
            </div>
            <span className="text-sm font-bold text-slate-900">DataPrep Admin</span>
          </div>
          <div className="ml-auto flex items-center gap-2"><InstallAppButton /><ThemeToggle compact /></div>
        </div>

        <div className="hidden lg:flex justify-end gap-2 px-6 pt-4"><InstallAppButton /><ThemeToggle /></div>

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
