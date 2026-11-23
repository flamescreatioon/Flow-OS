import { SessionProvider } from '@/features/auth/session-context';
import { PlatformGuard } from '@/features/platform/platform-guard';
import { PlatformShell } from '@/features/platform/platform-shell';

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <PlatformGuard>
        <PlatformShell>{children}</PlatformShell>
      </PlatformGuard>
    </SessionProvider>
  );
}
