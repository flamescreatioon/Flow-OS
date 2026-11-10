/**
 * Display-only cart math for the POS terminal (ADR 0040).
 *
 * The server is the financial authority: it re-resolves prices and
 * recomputes every total when the sale is completed. These helpers exist so
 * the cashier sees exact numbers on screen before completing — they mirror
 * the declared calculation (quantity x price -> gross -> discount -> tax ->
 * line total, half-up rounding once at the currency scale) using scaled
 * BigIntegers, never binary floating point. Nothing computed here is sent to
 * the server except quantities and discounts the server re-validates.
 */

const QUANTITY_SCALE = 3;
const PRICE_SCALE = 4;
const RATE_DENOMINATOR = 10n ** 6n;

const DECIMAL_PATTERN = /^-?\d+(\.\d+)?$/;

function toScaled(value: string, scale: number): bigint | null {
  if (!DECIMAL_PATTERN.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const digits = fraction.slice(0, scale).padEnd(scale, '0');
  const rest = fraction.slice(scale);
  // Digits beyond the target scale would make the value inexact; treat the
  // input as malformed for our purposes rather than silently truncating.
  if (/[1-9]/.test(rest)) return null;
  return BigInt(whole + digits);
}

function fromScaled(value: bigint, scale: number): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const divisor = 10n ** BigInt(scale);
  const whole = absolute / divisor;
  const fraction = (absolute % divisor).toString().padStart(scale, '0');
  return `${negative ? '-' : ''}${whole}.${fraction}`;
}

/** Half-up rounding for non-negative numerators over a positive divisor. */
function divideRoundHalfUp(numerator: bigint, divisor: bigint): bigint {
  return (numerator * 2n + divisor) / (2n * divisor);
}

export interface DisplayLineInput {
  quantity: string;
  unitPrice: string;
  discount: string;
}

export interface DisplayTotals {
  lineTotals: string[];
  taxAmounts: string[];
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  grandTotal: string;
}

/**
 * Exact cart totals at the unit price scale. Returns null when any input is
 * malformed (the caller shows validation state instead of totals).
 */
export function computeDisplayTotals(
  lines: DisplayLineInput[],
  taxRatePercent: string | null,
  taxMode: 'exclusive' | 'inclusive',
): DisplayTotals | null {
  const lineTotals: string[] = [];
  const taxAmounts: string[] = [];

  let subtotal = 0n;
  let discountTotal = 0n;
  let taxTotal = 0n;
  let grandTotal = 0n;

  const rate =
    taxRatePercent === null ? null : toScaled(taxRatePercent, PRICE_SCALE);

  if (taxRatePercent !== null && rate === null) return null;

  for (const line of lines) {
    const quantity = toScaled(line.quantity, QUANTITY_SCALE);
    const unitPrice = toScaled(line.unitPrice, PRICE_SCALE);
    const discount = toScaled(line.discount, PRICE_SCALE);

    if (quantity === null || unitPrice === null || discount === null) return null;
    if (quantity < 0n || unitPrice < 0n || discount < 0n) return null;

    const gross = divideRoundHalfUp(
      quantity * unitPrice,
      10n ** BigInt(QUANTITY_SCALE),
    );

    if (discount > gross) return null;

    const lineTotal = gross - discount;

    let tax = 0n;
    if (rate !== null && rate > 0n) {
      tax = taxMode === 'inclusive'
        ? divideRoundHalfUp(lineTotal * rate, RATE_DENOMINATOR + rate)
        : divideRoundHalfUp(lineTotal * rate, RATE_DENOMINATOR);
    }

    lineTotals.push(fromScaled(lineTotal, PRICE_SCALE));
    taxAmounts.push(fromScaled(tax, PRICE_SCALE));

    discountTotal += discount;
    taxTotal += tax;

    if (taxMode === 'inclusive') {
      grandTotal += lineTotal;
    } else {
      subtotal += lineTotal;
      grandTotal += lineTotal + tax;
    }
  }

  if (taxMode === 'inclusive') {
    subtotal = grandTotal - taxTotal;
  }

  return {
    lineTotals,
    taxAmounts,
    subtotal: fromScaled(subtotal, PRICE_SCALE),
    discountTotal: fromScaled(discountTotal, PRICE_SCALE),
    taxTotal: fromScaled(taxTotal, PRICE_SCALE),
    grandTotal: fromScaled(grandTotal, PRICE_SCALE),
  };
}

