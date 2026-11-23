import { render, screen } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { ActiveOrganizationProvider } from '@/features/organizations/active-organization-context';
import { SessionProvider } from '@/features/auth/session-context';
import PosSalesHistoryPage from '@/app/(pos)/pos/sales/page';
import * as posService from '@/features/pos/service';
import * as authService from '@/features/auth/service';
import * as organizationsService from '@/features/organizations/service';

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
}));

jest.mock('@/features/pos/service', () => ({
  listSales: jest.fn(),
}));

jest.mock('@/features/organizations/service', () => ({
  listOrganizations: jest.fn(),
  createOrganization: jest.fn(),
}));

jest.mock('@/features/auth/service', () => ({
  me: jest.fn(),
  logout: jest.fn(),
}));

const usePathnameMock = jest.mocked(usePathname);
const listSalesMock = jest.mocked(posService.listSales);
const meMock = jest.mocked(authService.me);
const listOrganizationsMock = jest.mocked(organizationsService.listOrganizations);

const testUser = {
  id: 'u1',
  name: 'Ada Obi',
  email: 'ada@example.com',
  status: 'active',
  platform_role: null,
  email_verified_at: '2026-10-01T00:00:00Z',
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-10-01T00:00:00Z',
};

const organizations = [
  {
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
  },
];

const sales = [
  {
    id: 'sale-1',
    organization_id: 'org-1',
    customer_id: null,
    customer_name: null,
    location_id: 'loc-1',
    sale_number: 1,
    document_number: 'SALE-000001',
    status: 'finalized' as const,
    voided_at: null,
    payment_method: 'cash' as const,
    currency: 'NGN',
    tax_rate_percent: null,
    tax_mode: null,
    subtotal: '20.0000',
    discount_total: '0.0000',
    tax_total: '0.0000',
    grand_total: '20.0000',
    amount_paid: '20.0000',
    change_due: '0.0000',
    sold_on: '2026-11-08',
    sold_at: '2026-11-08T09:00:00Z',
    note: null,
    created_at: '2026-11-08T09:00:00Z',
    updated_at: '2026-11-08T09:00:00Z',
  },
];

function renderPage(): void {
  render(
    <SessionProvider>
      <ActiveOrganizationProvider>
        <PosSalesHistoryPage />
      </ActiveOrganizationProvider>
    </SessionProvider>,
  );
}

describe('PosSalesHistoryPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem(
      'flowos.activeOrganizationId',
      JSON.stringify('org-1'),
    );
    usePathnameMock.mockReset();
    usePathnameMock.mockReturnValue('/pos/sales');
    meMock.mockReset();
    meMock.mockResolvedValue(testUser);
    listOrganizationsMock.mockReset();
    listOrganizationsMock.mockResolvedValue({
      data: organizations,
      current_page: 1,
      last_page: 1,
      per_page: 100,
      total: 1,
    });
    listSalesMock.mockReset();
    listSalesMock.mockResolvedValue({
      data: sales,
      current_page: 1,
      last_page: 1,
      per_page: 25,
      total: 1,
    });
  });

  it('lists sales with receipt number, customer, payment method, and total', async () => {
    renderPage();

    expect(await screen.findByText('SALE-000001')).toBeInTheDocument();
    expect(screen.getByText('Walk-in')).toBeInTheDocument();
    expect(screen.getByText('Cash')).toBeInTheDocument();
    expect(screen.getByText('₦20.00')).toBeInTheDocument();
    expect(screen.getByText('finalized')).toBeInTheDocument();

    const viewLink = screen.getByRole('link', { name: 'View' });
    expect(viewLink).toHaveAttribute('href', '/pos/sales/sale-1');
  });

  it('shows an empty state when no sales exist', async () => {
    listSalesMock.mockResolvedValue({
      data: [],
      current_page: 1,
      last_page: 1,
      per_page: 25,
      total: 0,
    });
    renderPage();

    expect(await screen.findByText(/No sales yet/)).toBeInTheDocument();
  });
});
