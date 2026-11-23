import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthProvider';
import { Layout } from './components/Layout';
import { RequireAuth } from './components/RequireAuth';
import { AdminPage } from './pages/AdminPage';
import { ClassStudentsPage } from './pages/ClassStudentsPage';
import { DashboardPage } from './pages/DashboardPage';
import { ChangePasswordPage } from './pages/ChangePasswordPage';
import { LoginPage } from './pages/LoginPage';
import { ProposalsPage } from './pages/ProposalsPage';
import { QuestionBankPage } from './pages/QuestionBankPage';
import { ReviewPage } from './pages/ReviewPage';
import { StudentDetailPage } from './pages/StudentDetailPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/dang-nhap" element={<LoginPage />} />
          <Route path="/doi-mat-khau" element={<ChangePasswordPage />} />
          <Route
            element={
              <RequireAuth roles={['TEACHER', 'PRINCIPAL']}>
                <Layout />
              </RequireAuth>
            }
          >
            <Route path="/lop" element={<DashboardPage />} />
            <Route path="/hoc-sinh/:studentId" element={<StudentDetailPage />} />
            <Route
              path="/can-xem-lai"
              element={
                <RequireAuth roles={['TEACHER']}>
                  <ReviewPage />
                </RequireAuth>
              }
            />
            <Route path="/de-xuat" element={<ProposalsPage />} />
            <Route path="/lop/:classId/hoc-sinh" element={<ClassStudentsPage />} />
            <Route path="/ngan-hang" element={<QuestionBankPage />} />
            <Route
              path="/quan-tri"
              element={
                <RequireAuth roles={['PRINCIPAL']}>
                  <AdminPage />
                </RequireAuth>
              }
            />
          </Route>
          <Route path="*" element={<Navigate to="/lop" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
