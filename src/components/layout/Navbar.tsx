import React, { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  BookOpen,
  Menu,
  X,
  Home,
  Brain,
  ClipboardList,
  BookCheck,
  FolderOpen,
  Bell,
  User,
  LayoutDashboard,
  LogIn,
  LogOut,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../../auth/useAuth';
import { fetchStudentNotifications } from '../../features/notifications/notificationsApi';
import { ThemeToggle } from './ThemeToggle';
import { InstallAppButton } from './InstallAppButton';

interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
}

const mainNavItems: NavItem[] = [
  { label: 'Home', to: '/', icon: <Home className="w-4 h-4" /> },
  { label: 'Learning', to: '/learning', icon: <Brain className="w-4 h-4" /> },
  { label: 'Practice', to: '/practice', icon: <ClipboardList className="w-4 h-4" /> },
  { label: 'Assignments', to: '/nptel-assignments', icon: <BookCheck className="w-4 h-4" /> },
  { label: 'Materials', to: '/materials', icon: <FolderOpen className="w-4 h-4" /> },
  { label: 'Notifications', to: '/notifications', icon: <Bell className="w-4 h-4" /> },
  { label: 'Profile', to: '/profile', icon: <User className="w-4 h-4" /> },
];

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  [
    'flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors duration-150',
    isActive
      ? 'bg-indigo-50 text-indigo-700'
      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100',
  ].join(' ');

const mobileNavLinkClass = ({ isActive }: { isActive: boolean }) =>
  [
    'flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors duration-150',
    isActive
      ? 'bg-indigo-50 text-indigo-700'
      : 'text-slate-700 hover:bg-slate-50',
  ].join(' ');

export const Navbar: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadState, setUnreadState] = useState<{ userId: string; count: number } | null>(null);
  const { user, role, signOut } = useAuth();

  React.useEffect(() => {
    let active = true;
    if (!user) {
      return () => { active = false; };
    }
    const refresh = async () => {
      try {
        const result = await fetchStudentNotifications(user.id);
        if (active) {
          setUnreadState({
            userId: user.id,
            count: result.notifications.filter((notification) => !notification.read_at).length,
          });
        }
      } catch (error) {
        if (active) console.error('Unable to refresh notification badge:', error);
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [user]);
  const unreadCount = user && unreadState?.userId === user.id ? unreadState.count : 0;

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (error) {
      console.error('Unable to sign out:', error);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            {/* Logo */}
            <Link to="/" className="flex items-center gap-2 shrink-0">
              <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
                <BookOpen className="w-4 h-4 text-white" />
              </div>
              <span className="text-lg font-bold text-slate-900">DataPrep</span>
            </Link>

            {/* Desktop Nav */}
            <nav className="hidden lg:flex items-center gap-1">
              {mainNavItems.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.to === '/'} className={navLinkClass}>
                  {item.icon}
                  {item.label}
                  {item.to === '/notifications' && unreadCount > 0 && (
                    <span aria-label={`${unreadCount} unread`} className="ml-0.5 rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] leading-none text-white">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </NavLink>
              ))}
            </nav>

            {/* Account actions & mobile toggle */}
            <div className="flex items-center gap-2">
              <InstallAppButton />
              <ThemeToggle compact />
              {role === 'admin' && (
                <NavLink
                  to="/admin"
                  className="hidden lg:flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Admin
                </NavLink>
              )}
              {user ? (
                <button onClick={handleSignOut} className="hidden lg:flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors">
                  <LogOut className="w-4 h-4" />
                  Sign out
                </button>
              ) : (
                <Link to="/login" className="hidden lg:flex items-center gap-2 px-3 py-2 text-sm font-medium text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
                  <LogIn className="w-4 h-4" />
                  Sign in
                </Link>
              )}

              <button
                className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
                onClick={() => setMobileOpen((o) => !o)}
                aria-label="Toggle menu"
                aria-expanded={mobileOpen}
                aria-controls="dataprep-mobile-navigation"
              >
                {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-30 lg:hidden">
          <div
            className="absolute inset-0 bg-black/20 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <nav id="dataprep-mobile-navigation" className="absolute top-16 left-0 right-0 max-h-[calc(100dvh-4rem)] overflow-y-auto bg-white border-b border-slate-200 shadow-lg p-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col gap-1">
            {mainNavItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={mobileNavLinkClass}
                onClick={() => setMobileOpen(false)}
              >
                {item.icon}
                {item.label}
                {item.to === '/notifications' && unreadCount > 0 && (
                  <span className="ml-auto rounded-full bg-indigo-600 px-2 py-0.5 text-xs text-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </NavLink>
            ))}
            <div className="border-t border-slate-100 mt-2 pt-2">
              {role === 'admin' && (
                <NavLink to="/admin" className={mobileNavLinkClass} onClick={() => setMobileOpen(false)}>
                  <LayoutDashboard className="w-4 h-4" />
                  Admin Dashboard
                </NavLink>
              )}
              {user ? (
                <button className={`${mobileNavLinkClass({ isActive: false })} w-full`} onClick={() => { setMobileOpen(false); void handleSignOut(); }}>
                  <LogOut className="w-4 h-4" /> Sign out
                </button>
              ) : (
                <>
                  <Link to="/login" className={mobileNavLinkClass({ isActive: false })} onClick={() => setMobileOpen(false)}>
                    <LogIn className="w-4 h-4" /> Sign in
                  </Link>
                  <Link to="/register" className={mobileNavLinkClass({ isActive: false })} onClick={() => setMobileOpen(false)}>
                    <UserPlus className="w-4 h-4" /> Create account
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </>
  );
};
