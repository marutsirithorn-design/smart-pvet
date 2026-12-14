import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import type { Role } from './api';
import { AuthProvider, homeFor, useAuth } from './auth';
import Layout from './components/Layout';
import { DialogHost } from './components/dialog';
import { Loading } from './components/ui';
import './index.css';
import ChangePassword from './pages/ChangePassword';
import Guide from './pages/Guide';
import Landing from './pages/Landing';
import Login from './pages/Login';
import ReviewDetailPage from './pages/ReviewDetail';
import ReviewList from './pages/ReviewList';
import SchoolAssessment from './pages/SchoolAssessment';
import SchoolHome from './pages/SchoolHome';
import AdminCriteria from './pages/admin/AdminCriteria';
import BoardComments from './pages/board/BoardComments';
import BoardDashboard from './pages/board/BoardDashboard';
import BoardDetail from './pages/board/BoardDetail';
import BoardList from './pages/board/BoardList';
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

const COMMITTEE: Role[] = ['reviewer_1', 'approver_2', 'admin'];
const BOARD: Role[] = ['committee_3', 'admin'];

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/guide" element={<Guide />} />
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
            <Route path="/board" element={<Guard roles={BOARD}><BoardDashboard /></Guard>} />
            <Route path="/board/list" element={<Guard roles={BOARD}><BoardList /></Guard>} />
            <Route path="/board/comments" element={<Guard roles={BOARD}><BoardComments /></Guard>} />
            <Route path="/board/:id" element={<Guard roles={BOARD}><BoardDetail /></Guard>} />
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
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      <DialogHost />
    </AuthProvider>
  </StrictMode>,
);
