import { render, screen, waitFor } from '@testing-library/react';
import { PlatformGuard } from '@/features/platform/platform-guard';
import { SessionProvider } from '@/features/auth/session-context';
import * as authService from '@/features/auth/service';
import { useRouter } from 'next/navigation';
import { ApiError } from '@/lib/api';

jest.mock('next/navigation', () => ({
  useRouter: jest.fn(),
  usePathname: jest.fn(),
}));

jest.mock('@/features/auth/service', () => ({
  me: jest.fn(),
  logout: jest.fn(),
}));

const replaceMock = jest.fn();
const meMock = jest.mocked(authService.me);
const useRouterMock = jest.mocked(useRouter);

function userWithRole(platformRole: 'platform_admin' | null) {
  return {
    id: 'u1',
    name: 'Ada Obi',
    email: 'ada@example.com',
    status: 'active',
    platform_role: platformRole,
    email_verified_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-10-01T00:00:00Z',
  };
}

describe('PlatformGuard', () => {
  beforeEach(() => {
    replaceMock.mockReset();
    meMock.mockReset();
    useRouterMock.mockReturnValue({ replace: replaceMock } as never);
  });

  it('renders the portal for a platform admin', async () => {
    meMock.mockResolvedValueOnce(userWithRole('platform_admin'));

    render(
      <SessionProvider>
        <PlatformGuard>
          <p>Platform area</p>
        </PlatformGuard>
      </SessionProvider>,
    );

    expect(await screen.findByText('Platform area')).toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it('blocks a business user without the platform role', async () => {
    meMock.mockResolvedValueOnce(userWithRole(null));

    render(
      <SessionProvider>
        <PlatformGuard>
          <p>Platform area</p>
        </PlatformGuard>
      </SessionProvider>,
    );

    expect(await screen.findByText('Not authorized')).toBeInTheDocument();
    expect(screen.queryByText('Platform area')).not.toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it('redirects unauthenticated visitors to the login page', async () => {
    meMock.mockRejectedValueOnce(new ApiError(401, 'UNAUTHENTICATED', 'Unauthenticated.'));

    render(
      <SessionProvider>
        <PlatformGuard>
          <p>Platform area</p>
        </PlatformGuard>
      </SessionProvider>,
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith('/login?next=%2Fplatform');
    });
  });
});
