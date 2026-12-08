import { SessionProvider } from '@/features/auth/session-context';
import { AdminGuard } from '@/features/platform/admin-guard';
import { AdminShell } from '@/components/layout/admin-shell';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <AdminGuard>
        <AdminShell>{children}</AdminShell>
      </AdminGuard>
    </SessionProvider>
  );
}
