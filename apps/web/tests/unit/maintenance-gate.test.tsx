import { render, screen } from '@testing-library/react';
import { MaintenanceGate } from '@/features/platform/maintenance-gate';
import * as platformService from '@/features/platform/service';
import type { PublicStatus } from '@/types';

jest.mock('@/features/platform/service', () => ({
  getPublicStatus: jest.fn(),
}));

const getPublicStatusMock = jest.mocked(platformService.getPublicStatus);

const up: PublicStatus = {
  maintenance_mode: false,
  announcement: null,
  support_email: null,
  signup_enabled: true,
  waitlist_enabled: true,
};

const down: PublicStatus = {
  maintenance_mode: true,
  announcement: 'Back at 6pm.',
  support_email: 'help@flowos.ng',
  signup_enabled: true,
  waitlist_enabled: true,
};

describe('MaintenanceGate', () => {
  beforeEach(() => {
    getPublicStatusMock.mockReset();
  });

  it('renders the site when the platform is up', async () => {
    getPublicStatusMock.mockResolvedValue(up);

    render(
      <MaintenanceGate>
        <p>app content</p>
      </MaintenanceGate>,
    );

    expect(await screen.findByText('app content')).toBeInTheDocument();
  });

  it('replaces the site with the maintenance screen', async () => {
    getPublicStatusMock.mockResolvedValue(down);

    render(
      <MaintenanceGate>
        <p>app content</p>
      </MaintenanceGate>,
    );

    expect(await screen.findByText(/we'll be back shortly/i)).toBeInTheDocument();
    expect(screen.queryByText('app content')).not.toBeInTheDocument();
    expect(screen.getByText('Back at 6pm.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'help@flowos.ng' })).toBeInTheDocument();
  });

  it('renders the site when the status cannot be read', async () => {
    getPublicStatusMock.mockRejectedValue(new Error('offline'));

    render(
      <MaintenanceGate>
        <p>app content</p>
      </MaintenanceGate>,
    );

    expect(await screen.findByText('app content')).toBeInTheDocument();
  });

  it('uses a server-resolved status without asking again', () => {
    render(
      <MaintenanceGate initialStatus={down}>
        <p>app content</p>
      </MaintenanceGate>,
    );

    expect(screen.getByText(/we'll be back shortly/i)).toBeInTheDocument();
    expect(getPublicStatusMock).not.toHaveBeenCalled();
  });
});
