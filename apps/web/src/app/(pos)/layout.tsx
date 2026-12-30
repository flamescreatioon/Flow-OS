import { SessionProvider } from '@/features/auth/session-context';
import { SessionGuard } from '@/components/layout/session-guard';
import { ActiveOrganizationProvider } from '@/features/organizations/active-organization-context';
import { PosShell } from '@/features/pos/pos-shell';

export default function PosLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ActiveOrganizationProvider>
        <SessionGuard>
          <PosShell>{children}</PosShell>
        </SessionGuard>
      </ActiveOrganizationProvider>
    </SessionProvider>
  );
}
