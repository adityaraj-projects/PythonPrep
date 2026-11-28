import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './useAuth';
import { PageLoader } from '../components/common/PageLoader';

export function AdminRoute() {
  const { user, loading, role, roleLoading, roleError } = useAuth();

  if (loading || (user && roleLoading)) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: { pathname: '/admin' } }} />;
  if (roleError) {
    return (
      <div role="alert" className="max-w-xl mx-auto mt-12 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
        {roleError}
      </div>
    );
  }
  if (role !== 'admin') return <Navigate to="/" replace />;

  return <Outlet />;
}
