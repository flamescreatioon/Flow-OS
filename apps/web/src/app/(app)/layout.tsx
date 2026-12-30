import { SessionProvider } from '@/features/auth/session-context';
import { ActiveOrganizationProvider } from '@/features/organizations/active-organization-context';
import { OutboxProvider } from '@/features/offline/outbox-context';
import { MaintenanceGate } from '@/features/platform/maintenance-gate';
import { SessionGuard } from '@/components/layout/session-guard';
import { AppShell } from '@/components/layout/app-shell';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ActiveOrganizationProvider>
        {/* Outside the guard so a sign-out can still clear the local queue. */}
        <OutboxProvider>
          <MaintenanceGate>
            <SessionGuard>
              <AppShell>{children}</AppShell>
            </SessionGuard>
          </MaintenanceGate>
        </OutboxProvider>
      </ActiveOrganizationProvider>
    </SessionProvider>
  );
}
