import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { PaymentForm } from '@/features/payments/payment-form';
import * as paymentsService from '@/features/payments/service';

jest.mock('@/features/payments/service', () => ({
  createPayment: jest.fn(),
  listSettleableDocuments: jest.fn(),
}));

const createPaymentMock = jest.mocked(paymentsService.createPayment);
const listSettleableDocumentsMock = jest.mocked(paymentsService.listSettleableDocuments);

const documents = [
  {
    id: 'sale-1',
    type: 'sale' as const,
    document_number: 'SALE-000001',
    counterparty_name: 'Ada Obi',
    total: '25.0000',
    settled: '0.0000',
    outstanding: '25.0000',
    currency: 'NGN',
    occurred_on: '2026-12-01',
  },
];

const recordedPayment = {
  id: 'pay-1',
  organization_id: 'org-1',
  direction: 'in' as const,
  payment_number: 1,
  document_number: 'PAY-000001',
  status: 'recorded' as const,
  voided_at: null,
  method: 'cash' as const,
  currency: 'NGN',
  amount: '25.0000',
  customer_id: null,
  supplier_id: null,
  reference: null,
  paid_on: '2026-12-31',
  paid_at: '2026-12-31T00:00:00Z',
  note: null,
  created_at: '2026-12-31T00:00:00Z',
  updated_at: '2026-12-31T00:00:00Z',
};

describe('PaymentForm', () => {
  beforeEach(() => {
    createPaymentMock.mockReset();
    listSettleableDocumentsMock.mockReset();
    listSettleableDocumentsMock.mockResolvedValue(documents);
  });

  it('loads settleable documents and submits an allocation for the chosen one', async () => {
    createPaymentMock.mockResolvedValue(recordedPayment);
    const onCreated = jest.fn();

    render(<PaymentForm organizationId="org-1" onCreated={onCreated} />);

    await screen.findByRole('option', { name: /SALE-000001/ });
    fireEvent.change(screen.getByLabelText('Document'), {
      target: { value: 'sale-1' },
    });
    await waitFor(() => {
      expect(screen.getByLabelText('Amount')).toHaveValue('25.0000');
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Record payment' }));
    });

    expect(createPaymentMock).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({
        direction: 'in',
        method: 'cash',
        allocations: [{ type: 'sale', id: 'sale-1', amount: '25.0000' }],
      }),
    );
    expect(onCreated).toHaveBeenCalledWith(recordedPayment);
  });

  it('validates the amount before calling the API', async () => {
    render(<PaymentForm organizationId="org-1" onCreated={jest.fn()} />);

    await screen.findByRole('option', { name: /SALE-000001/ });
    fireEvent.change(screen.getByLabelText('Document'), {
      target: { value: 'sale-1' },
    });
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: 'abc' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Record payment' }));
    });

    expect(screen.getByText(/at most 4 decimal places/i)).toBeInTheDocument();
    expect(createPaymentMock).not.toHaveBeenCalled();
  });
});
