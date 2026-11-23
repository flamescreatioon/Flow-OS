import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { usePathname, useParams, useSearchParams } from 'next/navigation';
import { ActiveOrganizationProvider } from '@/features/organizations/active-organization-context';
import { SessionProvider } from '@/features/auth/session-context';
import SaleDetailPage from '@/app/(pos)/pos/sales/[id]/page';
import * as posService from '@/features/pos/service';
import * as authService from '@/features/auth/service';
import * as organizationsService from '@/features/organizations/service';

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
  useParams: jest.fn(),
  useSearchParams: jest.fn(),
}));

jest.mock('@/features/pos/service', () => ({
  ...jest.requireActual('@/features/pos/service'),
  getSale: jest.fn(),
  voidSale: jest.fn(),
  createSaleReturn: jest.fn(),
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
const useParamsMock = jest.mocked(useParams);
const useSearchParamsMock = jest.mocked(useSearchParams);
const getSaleMock = jest.mocked(posService.getSale);
const voidSaleMock = jest.mocked(posService.voidSale);
const createSaleReturnMock = jest.mocked(posService.createSaleReturn);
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

const location = {
  id: 'loc-1',
  organization_id: 'org-1',
  branch_id: null,
  code: 'MAIN',
  name: 'Main Shop',
  archived_at: null,
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
};

const sale = {
  id: 'sale-1',
  organization_id: 'org-1',
  customer_id: null,
  customer_name: null,
  location_id: 'loc-1',
  location,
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
  lines: [
    {
      id: 'line-1',
      sale_id: 'sale-1',
      product_id: 'p1',
      description: 'Indomie',
      quantity: '2.000',
      unit_price: '10.0000',
      discount: '0.0000',
      tax_amount: '0.0000',
      line_total: '20.0000',
    },
  ],
  created_at: '2026-11-08T09:00:00Z',
  updated_at: '2026-11-08T09:00:00Z',
};

const voidedSale = {
  ...sale,
  status: 'voided' as const,
  voided_at: '2026-11-08T10:00:00Z',
};

const saleReturn = {
  id: 'ret-1',
  organization_id: 'org-1',
  sale_id: 'sale-1',
  return_number: 1,
  document_number: 'SRT-000001',
  status: 'recorded' as const,
  refund_method: 'cash' as const,
  currency: 'NGN',
  subtotal: '10.0000',
  discount_total: '0.0000',
  tax_total: '0.0000',
  refund_total: '10.0000',
  reason: null,
  returned_on: '2026-11-09',
  returned_at: '2026-11-09T09:00:00Z',
  lines: [
    {
      id: 'rl-1',
      sale_return_id: 'ret-1',
      sale_line_id: 'line-1',
      product_id: 'p1',
      description: 'Indomie',
      quantity: '1.000',
      unit_price: '10.0000',
      discount: '0.0000',
      tax_amount: '0.0000',
      line_total: '10.0000',
    },
  ],
  created_at: '2026-11-09T09:00:00Z',
  updated_at: '2026-11-09T09:00:00Z',
};

function renderPage(): void {
  render(
    <SessionProvider>
      <ActiveOrganizationProvider>
        <SaleDetailPage />
      </ActiveOrganizationProvider>
    </SessionProvider>,
  );
}

describe('SaleDetailPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem(
      'flowos.activeOrganizationId',
      JSON.stringify('org-1'),
    );
    usePathnameMock.mockReset();
    usePathnameMock.mockReturnValue('/pos/sales/sale-1');
    useParamsMock.mockReset();
    useParamsMock.mockReturnValue({ id: 'sale-1' });
    useSearchParamsMock.mockReset();
    useSearchParamsMock.mockReturnValue(
      new URLSearchParams() as unknown as ReturnType<typeof useSearchParams>,
    );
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
    getSaleMock.mockReset();
    getSaleMock.mockResolvedValue(sale);
    voidSaleMock.mockReset();
    createSaleReturnMock.mockReset();
  });

  it('renders the receipt with totals and a print button', async () => {
    renderPage();

    expect(await screen.findByText('Receipt SALE-000001')).toBeInTheDocument();
    expect(screen.getByText('Walk-in')).toBeInTheDocument();
    // The total, the paid amount, and the line amount all render.
    expect(screen.getAllByText('₦20.00').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Print/ })).toBeInTheDocument();
  });

  it('voids through the confirm step and shows the voided state', async () => {
    voidSaleMock.mockResolvedValue(voidedSale);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Void sale' }));

    expect(screen.getByRole('alertdialog', { name: 'Void this sale' })).toHaveTextContent(
      'Void sale SALE-000001?',
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Void sale' }));
    });

    expect(voidSaleMock).toHaveBeenCalledWith('org-1', 'sale-1');
    await waitFor(() => {
      expect(screen.getByText(/This sale was voided/)).toBeInTheDocument();
    });
  });

  it('records a return and shows it on the sale', async () => {
    const returnedSale = { ...sale, returns: [saleReturn] };
    createSaleReturnMock.mockResolvedValue(saleReturn);
    getSaleMock
      .mockResolvedValueOnce(sale)
      .mockResolvedValueOnce(returnedSale);

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Return items' }));

    const quantity = screen.getByLabelText('Quantity of Indomie to return');
    fireEvent.change(quantity, { target: { value: '1' } });

    // The display estimate mirrors the server's proration.
    expect(screen.getByText(/Estimated refund:/)).toHaveTextContent('₦10.00');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Record return' }));
    });

    expect(createSaleReturnMock).toHaveBeenCalledWith(
      'org-1',
      'sale-1',
      {
        lines: [{ sale_line_id: 'line-1', quantity: '1' }],
        refund_method: 'cash',
        reason: null,
      },
      expect.any(String),
    );

    expect(
      await screen.findByText(/Return SRT-000001 recorded/),
    ).toBeInTheDocument();
    expect(await screen.findByText('SRT-000001')).toBeInTheDocument();
  });

  it('hides void once the sale has a recorded return', async () => {
    getSaleMock.mockResolvedValue({ ...sale, returns: [saleReturn] });

    renderPage();

    expect(await screen.findByText('SRT-000001')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Void sale' }),
    ).not.toBeInTheDocument();
  });
});
