import { Route, Routes } from 'react-router-dom';
import { AuthGate } from '../features/auth/AuthGate.tsx';
import { AppShell } from '../layouts/AppShell.tsx';
import { BuildingsPage } from '../pages/BuildingsPage.tsx';
import { FinancePage } from '../pages/FinancePage.tsx';
import { NotFoundPage } from '../pages/NotFoundPage.tsx';
import { ReportsPage } from '../pages/ReportsPage.tsx';
import { SettingsPage } from '../pages/SettingsPage.tsx';
import { SystemHealthPage } from '../pages/SystemHealthPage.tsx';
import { TenantsLeasesPage } from '../pages/TenantsLeasesPage.tsx';
import { AppProviders } from './AppProviders.tsx';

export function App() {
  return (
    <AppProviders>
      <AuthGate>
        <AppShell>
          <Routes>
            <Route path="/" element={<SystemHealthPage />} />
            <Route path="/buildings" element={<BuildingsPage />} />
            <Route path="/tenants" element={<TenantsLeasesPage />} />
            <Route path="/payments" element={<FinancePage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </AppShell>
      </AuthGate>
    </AppProviders>
  );
}
