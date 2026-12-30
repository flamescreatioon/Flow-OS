import { formatDecimalString } from '@/utils/decimal';
import { formatMoney } from '@/utils/money';
import type { Sale } from '@/types';

const METHOD_LABELS: Record<string, string> = {
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  card: 'Card',
  other: 'Other',
};

/**
 * The printable customer receipt for a sale. Rendered inside a
 * `.print-document` root so the print CSS hides everything else on the page
 * (the same mechanism the goods-receipt page uses).
 */
export function SaleReceipt({
  sale,
  organizationName,
  currency,
}: {
  sale: Sale;
  organizationName: string;
  currency: string;
}) {
  const money = (value: string) => formatMoney(value, currency);

  return (
    <div className="print-document mx-auto max-w-md space-y-5 rounded-2xl bg-surface p-6">
      <header className="text-center">
        <h2 className="text-lg font-semibold text-on-surface">{organizationName}</h2>
        <p className="mt-0.5 text-sm text-on-surface-variant">
          Receipt {sale.document_number}
        </p>
        <p className="text-xs text-on-surface-variant">
          {sale.sold_on}
          {sale.status === 'voided' ? ' · VOIDED' : ''}
        </p>
      </header>

      <dl className="space-y-1 text-sm">
        <div className="flex justify-between">
          <dt className="text-on-surface-variant">Customer</dt>
          <dd className="font-medium text-on-surface">{sale.customer_name ?? 'Walk-in'}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-on-surface-variant">Payment</dt>
          <dd className="font-medium capitalize text-on-surface">
            {METHOD_LABELS[sale.payment_method] ?? sale.payment_method}
          </dd>
        </div>
      </dl>

      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-gray-200 text-on-surface-variant">
            <th scope="col" className="py-2 font-medium">Item</th>
            <th scope="col" className="py-2 text-right font-medium">Qty</th>
            <th scope="col" className="py-2 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {(sale.lines ?? []).map((line) => (
            <tr key={line.id} className="border-b border-gray-100 last:border-0 align-top">
              <td className="py-2 pr-2 font-medium text-on-surface">
                {line.description}
                <span className="block text-xs font-normal text-on-surface-variant">
                  {formatDecimalString(line.quantity)} × {money(line.unit_price)}
                  {Number(line.discount) !== 0 ? ` − ${money(line.discount)}` : ''}
                </span>
              </td>
              <td className="py-2 text-right font-mono text-on-surface">
                {formatDecimalString(line.quantity)}
              </td>
              <td className="py-2 text-right font-mono text-on-surface">
                {money(line.line_total)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2} className="pt-3 text-right text-on-surface-variant">
              Subtotal
            </td>
            <td className="pt-3 text-right font-mono text-on-surface">{money(sale.subtotal)}</td>
          </tr>
          {Number(sale.discount_total) !== 0 && (
            <tr>
              <td colSpan={2} className="text-right text-on-surface-variant">
                Discount
              </td>
              <td className="text-right font-mono text-on-surface">
                −{money(sale.discount_total)}
              </td>
            </tr>
          )}
          {Number(sale.tax_total) !== 0 && (
            <tr>
              <td colSpan={2} className="text-right text-on-surface-variant">
                Tax{sale.tax_rate_percent ? ` (${formatDecimalString(sale.tax_rate_percent)}%)` : ''}
              </td>
              <td className="text-right font-mono text-on-surface">{money(sale.tax_total)}</td>
            </tr>
          )}
          <tr>
            <td colSpan={2} className="pt-2 text-right text-base font-semibold text-on-surface">
              Total
            </td>
            <td className="pt-2 text-right font-mono text-base font-semibold text-on-surface">
              {money(sale.grand_total)}
            </td>
          </tr>
          <tr>
            <td colSpan={2} className="text-right text-on-surface-variant">
              Paid
            </td>
            <td className="text-right font-mono text-on-surface">{money(sale.amount_paid)}</td>
          </tr>
          <tr>
            <td colSpan={2} className="text-right text-on-surface-variant">
              Change
            </td>
            <td className="text-right font-mono font-semibold text-on-surface">
              {money(sale.change_due)}
            </td>
          </tr>
        </tfoot>
      </table>

      <p className="text-center text-xs text-on-surface-variant">
        Thank you for your purchase.
      </p>
    </div>
  );
}
