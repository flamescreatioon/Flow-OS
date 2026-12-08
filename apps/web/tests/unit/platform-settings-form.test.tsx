import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AdminSettingsPage from '@/app/admin/settings/page';
import * as platformService from '@/features/platform/service';
import type { PlatformSettings } from '@/types';

jest.mock('@/features/platform/service', () => ({
  getSettings: jest.fn(),
  updateSettings: jest.fn(),
}));

const mockSession: { platform_role: 'super_admin' | 'support' | null } = {
  platform_role: 'super_admin',
};

jest.mock('@/features/auth/session-context', () => ({
  useSession: () => ({
    status: 'authenticated',
    user: { platform_role: mockSession.platform_role },
    refresh: jest.fn(),
    signOut: jest.fn(),
  }),
}));

const getSettingsMock = jest.mocked(platformService.getSettings);
const updateSettingsMock = jest.mocked(platformService.updateSettings);

const defaults: PlatformSettings = {
  signup_enabled: true,
  waitlist_enabled: true,
  maintenance_mode: false,
  support_email: 'support@flowos.ng',
  announcement: null,
};

describe('AdminSettingsPage', () => {
  beforeEach(() => {
    getSettingsMock.mockReset();
    updateSettingsMock.mockReset();
    mockSession.platform_role = 'super_admin';
  });

  it('loads settings and saves a changed toggle', async () => {
    getSettingsMock.mockResolvedValueOnce(defaults);
    updateSettingsMock.mockResolvedValueOnce({ ...defaults, signup_enabled: false });

    render(<AdminSettingsPage />);

    const signup = await screen.findByLabelText(/public signup/i);
    expect(signup).toBeChecked();

    fireEvent.click(signup);
    fireEvent.click(screen.getByRole('button', { name: /save settings/i }));

    await waitFor(() => {
      expect(updateSettingsMock).toHaveBeenCalledWith(
        expect.objectContaining({ signup_enabled: false }),
      );
    });
    expect(await screen.findByText('Settings saved.')).toBeInTheDocument();
  });

  it('is read-only for support accounts', async () => {
    mockSession.platform_role = 'support';
    getSettingsMock.mockResolvedValueOnce(defaults);

    render(<AdminSettingsPage />);

    const signup = await screen.findByLabelText(/public signup/i);
    expect(signup).toBeDisabled();
    expect(screen.queryByRole('button', { name: /save settings/i })).not.toBeInTheDocument();
    expect(
      screen.getByText(/support accounts have read-only access/i),
    ).toBeInTheDocument();
  });
});
