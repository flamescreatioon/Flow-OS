import { render, screen, waitFor } from '@testing-library/react';
import AdminOrganizationPage from '@/app/(app)/administration/organization/page';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';
import { useSession } from '@/features/auth/session-context';

function Probe() {
  const { status } = useSession();
  const { activeOrganization } = useActiveOrganization();
  return <p data-testid="probe">{`${status}|${activeOrganization?.id ?? 'none'}`}</p>;
}
import { ActiveOrganizationProvider } from '@/features/organizations/active-organization-context';
import { SessionProvider } from '@/features/auth/session-context';
import * as authService from '@/features/auth/service';
import * as organizationsService from '@/features/organizations/service';

const testOrganization = {
  id: 'org-1',
  name: 'Demo Trading Co',
  slug: 'demo-trading-co',
  legal_name: null,
  registration_number: null,
  tax_identification_number: null,
  phone: null,
  email: null,
  country_code: 'NG',
  currency_code: 'NGN',
  timezone: 'Africa/Lagos',
  status: 'active' as const,
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-10-01T00:00:00Z',
};

const testUser = {
  id: 'user-1',
  name: 'Owner',
  email: 'owner@example.com',
  status: 'active',
  platform_role: null,
  email_verified_at: '2026-10-01T00:00:00Z',
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-10-01T00:00:00Z',
};

jest.mock('@/features/auth/service', () => ({
  me: jest.fn(),
  logout: jest.fn(),
}));

jest.mock('@/features/organizations/service', () => ({
  listOrganizations: jest.fn(),
  createOrganization: jest.fn(),
}));

jest.mock('@/features/admin/admin-permissions-context', () => ({
  useAdminPermissions: () => ({
    permissions: new Set([
      'organization.view',
      'organization.update',
      'organization.lifecycle',
    ]),
    loadFailed: false,
    can: (key: string) =>
      ['organization.view', 'organization.update', 'organization.lifecycle'].includes(key),
  }),
}));

jest.mock('@/features/admin/service', () => ({
  updateOrganization: jest.fn(),
  transitionOrganization: jest.fn(),
}));

describe('AdminOrganizationPage', () => {
  it('renders the profile form and lifecycle actions without a render loop', async () => {
    jest.mocked(authService.me).mockResolvedValue(testUser);
    jest.mocked(organizationsService.listOrganizations).mockResolvedValue({
      data: [testOrganization],
      current_page: 1,
      last_page: 1,
      per_page: 100,
      total: 1,
    });
    window.localStorage.setItem('flowos.activeOrganizationId', JSON.stringify('org-1'));

    render(
      <SessionProvider>
        <ActiveOrganizationProvider>
          <AdminOrganizationPage />
        </ActiveOrganizationProvider>
      </SessionProvider>,
    );

    // The settings view mounts once the stored organization resolves; a
    // render-phase sync here previously caused "too many re-renders".
    expect(await screen.findByRole('heading', { name: 'Status' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save profile' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Suspend' })).toBeInTheDocument();

    await waitFor(() => {
      const nameInput = screen.getByLabelText('Name') as HTMLInputElement;
      expect(nameInput.value).toBe('Demo Trading Co');
    });
  }, 15000);
});
