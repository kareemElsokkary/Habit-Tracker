import { Link, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext.jsx';
import { AppLayout, AuthLayout } from './components/Layout.jsx';
import { LoginPage, RegisterPage } from './pages/AuthPages.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { HabitDetailPage } from './pages/HabitDetailPage.jsx';
import { HabitEditorPage } from './pages/HabitEditorPage.jsx';
import { HabitsPage } from './pages/HabitsPage.jsx';
import { TodayPage } from './pages/TodayPage.jsx';
import { AppearancePage } from './pages/AppearancePage.jsx';
import { ToastProvider } from './toast/ToastContext.jsx';
import { ThemeProvider } from './theme/ThemeContext.jsx';

function NotFound() {
  return (
    <section className="stack">
      <h1>Page not found</h1>
      <p>
        That page doesn’t exist. <Link to="/">Go to Today</Link>
      </p>
    </section>
  );
}

export function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <ToastProvider>
          <Routes>
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
            </Route>
            <Route element={<AppLayout />}>
              <Route path="/" element={<TodayPage />} />
              <Route path="/habits" element={<HabitsPage />} />
              <Route path="/habits/new" element={<HabitEditorPage />} />
              <Route path="/habits/:habitId" element={<HabitDetailPage />} />
              <Route path="/habits/:habitId/edit" element={<HabitEditorPage />} />
              <Route path="/progress" element={<DashboardPage />} />
              <Route path="/appearance" element={<AppearancePage />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </ToastProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}
