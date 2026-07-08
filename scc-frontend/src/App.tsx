import { BrowserRouter, Routes, Route } from 'react-router-dom';
import LoginPage from '@/pages/LoginPage';
import DashboardPage from '@/pages/DashboardPage';
import AdminDashboardPage from '@/pages/AdminDashboardPage';
import StatsDashboardPage from '@/pages/StatsDashboardPage';
import SemoviSimulatorPage from '@/pages/SemoviSimulatorPage';
import GruaDashboardPage from '@/pages/GruaDashboardPage';
import DepositoDashboardPage from '@/pages/DepositoDashboardPage';
import MedioAmbienteDashboardPage from '@/pages/MedioAmbienteDashboardPage';
import ApoyoTransitoPage from '@/pages/ApoyoTransitoPage';
import QuejasPublicPage from '@/pages/QuejasPublicPage';
import AdminQuejasPage from '@/pages/AdminQuejasPage';
import PagosPublicPage from '@/pages/PagosPublicPage';
import CiudadanoPortalPage from '@/pages/CiudadanoPortalPage';
import AdminFinanzasPage from '@/pages/AdminFinanzasPage';
import AdminConfiguracionPage from '@/pages/AdminConfiguracionPage';
import ChangePasswordPage from '@/pages/ChangePasswordPage';
import { ProtectedRoute } from '@/components/ProtectedRoute';

export default function App() {
  return (
    <BrowserRouter
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/quejas" element={<QuejasPublicPage />} />
        <Route path="/pagos" element={<PagosPublicPage />} />
        <Route path="/ciudadano" element={<CiudadanoPortalPage />} />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute allowedRoles={['transito']}>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['admin_scc']}>
              <AdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/estadisticas"
          element={
            <ProtectedRoute allowedRoles={['admin_scc']}>
              <StatsDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/semovi"
          element={
            <ProtectedRoute allowedRoles={['admin_scc']}>
              <SemoviSimulatorPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/quejas"
          element={
            <ProtectedRoute allowedRoles={['admin_scc']}>
              <AdminQuejasPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/finanzas"
          element={
            <ProtectedRoute allowedRoles={['admin_scc']}>
              <AdminFinanzasPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/configuracion"
          element={
            <ProtectedRoute allowedRoles={['admin_scc']}>
              <AdminConfiguracionPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/grua"
          element={
            <ProtectedRoute allowedRoles={['operador_grua', 'admin_scc']}>
              <GruaDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/deposito"
          element={
            <ProtectedRoute allowedRoles={['encargado_deposito', 'admin_scc']}>
              <DepositoDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/medio-ambiente"
          element={
            <ProtectedRoute allowedRoles={['medio_ambiente', 'admin_scc']}>
              <MedioAmbienteDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/apoyo"
          element={
            <ProtectedRoute allowedRoles={['transito', 'admin_scc']}>
              <ApoyoTransitoPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/cambiar-password"
          element={
            <ProtectedRoute>
              <ChangePasswordPage />
            </ProtectedRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
