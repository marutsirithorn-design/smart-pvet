import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import type { Role } from './api';
import { AuthProvider, homeFor, useAuth } from './auth';
import Layout from './components/Layout';
import { Loading } from './components/ui';
import './index.css';
import ChangePassword from './pages/ChangePassword';
import Login from './pages/Login';
import ReviewDetailPage from './pages/ReviewDetail';
import ReviewList from './pages/ReviewList';
import SchoolAssessment from './pages/SchoolAssessment';
import SchoolHome from './pages/SchoolHome';
import AdminCriteria from './pages/admin/AdminCriteria';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminMajors from './pages/admin/AdminMajors';
import { AdminLogs, AdminReport, AdminSettings } from './pages/admin/AdminMisc';
import AdminSchools from './pages/admin/AdminSchools';
import { AdminUserDetail, AdminUsers } from './pages/admin/AdminUsers';

/** Route guard: logged in, password changed, and one of the roles. */
function Guard({ roles, children, allowMustChange }: { roles?: Role[]; children: React.ReactNode; allowMustChange?: boolean }) {
  const { me, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Loading />;
  if (!me) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (me.user.mustChangePassword && !allowMustChange) return <Navigate to="/change-password" replace />;
  if (roles && !roles.includes(me.user.role)) return <Navigate to={homeFor(me.user.role)} replace />;
  return <>{children}</>;
}

function Home() {
  const { me, loading } = useAuth();
  if (loading) return <Loading />;
  if (!me) return <Navigate to="/login" replace />;
  if (me.user.mustChangePassword) return <Navigate to="/change-password" replace />;
  return <Navigate to={homeFor(me.user.role)} replace />;
}

const COMMITTEE: Role[] = ['reviewer_1', 'approver_2', 'admin'];

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            element={
              <Guard allowMustChange>
                <Layout />
              </Guard>
            }
          >
            <Route path="/change-password" element={<ChangePassword />} />
          </Route>
          <Route
            element={
              <Guard>
                <Layout />
              </Guard>
            }
          >
            <Route path="/school" element={<Guard roles={['school']}><SchoolHome /></Guard>} />
            <Route path="/school/:id" element={<Guard roles={['school']}><SchoolAssessment /></Guard>} />
            <Route path="/review" element={<Guard roles={COMMITTEE}><ReviewList /></Guard>} />
            <Route path="/review/:id" element={<Guard roles={COMMITTEE}><ReviewDetailPage /></Guard>} />
            <Route path="/admin" element={<Guard roles={['admin']}><AdminDashboard /></Guard>} />
            <Route path="/admin/schools" element={<Guard roles={['admin']}><AdminSchools /></Guard>} />
            <Route path="/admin/users" element={<Guard roles={['admin']}><AdminUsers /></Guard>} />
            <Route path="/admin/users/:id" element={<Guard roles={['admin']}><AdminUserDetail /></Guard>} />
            <Route path="/admin/majors" element={<Guard roles={['admin']}><AdminMajors /></Guard>} />
            <Route path="/admin/criteria" element={<Guard roles={['admin']}><AdminCriteria /></Guard>} />
            <Route path="/admin/settings" element={<Guard roles={['admin']}><AdminSettings /></Guard>} />
            <Route path="/admin/logs" element={<Guard roles={['admin']}><AdminLogs /></Guard>} />
            <Route path="/admin/report" element={<Guard roles={['admin']}><AdminReport /></Guard>} />
          </Route>
          <Route path="*" element={<Home />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  </StrictMode>,
);
