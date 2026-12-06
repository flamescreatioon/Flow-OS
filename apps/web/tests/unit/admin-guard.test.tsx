import { render, screen, waitFor } from '@testing-library/react';
import { useRouter } from 'next/navigation';
import { AdminGuard } from '@/features/platform/admin-guard';

jest.mock('next/navigation', () => ({
  useRouter: jest.fn(),
}));

const mockSession: {
  status: 'loading' | 'authenticated' | 'unauthenticated';
  user: { platform_role: 'super_admin' | 'support' | null } | null;
} = { status: 'loading', user: null };

jest.mock('@/features/auth/session-context', () => ({
  useSession: () => ({
    status: mockSession.status,
    user: mockSession.user,
    refresh: jest.fn(),
    signOut: jest.fn(),
  }),
}));

const replaceMock = jest.fn();
const useRouterMock = jest.mocked(useRouter);

describe('AdminGuard', () => {
  beforeEach(() => {
    replaceMock.mockReset();
    useRouterMock.mockReturnValue({ replace: replaceMock } as never);
    mockSession.status = 'loading';
    mockSession.user = null;
  });

  it('renders platform content for a platform admin', () => {
    mockSession.status = 'authenticated';
    mockSession.user = { platform_role: 'super_admin' };

    render(
      <AdminGuard>
        <p>Platform area</p>
      </AdminGuard>,
    );

    expect(screen.getByText('Platform area')).toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it('redirects unauthenticated visitors to login', async () => {
    mockSession.status = 'unauthenticated';

    render(
      <AdminGuard>
        <p>Platform area</p>
      </AdminGuard>,
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith('/login');
    });
    expect(screen.queryByText('Platform area')).not.toBeInTheDocument();
  });

  it('redirects signed-in accounts without platform authority to the workspace', async () => {
    mockSession.status = 'authenticated';
    mockSession.user = { platform_role: null };

    render(
      <AdminGuard>
        <p>Platform area</p>
      </AdminGuard>,
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith('/dashboard');
    });
    expect(screen.queryByText('Platform area')).not.toBeInTheDocument();
  });
});
