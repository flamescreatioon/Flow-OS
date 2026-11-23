import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemberRolesForm } from '@/features/admin/member-roles-form';
import * as adminService from '@/features/admin/service';

jest.mock('@/features/admin/service', () => ({
  assignMembershipRoles: jest.fn(),
}));

const assignMock = jest.mocked(adminService.assignMembershipRoles);

const membership = {
  id: 'm1',
  status: 'active' as const,
  joined_at: '2026-10-01T00:00:00Z',
  suspended_at: null,
  revoked_at: null,
  created_at: '2026-10-01T00:00:00Z',
  user: { id: 'u1', name: 'Ada Obi', email: 'ada@example.com' },
  roles: [
    {
      id: 'r1',
      name: 'Member',
      slug: 'member',
      description: null,
      is_system: true,
    },
  ],
};

const roles = [
  { id: 'r1', name: 'Member', slug: 'member', description: null, is_system: true, created_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-01T00:00:00Z' },
  { id: 'r2', name: 'Cashier', slug: 'cashier', description: 'Runs the till', is_system: false, created_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-01T00:00:00Z' },
];

describe('MemberRolesForm', () => {
  beforeEach(() => {
    assignMock.mockReset();
  });

  it('saves the selected role set, replacing the previous one', async () => {
    assignMock.mockResolvedValueOnce([]);

    render(
      <MemberRolesForm
        organizationId="org1"
        membership={membership}
        roles={roles}
        onSaved={jest.fn()}
        onCancel={jest.fn()}
      />,
    );

    const memberCheckbox = screen.getByLabelText(/Member/i) as HTMLInputElement;
    const cashierCheckbox = screen.getByLabelText(/Cashier/i) as HTMLInputElement;
    expect(memberCheckbox.checked).toBe(true);
    expect(cashierCheckbox.checked).toBe(false);

    await act(async () => {
      fireEvent.click(memberCheckbox);
      fireEvent.click(cashierCheckbox);
      fireEvent.click(screen.getByRole('button', { name: 'Save roles' }));
    });

    await waitFor(() => {
      expect(assignMock).toHaveBeenCalledWith('org1', 'm1', ['r2']);
    });
  });

  it('shows the API error when the assignment is rejected', async () => {
    assignMock.mockRejectedValueOnce(new Error('last owner cannot be demoted'));

    render(
      <MemberRolesForm
        organizationId="org1"
        membership={membership}
        roles={roles}
        onSaved={jest.fn()}
        onCancel={jest.fn()}
      />,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save roles' }));
    });

    expect(
      await screen.findByText('Something went wrong. Please try again.'),
    ).toBeInTheDocument();
  });
});
