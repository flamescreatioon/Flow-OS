import {
  cashSuggestions,
  computeDisplayChange,
  computeDisplayTotals,
  estimateReturnRefund,
} from '@/features/pos/sale-display-totals';

describe('computeDisplayTotals', () => {
  it('totals a tax-free cart exactly', () => {
    const result = computeDisplayTotals(
      [
        { quantity: '2.5', unitPrice: '10.0000', discount: '0' },
        { quantity: '1', unitPrice: '15.0000', discount: '5' },
      ],
      null,
      'exclusive',
    );

    expect(result).not.toBeNull();
    expect(result?.lineTotals).toEqual(['25.0000', '10.0000']);
    expect(result?.subtotal).toBe('35.0000');
    expect(result?.discountTotal).toBe('5.0000');
    expect(result?.taxTotal).toBe('0.0000');
    expect(result?.grandTotal).toBe('35.0000');
  });

  it('adds exclusive tax on top with half-up rounding', () => {
    // 2 x 1500 = 3000; 7.5% = 225; grand 3225 — the shared money vector.
    const result = computeDisplayTotals(
      [{ quantity: '2', unitPrice: '1500.0000', discount: '0' }],
      '7.5000',
      'exclusive',
    );

    expect(result?.lineTotals).toEqual(['3000.0000']);
    expect(result?.taxAmounts).toEqual(['225.0000']);
    expect(result?.subtotal).toBe('3000.0000');
    expect(result?.grandTotal).toBe('3225.0000');
  });

  it('extracts inclusive tax from the stated price', () => {
    // 1075 stated at 7.5% inclusive: tax 75, subtotal 1000 — the shared vector.
    const result = computeDisplayTotals(
      [{ quantity: '1', unitPrice: '1075.0000', discount: '0' }],
      '7.5000',
      'inclusive',
    );

    expect(result?.taxAmounts).toEqual(['75.0000']);
    expect(result?.subtotal).toBe('1000.0000');
    expect(result?.grandTotal).toBe('1075.0000');
  });

  it('rounds half-up once per line: 3 x 82.375 stays exact', () => {
    // 3.125 x 82.375 = 257.421875 -> 257.4219 at scale 4.
    const result = computeDisplayTotals(
      [{ quantity: '3.125', unitPrice: '82.3750', discount: '0' }],
      null,
      'exclusive',
    );

    expect(result?.lineTotals).toEqual(['257.4219']);
    expect(result?.grandTotal).toBe('257.4219');
  });

  it('returns null for a discount larger than the line', () => {
    const result = computeDisplayTotals(
      [{ quantity: '1', unitPrice: '10.0000', discount: '11' }],
      null,
      'exclusive',
    );

    expect(result).toBeNull();
  });

  it('returns null for malformed money strings instead of guessing', () => {
    expect(
      computeDisplayTotals(
        [{ quantity: '1', unitPrice: 'abc', discount: '0' }],
        null,
        'exclusive',
      ),
    ).toBeNull();
    expect(
      computeDisplayTotals(
        [{ quantity: '1', unitPrice: '1.00005', discount: '0' }],
        null,
        'exclusive',
      ),
    ).toBeNull();
  });
});

describe('computeDisplayChange', () => {
  it('computes the change exactly', () => {
    expect(computeDisplayChange('30.0000', '26.8750')).toBe('3.1250');
    expect(computeDisplayChange('20', '20.0000')).toBe('0.0000');
  });

  it('returns null when the tender is short or malformed', () => {
    expect(computeDisplayChange('20.0000', '25.0000')).toBeNull();
    expect(computeDisplayChange('naira', '25.0000')).toBeNull();
  });
});

describe('cashSuggestions', () => {
  it('suggests the exact total and note round-ups', () => {
    expect(cashSuggestions('1020.0000')).toEqual([
      '1020.0000',
      '1500.0000',
      '2000.0000',
    ]);
  });

  it('suggests the first note when the total is zero', () => {
    expect(cashSuggestions('0.0000')).toEqual(['0.0000', '500.0000', '1000.0000']);
  });
});

describe('estimateReturnRefund', () => {
  it('refunds the full line on a full return', () => {
    const result = estimateReturnRefund(
      [
        {
          soldQuantity: '2.500',
          returnedQuantity: '2.500',
          lineTotal: '25.0000',
          taxAmount: '0.0000',
        },
      ],
      'exclusive',
    );

    expect(result).not.toBeNull();
    expect(result?.lineTotals).toEqual(['25.0000']);
    expect(result?.refundTotal).toBe('25.0000');
  });

  it('prorates a partial return and adds exclusive tax', () => {
    const result = estimateReturnRefund(
      [
        {
          soldQuantity: '3.000',
          returnedQuantity: '1.000',
          lineTotal: '30.0000',
          taxAmount: '2.2500',
        },
      ],
      'exclusive',
    );

    expect(result?.lineTotals).toEqual(['10.0000']);
    expect(result?.refundTotal).toBe('10.7500');
  });

  it('keeps inclusive tax inside the refunded line total', () => {
    const result = estimateReturnRefund(
      [
        {
          soldQuantity: '1.000',
          returnedQuantity: '1.000',
          lineTotal: '1075.0000',
          taxAmount: '75.0000',
        },
      ],
      'inclusive',
    );

    expect(result?.refundTotal).toBe('1075.0000');
  });

  it('returns null for an out-of-range or malformed quantity', () => {
    expect(
      estimateReturnRefund(
        [
          {
            soldQuantity: '1.000',
            returnedQuantity: '2.000',
            lineTotal: '10.0000',
            taxAmount: '0.0000',
          },
        ],
        'exclusive',
      ),
    ).toBeNull();

    expect(
      estimateReturnRefund(
        [
          {
            soldQuantity: '1.000',
            returnedQuantity: 'abc',
            lineTotal: '10.0000',
            taxAmount: '0.0000',
          },
        ],
        'exclusive',
      ),
    ).toBeNull();
  });
});
