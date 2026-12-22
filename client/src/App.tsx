import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Loading } from './components/ui';
import { AuthProvider, useAuth } from './lib/auth';
import { MetaProvider } from './lib/meta';
import OrgDashboard from './pages/OrgDashboard';
import DoraDashboard from './pages/DoraDashboard';
import DxiDashboard from './pages/DxiDashboard';
import AiDashboard from './pages/AiDashboard';
import GitDashboard from './pages/GitDashboard';
import JiraDashboard from './pages/JiraDashboard';
import SonarDashboard from './pages/SonarDashboard';
import HelixDashboard from './pages/HelixDashboard';
import SecurityDashboard from './pages/SecurityDashboard';
import TeamsPage from './pages/TeamsPage';
import TeamDetail from './pages/TeamDetail';
import NotFound from './pages/NotFound';
import LoginPage from './pages/LoginPage';
import AccountPage from './pages/AccountPage';
import UsersPage from './pages/UsersPage';
import ReportsPage from './pages/ReportsPage';

function AuthenticatedApp() {
  const { user, enabled, loading } = useAuth();
  if (loading) return <Loading />;
  // Rendering the login form in place keeps the requested URL, so users land where they intended after signing in.
  if (!user) return <LoginPage />;

  return (
    <MetaProvider key={user.id}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Navigate to="/dashboard/org" replace />} />
          <Route path="dashboard" element={<Navigate to="/dashboard/org" replace />} />
          <Route path="dashboard/org" element={<OrgDashboard />} />
          <Route path="dashboard/dora" element={<DoraDashboard />} />
          <Route path="dashboard/dxi" element={<DxiDashboard />} />
          <Route path="dashboard/ai" element={<AiDashboard />} />
          <Route path="dashboard/git" element={<GitDashboard />} />
          <Route path="dashboard/jira" element={<JiraDashboard />} />
          <Route path="dashboard/sonar" element={<SonarDashboard />} />
          <Route path="dashboard/helix" element={<HelixDashboard />} />
          <Route path="dashboard/security" element={<SecurityDashboard />} />
          <Route path="teams" element={<TeamsPage />} />
          <Route path="teams/:id" element={<TeamDetail />} />
          <Route path="reports" element={<ReportsPage />} />
          {enabled && <Route path="account" element={<AccountPage />} />}
          {enabled && user.role === 'admin' && <Route path="admin/users" element={<UsersPage />} />}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </MetaProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AuthenticatedApp />
    </AuthProvider>
  );
}
