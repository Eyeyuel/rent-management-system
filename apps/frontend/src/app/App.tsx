import { Route, Routes } from 'react-router-dom';
import { AuthGate } from '../features/auth/AuthGate.tsx';
import { BuildingGate } from '../features/buildings/BuildingGate.tsx';
import { AppShell } from '../layouts/AppShell.tsx';
import { BuildingsPage } from '../pages/BuildingsPage.tsx';
import { DetailedAccrualReportPage } from '../pages/DetailedAccrualReportPage.tsx';
import { FinancePage } from '../pages/FinancePage.tsx';
import { ManagementReportPage } from '../pages/ManagementReportPage.tsx';
import { NotFoundPage } from '../pages/NotFoundPage.tsx';
import { OverviewDashboardPage } from '../pages/OverviewDashboardPage.tsx';
import { ReportsPage } from '../pages/ReportsPage.tsx';
import { SettingsPage } from '../pages/SettingsPage.tsx';
import { TenantsLeasesPage } from '../pages/TenantsLeasesPage.tsx';
import { AppProviders } from './AppProviders.tsx';

export function App() {
  return (
    <AppProviders>
      <AuthGate>
        <BuildingGate>
          <AppShell>
            <Routes>
              <Route path="/" element={<OverviewDashboardPage />} />
              <Route path="/buildings" element={<BuildingsPage />} />
              <Route path="/tenants" element={<TenantsLeasesPage />} />
              <Route path="/payments" element={<FinancePage />} />
              <Route path="/report" element={<ManagementReportPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/reports/accrual" element={<DetailedAccrualReportPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </AppShell>
        </BuildingGate>
      </AuthGate>
    </AppProviders>
  );
}
