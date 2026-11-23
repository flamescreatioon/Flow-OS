import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { ActiveOrganizationProvider } from '@/features/organizations/active-organization-context';
import { SessionProvider } from '@/features/auth/session-context';
import { PosTerminal } from '@/features/pos/pos-terminal';
import * as posService from '@/features/pos/service';
import * as catalogueService from '@/features/catalogue/service';
import * as inventoryService from '@/features/inventory/service';
import * as invoicingService from '@/features/invoicing/service';
import * as authService from '@/features/auth/service';
import * as organizationsService from '@/features/organizations/service';

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
}));

jest.mock('@/features/pos/service', () => ({
  ...jest.requireActual('@/features/pos/service'),
  listPosCatalog: jest.fn(),
  createSale: jest.fn(),
}));

jest.mock('@/features/catalogue/service', () => ({
  listCategories: jest.fn(),
}));

jest.mock('@/features/inventory/service', () => ({
  listInventoryLocations: jest.fn(),
}));

jest.mock('@/features/invoicing/service', () => ({
  getTaxSettings: jest.fn(),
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
const listPosCatalogMock = jest.mocked(posService.listPosCatalog);
const createSaleMock = jest.mocked(posService.createSale);
const listCategoriesMock = jest.mocked(catalogueService.listCategories);
const listInventoryLocationsMock = jest.mocked(inventoryService.listInventoryLocations);
const getTaxSettingsMock = jest.mocked(invoicingService.getTaxSettings);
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

const product = {
  id: 'p1',
  name: 'Indomie',
  sku: 'IND-001',
  barcode: null,
  type: 'stocked' as const,
  price: '10.0000',
  available_quantity: '42.500',
};

const catalogPage = {
  data: [product],
  current_page: 1,
  last_page: 1,
  per_page: 24,
  total: 1,
};

const completedSale = {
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

function renderTerminal(): void {
  render(
    <SessionProvider>
      <ActiveOrganizationProvider>
        <PosTerminal organizationId="org-1" currency="NGN" />
      </ActiveOrganizationProvider>
    </SessionProvider>,
  );
}

describe('PosTerminal', () => {
  beforeEach(() => {
    window.localStorage.clear();
    sessionStorage.clear();
    window.localStorage.setItem(
      'flowos.activeOrganizationId',
      JSON.stringify('org-1'),
    );
    usePathnameMock.mockReset();
    usePathnameMock.mockReturnValue('/pos');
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
    listInventoryLocationsMock.mockReset();
    listInventoryLocationsMock.mockResolvedValue({
      data: [location],
      current_page: 1,
      last_page: 1,
      per_page: 100,
      total: 1,
    });
    listCategoriesMock.mockReset();
    listCategoriesMock.mockResolvedValue({
      data: [],
      current_page: 1,
      last_page: 1,
      per_page: 100,
      total: 0,
    });
    getTaxSettingsMock.mockReset();
    getTaxSettingsMock.mockResolvedValue({
      organization_id: 'org-1',
      tax_enabled: false,
      tax_rate_percent: null,
      tax_mode: 'exclusive',
      updated_at: '2026-11-01T00:00:00Z',
    });
    listPosCatalogMock.mockReset();
    listPosCatalogMock.mockResolvedValue(catalogPage);
    createSaleMock.mockReset();
  });

  it('lists catalog products with price and stock', async () => {
    renderTerminal();

    expect(await screen.findByText('Indomie')).toBeInTheDocument();
    expect(screen.getByText('₦10.00')).toBeInTheDocument();
    expect(screen.getByText('42.5 left')).toBeInTheDocument();
    expect(listPosCatalogMock).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({ locationId: 'loc-1' }),
    );
  });

  it('adds a product, changes quantity, and charges with canonical strings', async () => {
    createSaleMock.mockResolvedValue(completedSale);
    renderTerminal();

    fireEvent.click(await screen.findByRole('button', { name: /Indomie/ }));
    expect(screen.getByText('Cart (1)')).toBeInTheDocument();

    // Two items at 10.0000 -> 20.0000 line, subtotal, and grand total.
    fireEvent.click(
      screen.getByRole('button', { name: 'Increase Indomie quantity' }),
    );
    expect(screen.getAllByText('₦20.00').length).toBe(3);

    fireEvent.click(screen.getByRole('button', { name: /Charge ₦20\.00/ }));

    // The tender is prefilled with the exact total and cash shows change.
    const tendered = screen.getByLabelText('Cash received') as HTMLInputElement;
    expect(tendered.value).toBe('20.0000');
    expect(screen.getByText('Change:')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Complete sale' }));
    });

    await screen.findByText('Sale SALE-000001 completed');
    expect(createSaleMock).toHaveBeenCalledTimes(1);
    expect(createSaleMock).toHaveBeenCalledWith(
      'org-1',
      {
        location_id: 'loc-1',
        lines: [{ product_id: 'p1', quantity: '2', discount: null }],
        payment_method: 'cash',
        amount_paid: '20.0000',
      },
      expect.any(String),
    );
  });

  it('keeps the idempotency key across a retry after a failure', async () => {
    createSaleMock.mockRejectedValueOnce(new Error('network down'));
    createSaleMock.mockResolvedValueOnce(completedSale);
    renderTerminal();

    fireEvent.click(await screen.findByRole('button', { name: /Indomie/ }));
    fireEvent.click(screen.getByRole('button', { name: /Charge ₦10\.00/ }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Complete sale' }));
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to complete the sale. Try again.',
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Complete sale' }));
    });

    await screen.findByText('Sale SALE-000001 completed');

    const [firstCall, secondCall] = createSaleMock.mock.calls;
    expect(firstCall[2]).toBe(secondCall[2]);
  });

  it('rejects a short tender before calling the API', async () => {
    renderTerminal();

    fireEvent.click(await screen.findByRole('button', { name: /Indomie/ }));
    fireEvent.click(screen.getByRole('button', { name: /Charge ₦10\.00/ }));

    const tendered = screen.getByLabelText('Cash received') as HTMLInputElement;
    fireEvent.change(tendered, { target: { value: '5.0000' } });

    expect(screen.getByText('The amount received is short of the total.')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Complete sale' }));
    });

    expect(createSaleMock).not.toHaveBeenCalled();
  });

  it('adds an exact SKU hit straight to the cart from the search box', async () => {
    renderTerminal();

    const search = await screen.findByPlaceholderText('Search name, or scan a barcode / SKU…');
    fireEvent.change(search, { target: { value: 'IND-001' } });
    await waitFor(() => {
      expect(listPosCatalogMock).toHaveBeenCalledWith(
        'org-1',
        expect.objectContaining({ search: 'IND-001' }),
      );
    });
    fireEvent.keyDown(search, { key: 'Enter' });

    expect(await screen.findByText('Cart (1)')).toBeInTheDocument();
  });

  it('holds the cart as a ticket and resumes it later', async () => {
    renderTerminal();

    fireEvent.click(await screen.findByRole('button', { name: /Indomie/ }));
    expect(screen.getByText('Cart (1)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hold' }));

    // The cart empties and the ticket is parked with its total.
    expect(screen.getByText('Cart (0)')).toBeInTheDocument();
    expect(screen.getByText('Held tickets (1)')).toBeInTheDocument();
    expect(screen.getByText('#1')).toBeInTheDocument();
    expect(screen.getByText('Cart held as #1.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));

    expect(screen.getByText('Cart (1)')).toBeInTheDocument();
    expect(screen.queryByText('Held tickets (1)')).not.toBeInTheDocument();
    expect(screen.getByText('Resumed #1.')).toBeInTheDocument();
  });

  it('refuses to resume a ticket while the cart is not empty', async () => {
    renderTerminal();

    fireEvent.click(await screen.findByRole('button', { name: /Indomie/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Hold' }));

    // Start a new cart, then try to resume the held ticket.
    fireEvent.click(screen.getByRole('button', { name: /Indomie/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));

    expect(
      screen.getByText('Hold or clear the current cart before resuming another.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Held tickets (1)')).toBeInTheDocument();
    expect(screen.getByText('Cart (1)')).toBeInTheDocument();
  });

  it('discards a held ticket without touching the cart', async () => {
    renderTerminal();

    fireEvent.click(await screen.findByRole('button', { name: /Indomie/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Hold' }));

    fireEvent.click(screen.getByRole('button', { name: 'Discard #1' }));

    expect(screen.queryByText('Held tickets (1)')).not.toBeInTheDocument();
    expect(screen.getByText('Discarded #1.')).toBeInTheDocument();
    expect(screen.getByText('Cart (0)')).toBeInTheDocument();
  });
});
