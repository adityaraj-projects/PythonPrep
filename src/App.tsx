import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { MainLayout } from './layouts/MainLayout';
import { AdminLayout } from './layouts/AdminLayout';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { AdminRoute } from './auth/AdminRoute';
import { PageLoader } from './components/common/PageLoader';

const HomePage = lazy(async () => ({ default: (await import('./pages/Home/HomePage')).HomePage }));
const LoginForm = lazy(async () => ({ default: (await import('./components/auth/LoginForm')).LoginForm }));
const RegisterForm = lazy(async () => ({ default: (await import('./components/auth/RegisterForm')).RegisterForm }));
const LearningPage = lazy(async () => ({ default: (await import('./pages/Learning/LearningPage')).LearningPage }));
const WeekDetailPage = lazy(async () => ({ default: (await import('./pages/Learning/WeekDetailPage')).WeekDetailPage }));
const TopicLearningPage = lazy(async () => ({ default: (await import('./pages/Learning/TopicLearningPage')).TopicLearningPage }));
const PracticePage = lazy(async () => ({ default: (await import('./pages/Practice/PracticePage')).PracticePage }));
const NptelAssignmentsPage = lazy(async () => ({ default: (await import('./pages/Assignments/NptelAssignmentsPage')).NptelAssignmentsPage }));
const NptelAssignmentQuizPage = lazy(async () => ({ default: (await import('./pages/Assignments/NptelAssignmentQuizPage')).NptelAssignmentQuizPage }));
const QuizStartPage = lazy(async () => ({ default: (await import('./pages/Practice/QuizStartPage')).QuizStartPage }));
const QuizHistoryPage = lazy(async () => ({ default: (await import('./pages/Practice/QuizHistoryPage')).QuizHistoryPage }));
const MaterialsPage = lazy(async () => ({ default: (await import('./pages/Materials/MaterialsPage')).MaterialsPage }));
const MaterialViewerPage = lazy(async () => ({ default: (await import('./pages/Materials/MaterialViewerPage')).MaterialViewerPage }));
const BookmarksPage = lazy(async () => ({ default: (await import('./pages/Materials/BookmarksPage')).BookmarksPage }));
const NotificationsPage = lazy(async () => ({ default: (await import('./pages/Notifications/NotificationsPage')).NotificationsPage }));
const ProfilePage = lazy(async () => ({ default: (await import('./pages/Profile/ProfilePage')).ProfilePage }));
const AdminDashboard = lazy(async () => ({ default: (await import('./pages/Admin/AdminDashboard')).AdminDashboard }));
const AdminMCQsPage = lazy(async () => ({ default: (await import('./pages/Admin/AdminMCQsPage')).AdminMCQsPage }));
const AdminAssignmentsPage = lazy(async () => ({ default: (await import('./pages/Admin/AdminAssignmentsPage')).AdminAssignmentsPage }));
const AdminMaterialsPage = lazy(async () => ({ default: (await import('./pages/Admin/AdminMaterialsPage')).AdminMaterialsPage }));
const AdminWeeksPage = lazy(async () => ({ default: (await import('./pages/Admin/AdminWeeksPage')).AdminWeeksPage }));
const AdminQuestionGenerationPage = lazy(async () => ({ default: (await import('./pages/Admin/AdminQuestionGenerationPage')).AdminQuestionGenerationPage }));
const AdminNotificationsPage = lazy(async () => ({ default: (await import('./pages/Admin/AdminNotificationsPage')).AdminNotificationsPage }));
const ForgotPasswordPage = lazy(async () => ({ default: (await import('./pages/Auth/ForgotPasswordPage')).ForgotPasswordPage }));
const ResetPasswordPage = lazy(async () => ({ default: (await import('./pages/Auth/ResetPasswordPage')).ResetPasswordPage }));

function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/login" element={<LoginForm />} />
          <Route path="/register" element={<RegisterForm />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          <Route element={<MainLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/learning" element={<LearningPage />} />
            <Route path="/learning/:weekNumber/topic/:topicId" element={<TopicLearningPage />} />
            <Route path="/learning/:weekNumber" element={<WeekDetailPage />} />
            <Route path="/practice" element={<PracticePage />} />
            <Route path="/nptel-assignments" element={<NptelAssignmentsPage />} />
            <Route path="/nptel-assignments/:assignmentId" element={<NptelAssignmentQuizPage />} />
            <Route path="/practice/quiz" element={<QuizStartPage />} />
            <Route path="/materials" element={<MaterialsPage />} />
            <Route path="/materials/:materialId" element={<MaterialViewerPage />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/practice/history" element={<QuizHistoryPage />} />
              <Route path="/bookmarks" element={<BookmarksPage />} />
            </Route>
          </Route>

          <Route element={<AdminRoute />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminDashboard />} />
              <Route path="weeks" element={<AdminWeeksPage />} />
              <Route path="mcqs" element={<AdminMCQsPage />} />
              <Route path="assignments" element={<AdminAssignmentsPage />} />
              <Route path="generate" element={<AdminQuestionGenerationPage />} />
              <Route path="materials" element={<AdminMaterialsPage />} />
              <Route path="notifications" element={<AdminNotificationsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
