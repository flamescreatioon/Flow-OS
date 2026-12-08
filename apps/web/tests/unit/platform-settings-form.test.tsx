import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AdminSettingsPage from '@/app/admin/settings/page';
import * as platformService from '@/features/platform/service';
import type { LandingContent, PlatformSettings } from '@/types';

jest.mock('@/features/platform/service', () => ({
  getSettings: jest.fn(),
  updateSettings: jest.fn(),
  getLandingContent: jest.fn(),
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
const getLandingContentMock = jest.mocked(platformService.getLandingContent);

const defaults: PlatformSettings = {
  signup_enabled: true,
  waitlist_enabled: true,
  maintenance_mode: false,
  support_email: 'support@flowos.ng',
  announcement: null,
  landing_content: null,
};

const landing: LandingContent = {
  hero: {
    eyebrow: 'BUILT FOR NIGERIAN BUSINESS',
    title: 'Sell every day, with or without internet.',
    subtitle: 'Offline-first POS.',
    primary_cta_label: 'Get Started Now',
    primary_cta_href: '/register',
    secondary_cta_label: 'See How It Works',
    secondary_cta_href: '#solutions',
    social_proof: 'Trusted by 500+ shops.',
  },
  trusted_by: ['Retail'],
  features: {
    title: 'Everything you need',
    items: [{ title: 'Fast offline POS', body: 'Ring up sales in seconds.' }],
  },
  pricing: {
    title: 'Simple pricing',
    subtitle: 'Start with one shop.',
    plans: [
      {
        name: 'Basic',
        monthly: 2500000,
        yearly: 25000000,
        blurb: 'For single shops.',
        features: ['Single branch POS'],
        featured: false,
        cta_label: null,
        cta_href: null,
      },
    ],
  },
  faq: {
    title: 'Frequently Asked Questions',
    subtitle: 'Answers about offline sales.',
    items: [{ q: 'What is flowOS?', a: 'An offline-capable OS.' }],
  },
  footer: {
    tagline: 'The operating system for Nigerian businesses.',
    support_email: 'support@flowos.ng',
  },
};

describe('AdminSettingsPage', () => {
  beforeEach(() => {
    getSettingsMock.mockReset();
    updateSettingsMock.mockReset();
    getLandingContentMock.mockReset();
    getLandingContentMock.mockResolvedValue(landing);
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

  it('saves edited landing copy alongside the switches', async () => {
    getSettingsMock.mockResolvedValueOnce(defaults);
    updateSettingsMock.mockResolvedValueOnce(defaults);

    render(<AdminSettingsPage />);

    const headline = await screen.findByLabelText('Headline');
    fireEvent.change(headline, {
      target: { value: 'Run your shop from anywhere.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save settings/i }));

    await waitFor(() => {
      expect(updateSettingsMock).toHaveBeenCalledWith(
        expect.objectContaining({
          landing_content: expect.objectContaining({
            hero: expect.objectContaining({ title: 'Run your shop from anywhere.' }),
          }),
        }),
      );
    });
  });
});
