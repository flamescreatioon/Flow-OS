import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useRouter } from 'next/navigation';
import { OnboardingWizard } from '@/features/onboarding/onboarding-wizard';
import * as organizationsService from '@/features/organizations/service';
import { ActiveOrganizationProvider } from '@/features/organizations/active-organization-context';
import { SessionProvider } from '@/features/auth/session-context';
import * as authService from '@/features/auth/service';
import { ApiError } from '@/lib/api';

jest.mock('next/navigation', () => ({
  useRouter: jest.fn(),
}));

jest.mock('@/features/organizations/service', () => ({
  listOrganizations: jest.fn(),
  createOrganization: jest.fn(),
  updateOrganization: jest.fn(),
}));

jest.mock('@/features/auth/service', () => ({
  me: jest.fn(),
  logout: jest.fn(),
}));

const useRouterMock = jest.mocked(useRouter);
const createOrganizationMock = jest.mocked(organizationsService.createOrganization);
const updateOrganizationMock = jest.mocked(organizationsService.updateOrganization);
const listOrganizationsMock = jest.mocked(organizationsService.listOrganizations);
const meMock = jest.mocked(authService.me);

const pushMock = jest.fn();

const testOrg = {
  id: 'org-1',
  name: 'Acme Trading',
  slug: 'acme-trading',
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

function renderWizard(): void {
  render(
    <SessionProvider>
      <ActiveOrganizationProvider>
        <OnboardingWizard />
      </ActiveOrganizationProvider>
    </SessionProvider>,
  );
}

describe('OnboardingWizard', () => {
  beforeEach(() => {
    window.localStorage.clear();
    pushMock.mockReset();
    useRouterMock.mockReturnValue({ push: pushMock } as unknown as ReturnType<typeof useRouter>);
    meMock.mockReset();
    meMock.mockResolvedValue({
      id: 'u1',
      name: 'Ada Obi',
      email: 'ada@example.com',
      status: 'active',
      platform_role: null,
      email_verified_at: null,
      created_at: '2026-10-01T00:00:00Z',
      updated_at: '2026-10-01T00:00:00Z',
    });
    listOrganizationsMock.mockReset();
    listOrganizationsMock.mockResolvedValue({
      data: [],
      current_page: 1,
      last_page: 1,
      per_page: 100,
      total: 0,
    });
    createOrganizationMock.mockReset();
    createOrganizationMock.mockResolvedValue(testOrg);
    updateOrganizationMock.mockReset();
    updateOrganizationMock.mockResolvedValue(testOrg);
  });

  it('blocks continue when business basics are invalid', () => {
    renderWizard();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('Business name is required.')).toBeInTheDocument();
    expect(screen.getByText(/Slug is required/)).toBeInTheDocument();
    expect(screen.getByText(/Step 1 of 4/)).toBeInTheDocument();
  });

  it('auto-suggests the slug from the business name', () => {
    renderWizard();
    fireEvent.change(screen.getByLabelText('Business name'), {
      target: { value: 'Acme Trading Co' },
    });
    expect(screen.getByLabelText('Slug')).toHaveValue('acme-trading-co');
  });

  it('blocks invalid email on the contact step', () => {
    renderWizard();
    fireEvent.change(screen.getByLabelText('Business name'), { target: { value: 'Acme' } });
    fireEvent.change(screen.getByLabelText('Slug'), { target: { value: 'acme' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
  });

  it('shows a review summary and submits the create payload', async () => {
    renderWizard();
    fireEvent.change(screen.getByLabelText('Business name'), { target: { value: 'Acme' } });
    fireEvent.change(screen.getByLabelText('Slug'), { target: { value: 'acme' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '08012345678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(screen.getByLabelText('Review your business details')).toBeInTheDocument();
    expect(screen.getByText('08012345678')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Create business' }));
    await waitFor(() => {
      expect(createOrganizationMock).toHaveBeenCalledWith(
        { name: 'Acme', slug: 'acme', timezone: 'Africa/Lagos', currency: 'NGN' },
        expect.objectContaining({ idempotencyKey: expect.any(String) }),
      );
    });
    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith('/dashboard?onboarding=tour');
    });
  });

  it('displays server field errors inline', async () => {
    createOrganizationMock.mockRejectedValue(
      new ApiError(422, 'VALIDATION_ERROR', 'Slug taken.', { slug: ['Slug is taken.'] }),
    );
    renderWizard();
    fireEvent.change(screen.getByLabelText('Business name'), { target: { value: 'Acme' } });
    fireEvent.change(screen.getByLabelText('Slug'), { target: { value: 'acme' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create business' }));
    expect(await screen.findByText('Slug taken.')).toBeInTheDocument();
    expect(await screen.findByText('Slug is taken.')).toBeInTheDocument();
  });
});
