import { render, screen, within } from '@testing-library/react';
import AdminUsersPage from '@/app/admin/users/page';
import * as platformService from '@/features/platform/service';
import type { PlatformUser } from '@/types';

jest.mock('@/features/platform/service', () => ({
  listUsers: jest.fn(),
  suspendUser: jest.fn(),
  activateUser: jest.fn(),
  disableUser: jest.fn(),
}));

jest.mock('@/features/auth/session-context', () => ({
  useSession: () => ({
    status: 'authenticated',
    user: { platform_role: 'super_admin' },
    refresh: jest.fn(),
    signOut: jest.fn(),
  }),
}));

const listUsersMock = jest.mocked(platformService.listUsers);

function account(overrides: Partial<PlatformUser>): PlatformUser {
  return {
    id: 'user-1',
    name: 'Ada Admin',
    email: 'ada@flowos.ng',
    status: 'active',
    email_verified_at: null,
    mfa_enrolled: false,
    platform_role: 'super_admin',
    is_self: false,
    memberships_count: 0,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

describe('AdminUsersPage self-protection', () => {
  beforeEach(() => {
    listUsersMock.mockReset();
  });

  it('hides destructive actions on the operator’s own row', async () => {
    listUsersMock.mockResolvedValueOnce({
      data: [
        account({ id: 'self', name: 'Ada Admin', is_self: true }),
        account({ id: 'other', name: 'Bob User', email: 'bob@flowos.ng', is_self: false }),
      ],
      current_page: 1,
      last_page: 1,
      per_page: 25,
      total: 2,
    });

    render(<AdminUsersPage />);

    const selfRow = (await screen.findByText('Ada Admin')).closest('tr');
    expect(selfRow).not.toBeNull();
    expect(within(selfRow as HTMLElement).getByText('This is you')).toBeInTheDocument();
    expect(
      within(selfRow as HTMLElement).queryByRole('button', { name: /suspend/i }),
    ).not.toBeInTheDocument();
    expect(
      within(selfRow as HTMLElement).queryByRole('button', { name: /disable/i }),
    ).not.toBeInTheDocument();

    const otherRow = screen.getByText('Bob User').closest('tr');
    expect(
      within(otherRow as HTMLElement).getByRole('button', { name: /suspend/i }),
    ).toBeInTheDocument();
    expect(
      within(otherRow as HTMLElement).getByRole('button', { name: /disable/i }),
    ).toBeInTheDocument();
  });
});
