import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdminGate } from './components/AdminGate';
import { AppLayout } from './components/AppLayout';
import { Toaster } from './components/ui/sonner';
import { ContestsPage } from './pages/ContestsPage';
import { ContestantsPage } from './pages/ContestantsPage';
import { DashboardPage } from './pages/DashboardPage';
import { DetailsPage } from './pages/DetailsPage';
import { RankingPage } from './pages/RankingPage';
import { ScoresPage } from './pages/ScoresPage';

function AdminPage({ children }: { children: ReactNode }) {
  return (
    <AdminGate>
      <AppLayout mode="admin">{children}</AppLayout>
    </AdminGate>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={
            <AppLayout mode="public">
              <RankingPage />
            </AppLayout>
          }
        />
        <Route
          path="/details"
          element={
            <AppLayout mode="public">
              <DetailsPage />
            </AppLayout>
          }
        />
        <Route
          path="/admin/details"
          element={
            <AdminPage>
              <DetailsPage editable />
            </AdminPage>
          }
        />
        <Route
          path="/admin"
          element={
            <AdminPage>
              <DashboardPage />
            </AdminPage>
          }
        />
        <Route
          path="/admin/contestants"
          element={
            <AdminPage>
              <ContestantsPage />
            </AdminPage>
          }
        />
        <Route path="/admin/contest-types" element={<Navigate to="/admin/contests?tab=types" replace />} />
        <Route
          path="/admin/scores"
          element={
            <AdminPage>
              <ScoresPage />
            </AdminPage>
          }
        />
        <Route
          path="/admin/contests"
          element={
            <AdminPage>
              <ContestsPage />
            </AdminPage>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster position="top-center" richColors closeButton />
    </BrowserRouter>
  );
}