/**
 * The change for a tender, exact at the unit price scale; null when the
 * tender is malformed or short of the total.
 */
export function computeDisplayChange(
  amountPaid: string,
  grandTotal: string,
): string | null {
  const paid = toScaled(amountPaid, PRICE_SCALE);
  const total = toScaled(grandTotal, PRICE_SCALE);

  if (paid === null || total === null || paid < total) return null;

  return fromScaled(paid - total, PRICE_SCALE);
}

/**
 * Tender suggestions for a cash charge: the exact total, the next multiple
 * of 500 and of 1000 above it. These are display conveniences only.
 */
export function cashSuggestions(grandTotal: string): string[] {
  const total = toScaled(grandTotal, PRICE_SCALE);

  if (total === null || total < 0n) return [];

  const suggestions = [grandTotal];
  for (const note of [500, 1000]) {
    const noteScaled = BigInt(note) * 10n ** BigInt(PRICE_SCALE);
    const rounded = ((total + noteScaled - 1n) / noteScaled) * noteScaled;
    const suggestion = fromScaled(rounded === 0n ? noteScaled : rounded, PRICE_SCALE);
    if (!suggestions.includes(suggestion)) suggestions.push(suggestion);
  }
  return suggestions;
}

/** Canonical wire form for a quantity typed at the terminal (max 3 decimals). */
export function canonicalQuantity(quantity: number): string {
  return String(quantity);
}

export interface ReturnEstimateLineInput {
  soldQuantity: string;
  returnedQuantity: string;
  lineTotal: string;
  taxAmount: string;
}

export interface ReturnEstimate {
  lineTotals: string[];
  refundTotal: string;
}

/** amount x part / whole, half-up, mirroring the server's proration. */
function prorate(amount: bigint, part: bigint, whole: bigint): bigint {
  const quotient = amount / whole;
  const remainder = amount % whole;
  const fraction = (remainder * part * 2n + whole) / (2n * whole);
  return quotient * part + fraction;
}

/**
 * Display-only refund estimate for a sale return (ADR 0041). It mirrors the
 * server's prorated calculation so the cashier sees the expected refund
 * before confirming; the server recomputes and owns the recorded amount.
 * Returns null when any line is malformed or the returned quantity is out of
 * range.
 */
export function estimateReturnRefund(
  lines: ReturnEstimateLineInput[],
  taxMode: 'exclusive' | 'inclusive',
): ReturnEstimate | null {
  const lineTotals: string[] = [];
  let lineTotalSum = 0n;
  let taxTotal = 0n;

  for (const line of lines) {
    const sold = toScaled(line.soldQuantity, QUANTITY_SCALE);
    const returned = toScaled(line.returnedQuantity, QUANTITY_SCALE);
    const lineTotal = toScaled(line.lineTotal, PRICE_SCALE);
    const tax = toScaled(line.taxAmount, PRICE_SCALE);

    if (sold === null || returned === null || lineTotal === null || tax === null) {
      return null;
    }
    if (sold <= 0n || returned < 0n || returned > sold) return null;

    if (returned === 0n) {
      lineTotals.push('0.0000');
      continue;
    }

    const proratedTotal = prorate(lineTotal, returned, sold);
    lineTotalSum += proratedTotal;
    taxTotal += prorate(tax, returned, sold);
    lineTotals.push(fromScaled(proratedTotal, PRICE_SCALE));
  }

  const refundTotal = taxMode === 'inclusive' ? lineTotalSum : lineTotalSum + taxTotal;

  return {
    lineTotals,
    refundTotal: fromScaled(refundTotal, PRICE_SCALE),
  };
}
