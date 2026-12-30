'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Pause, Plus, Printer, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pagination } from '@/components/ui/pagination';
import { listCategories } from '@/features/catalogue/service';
import { listInventoryLocations } from '@/features/inventory/service';
import { getTaxSettings } from '@/features/invoicing/service';
import {
  createSale,
  listPosCatalog,
  newIdempotencyKey,
  type CreateSaleInput,
} from '@/features/pos/service';
import {
  cashSuggestions,
  computeDisplayChange,
  computeDisplayTotals,
} from '@/features/pos/sale-display-totals';
import { SaleReceipt } from '@/features/pos/sale-receipt';
import { useActiveOrganization } from '@/features/organizations/active-organization-context';
import { ApiError } from '@/lib/api';
import { cn } from '@/utils/cn';
import { formatDecimalString } from '@/utils/decimal';
import { formatMoney } from '@/utils/money';
import type {
  Category,
  InventoryLocation,
  PaymentMethod,
  PosCatalogProduct,
  Sale,
  TaxMode,
} from '@/types';

interface CartLine {
  key: string;
  product: PosCatalogProduct;
  quantity: number;
  discount: string;
}

interface StoredCart {
  organizationId: string;
  locationId: string | null;
  lines: Array<{
    product: PosCatalogProduct;
    quantity: number;
    discount: string;
  }>;
}

interface ParkedTicket {
  id: string;
  label: string;
  createdAt: string;
  locationId: string | null;
  lines: Array<{
    product: PosCatalogProduct;
    quantity: number;
    discount: string;
  }>;
}

interface StoredParked {
  organizationId: string;
  nextNumber: number;
  tickets: ParkedTicket[];
}

const CART_STORAGE_KEY = 'flowos.pos.cart';
const PARKED_STORAGE_KEY = 'flowos.pos.parked';
const CATALOG_PAGE_SIZE = 24;

const PAYMENT_METHODS: Array<{ value: PaymentMethod; label: string }> = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'bank_transfer', label: 'Transfer' },
  { value: 'other', label: 'Other' },
];

function loadStoredCart(organizationId: string): {
  locationId: string | null;
  lines: CartLine[];
} {
  try {
    const raw = sessionStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return { locationId: null, lines: [] };
    const stored = JSON.parse(raw) as StoredCart;
    if (stored.organizationId !== organizationId) {
      return { locationId: null, lines: [] };
    }
    return {
      locationId: stored.locationId,
      lines: stored.lines.map((line, index) => ({
        key: `${line.product.id}-${index}`,
        product: line.product,
        quantity: line.quantity,
        discount: line.discount,
      })),
    };
  } catch {
    return { locationId: null, lines: [] };
  }
}

function loadStoredParked(organizationId: string): {
  nextNumber: number;
  tickets: ParkedTicket[];
} {
  try {
    const raw = sessionStorage.getItem(PARKED_STORAGE_KEY);
    if (!raw) return { nextNumber: 1, tickets: [] };
    const stored = JSON.parse(raw) as StoredParked;
    if (stored.organizationId !== organizationId) {
      return { nextNumber: 1, tickets: [] };
    }
    return {
      nextNumber: stored.nextNumber ?? 1,
      tickets: Array.isArray(stored.tickets) ? stored.tickets : [],
    };
  } catch {
    return { nextNumber: 1, tickets: [] };
  }
}

function ticketId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `parked-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * The sell screen: a product grid on the left, the cart and the tender flow
 * on the right (ADR 0040). Prices and totals on screen are exact display
 * math; the server recomputes everything when the sale completes.
 *
 * Holding parks the current cart as a labelled ticket so the counter can
 * serve another customer; resumed tickets go back into the cart. Parked
 * tickets live in this browser session only — they are a counter convenience,
 * not sales records, and nothing is sent to the server until a sale
 * completes.
 */
export function PosTerminal({
  organizationId,
  currency,
}: {
  organizationId: string;
  currency: string;
}) {
  const { activeOrganization } = useActiveOrganization();

  const [locations, setLocations] = useState<InventoryLocation[]>([]);
  // The cart and the selling location survive an accidental refresh within
  // the same browser session; restoring happens once at initialization.
  const [locationId, setLocationId] = useState<string | null>(
    () => loadStoredCart(organizationId).locationId,
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState<string>('');
  const [taxRatePercent, setTaxRatePercent] = useState<string | null>(null);
  const [taxMode, setTaxMode] = useState<TaxMode>('exclusive');

  const [products, setProducts] = useState<PosCatalogProduct[]>([]);
  const [productPages, setProductPages] = useState(1);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [cart, setCart] = useState<CartLine[]>(() => loadStoredCart(organizationId).lines);
  const [cartNotice, setCartNotice] = useState<string | null>(null);
  // Parked tickets and their label counter share one stored object, so a
  // resumed and re-held ticket keeps counting up instead of reusing labels.
  const [parkedState, setParkedState] = useState<{
    nextNumber: number;
    tickets: ParkedTicket[];
  }>(() => loadStoredParked(organizationId));
  const parked = parkedState.tickets;

  const [chargeOpen, setChargeOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [tendered, setTendered] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [saleError, setSaleError] = useState<string | null>(null);
  const chargeKeyRef = useRef<string>(newIdempotencyKey());

  const [completedSale, setCompletedSale] = useState<Sale | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      listInventoryLocations(organizationId, { archived: 'false', perPage: 100 }),
      listCategories(organizationId),
    ])
      .then(([locationPage, categoryPage]) => {
        if (cancelled) return;
        setLocations(locationPage.data);
        setCategories(categoryPage.data);
      })
      .catch(() => {
        if (!cancelled) setCatalogError('Unable to load locations and categories.');
      });
    return () => {
      cancelled = true;
    };
  }, [organizationId]);

  useEffect(() => {
    let cancelled = false;
    getTaxSettings(organizationId)
      .then((settings) => {
        if (cancelled) return;
        setTaxRatePercent(
          settings.tax_enabled && settings.tax_rate_percent
            ? settings.tax_rate_percent
            : null,
        );
        setTaxMode(settings.tax_mode ?? 'exclusive');
      })
      .catch(() => {
        // Without settings the terminal simply shows tax-free totals.
        if (!cancelled) setTaxRatePercent(null);
      });
    return () => {
      cancelled = true;
    };
  }, [organizationId]);

  // The effective selling location falls back to the first known location
  // until the operator picks one.
  const effectiveLocationId = locationId ?? locations[0]?.id ?? null;

  useEffect(() => {
    if (!effectiveLocationId) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setCatalogLoading(true);
      listPosCatalog(organizationId, {
        locationId: effectiveLocationId,
        search: search.trim() || undefined,
        categoryId: categoryId || undefined,
        page,
        perPage: CATALOG_PAGE_SIZE,
      })
        .then((result) => {
          if (cancelled) return;
          setProducts(result.data);
          setProductPages(result.last_page);
          setCatalogLoading(false);
        })
        .catch(() => {
          if (!cancelled) {
            setCatalogError('Unable to load the product catalog.');
            setCatalogLoading(false);
          }
        });
    }, search ? 300 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [organizationId, effectiveLocationId, search, categoryId, page]);

  // The cart survives an accidental refresh within the same browser session.
  useEffect(() => {
    const stored: StoredCart = {
      organizationId,
      locationId: effectiveLocationId,
      lines: cart.map((line) => ({
        product: line.product,
        quantity: line.quantity,
        discount: line.discount,
      })),
    };
    try {
      sessionStorage.setItem(CART_STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // Persistence is a convenience; selling still works without it.
    }
  }, [organizationId, effectiveLocationId, cart]);

  // Parked tickets survive an accidental refresh within the same browser
  // session, alongside the active cart.
  useEffect(() => {
    const stored: StoredParked = {
      organizationId,
      nextNumber: parkedState.nextNumber,
      tickets: parkedState.tickets,
    };
    try {
      sessionStorage.setItem(PARKED_STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // Persistence is a convenience; holding still works without it.
    }
  }, [organizationId, parkedState]);

  const totals = useMemo(
    () =>
      computeDisplayTotals(
        cart.map((line) => ({
          quantity: String(line.quantity),
          unitPrice: line.product.price,
          discount: line.discount || '0',
        })),
        taxRatePercent,
        taxMode,
      ),
    [cart, taxRatePercent, taxMode],
  );

  const addToCart = useCallback((product: PosCatalogProduct) => {
    setCartNotice(null);
    setCart((current) => {
      const existing = current.find((line) => line.product.id === product.id);
      if (existing) {
        return current.map((line) =>
          line.product.id === product.id
            ? { ...line, quantity: line.quantity + 1 }
            : line,
        );
      }
      return [
        ...current,
        { key: `${product.id}-${Date.now()}`, product, quantity: 1, discount: '0' },
      ];
    });
  }, []);

  const setLineQuantity = (key: string, quantity: number) => {
    if (!Number.isFinite(quantity) || quantity <= 0) return;
    setCart((current) =>
      current.map((line) =>
        line.key === key ? { ...line, quantity: Math.round(quantity * 1000) / 1000 } : line,
      ),
    );
  };

  const setLineDiscount = (key: string, discount: string) => {
    setCart((current) =>
      current.map((line) => (line.key === key ? { ...line, discount } : line)),
    );
  };

  const removeLine = (key: string) => {
    setCart((current) => current.filter((line) => line.key !== key));
  };

  const clearCart = () => {
    setCart([]);
    setCartNotice('Cart cleared.');
  };

  const holdCurrentCart = () => {
    if (cart.length === 0) return;
    const label = `#${parkedState.nextNumber}`;
    const ticket: ParkedTicket = {
      id: ticketId(),
      label,
      createdAt: new Date().toISOString(),
      locationId: effectiveLocationId,
      lines: cart.map((line) => ({
        product: line.product,
        quantity: line.quantity,
        discount: line.discount,
      })),
    };
    setParkedState((current) => ({
      nextNumber: current.nextNumber + 1,
      tickets: [ticket, ...current.tickets],
    }));
    setCart([]);
    setCartNotice(`Cart held as ${label}.`);
  };

  const resumeTicket = (ticket: ParkedTicket) => {
    // Resuming replaces the cart, so refuse while the counter is mid-sale
    // rather than silently dropping the current items.
    if (cart.length > 0) {
      setCartNotice('Hold or clear the current cart before resuming another.');
      return;
    }
    setCart(
      ticket.lines.map((line, index) => ({
        key: `${line.product.id}-${index}-${ticket.id}`,
        product: line.product,
        quantity: line.quantity,
        discount: line.discount,
      })),
    );
    if (ticket.locationId) setLocationId(ticket.locationId);
    setParkedState((current) => ({
      nextNumber: current.nextNumber,
      tickets: current.tickets.filter((candidate) => candidate.id !== ticket.id),
    }));
    setCartNotice(`Resumed ${ticket.label}.`);
  };

  const discardTicket = (ticket: ParkedTicket) => {
    setParkedState((current) => ({
      nextNumber: current.nextNumber,
      tickets: current.tickets.filter((candidate) => candidate.id !== ticket.id),
    }));
    setCartNotice(`Discarded ${ticket.label}.`);
  };

  const onSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    // An exact SKU or barcode hit adds straight to the cart — the
    // barcode-gun path. A scanner types the barcode; the till staff may type
    // the SKU.
    const term = search.trim().toLowerCase();
    const exact = products.find(
      (product) =>
        (product.barcode !== null && product.barcode.toLowerCase() === term) ||
        (product.sku !== null && product.sku.toLowerCase() === term),
    );
    if (exact) {
      addToCart(exact);
      setSearch('');
      setPage(1);
    }
  };

  const startCharge = () => {
    setChargeOpen(true);
    setSaleError(null);
    setTendered(totals ? totals.grandTotal : '');
    chargeKeyRef.current = newIdempotencyKey();
  };

  const cancelCharge = () => {
    setChargeOpen(false);
    setSaleError(null);
    setTendered('');
  };

  const change =
    totals && tendered
      ? computeDisplayChange(tendered, totals.grandTotal)
      : null;

  const canComplete =
    cart.length > 0 && effectiveLocationId !== null && totals !== null && change !== null;

  const completeSale = async () => {
    if (!canComplete || !effectiveLocationId || !totals) return;
    setSubmitting(true);
    setSaleError(null);
    const input: CreateSaleInput = {
      location_id: effectiveLocationId,
      lines: cart.map((line) => ({
        product_id: line.product.id,
        quantity: String(line.quantity),
        discount: line.discount && line.discount !== '0' ? line.discount : null,
      })),
      payment_method: paymentMethod,
      amount_paid: tendered,
    };
    try {
      const sale = await createSale(organizationId, input, chargeKeyRef.current);
      setCompletedSale(sale);
      setChargeOpen(false);
      setCart([]);
      setTendered('');
    } catch (caught) {
      // The same idempotency key is reused on retry, so a network hiccup
      // cannot double-charge the sale.
      setSaleError(
        caught instanceof ApiError
          ? caught.message
          : 'Unable to complete the sale. Try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetForNextSale = () => {
    setCompletedSale(null);
    setSearch('');
    setPage(1);
    chargeKeyRef.current = newIdempotencyKey();
    // The sell view remounts, and the search input autofocuses for the next
    // customer.
  };

  if (!activeOrganization) {
    return (
      <p className="p-8 text-sm text-on-surface-variant">Select an organization first.</p>
    );
  }

  if (completedSale) {
    return (
      <div className="flex h-full flex-col items-center overflow-y-auto p-4 sm:p-8">
        <div
          role="status"
          aria-live="polite"
          className="mb-6 flex flex-col items-center gap-2 text-center"
        >
          <p className="text-2xl font-semibold text-on-surface">
            Sale {completedSale.document_number} completed
          </p>
          {Number(completedSale.change_due) > 0 && (
            <p className="text-lg text-on-surface">
              Change due:{' '}
              <span className="font-semibold text-success">
                {formatMoney(completedSale.change_due, currency)}
              </span>
            </p>
          )}
        </div>
        <SaleReceipt
          sale={completedSale}
          organizationName={activeOrganization.name}
          currency={currency}
        />
        <div className="mt-6 flex gap-3 print:hidden">
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer className="mr-2 h-4 w-4" aria-hidden="true" />
            Print receipt
          </Button>
          <Button onClick={resetForNextSale}>New sale</Button>
        </div>
      </div>
    );
  }

  const money = (value: string) => formatMoney(value, currency);

  return (
    <div className="grid h-full min-h-0 grid-cols-1 gap-4 p-4 lg:grid-cols-[1fr_400px] sm:p-6">
      {/* Catalogue side */}
      <section aria-label="Products" className="flex min-h-0 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-[220px] flex-1">
            <Label htmlFor="pos-search" className="sr-only">
              Search products
            </Label>
            <Input
              id="pos-search"
              type="search"
              placeholder="Search name, or scan a barcode / SKU…"
              autoComplete="off"
              autoFocus
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              onKeyDown={onSearchKeyDown}
              className="h-12 text-base"
            />
          </div>
          <div>
            <Label htmlFor="pos-category" className="sr-only">
              Category
            </Label>
            <select
              id="pos-category"
              value={categoryId}
              onChange={(event) => {
                setCategoryId(event.target.value);
                setPage(1);
              }}
              className="h-12 rounded-lg border border-gray-300 bg-surface px-3 text-sm text-on-surface"
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="pos-location" className="sr-only">
              Selling from
            </Label>
            <select
              id="pos-location"
              value={effectiveLocationId ?? ''}
              onChange={(event) => setLocationId(event.target.value)}
              className="h-12 rounded-lg border border-gray-300 bg-surface px-3 text-sm text-on-surface"
            >
              {locations.length === 0 && <option value="">No locations</option>}
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {catalogError && (
          <p role="alert" className="text-sm text-red-600">
            {catalogError}
          </p>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {catalogLoading ? (
            <p className="text-sm text-on-surface-variant" aria-live="polite">
              Loading products…
            </p>
          ) : products.length === 0 ? (
            <p className="text-sm text-on-surface-variant">
              No products match. Add products in the catalogue first.
            </p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {products.map((product) => {
                const lowStock =
                  product.available_quantity !== null &&
                  Number(product.available_quantity) <= 0;
                return (
                  <li key={product.id}>
                    <button
                      type="button"
                      onClick={() => addToCart(product)}
                      className="flex h-full w-full flex-col gap-1 rounded-2xl bg-surface p-4 text-left transition-colors hover:bg-secondary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <span className="text-sm font-semibold text-on-surface">
                        {product.name}
                      </span>
                      {product.sku && (
                        <span className="text-xs text-on-surface-variant">{product.sku}</span>
                      )}
                      <span className="mt-auto flex items-center justify-between gap-2 pt-2">
                        <span className="text-base font-semibold text-on-surface">
                          {money(product.price)}
                        </span>
                        {product.available_quantity !== null ? (
                          <Badge tone={lowStock ? 'danger' : 'neutral'}>
                            {formatDecimalString(product.available_quantity)} left
                          </Badge>
                        ) : (
                          <Badge tone="primary">No stock</Badge>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <Pagination
          currentPage={page}
          lastPage={productPages}
          onPageChange={setPage}
        />
      </section>

      {/* Cart side */}
      <section
        aria-label="Cart"
        className="flex min-h-0 flex-col gap-3 rounded-2xl bg-surface-container p-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-on-surface">
            Cart ({cart.length})
          </h2>
          {cart.length > 0 && !chargeOpen && (
            <div className="flex items-center gap-1">
              <Button variant="ghost" onClick={holdCurrentCart}>
                <Pause className="mr-1 h-4 w-4" aria-hidden="true" />
                Hold
              </Button>
              <Button variant="ghost" onClick={clearCart}>
                <Trash2 className="mr-1 h-4 w-4" aria-hidden="true" />
                Clear
              </Button>
            </div>
          )}
        </div>

        {cartNotice && (
          <p className="text-sm text-on-surface-variant" role="status">
            {cartNotice}
          </p>
        )}

        {parked.length > 0 && (
          <div className="rounded-xl bg-surface p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
              Held tickets ({parked.length})
            </p>
            <ul className="space-y-2">
              {parked.map((ticket) => {
                const ticketTotals = computeDisplayTotals(
                  ticket.lines.map((line) => ({
                    quantity: String(line.quantity),
                    unitPrice: line.product.price,
                    discount: line.discount || '0',
                  })),
                  taxRatePercent,
                  taxMode,
                );
                const itemCount = ticket.lines.reduce(
                  (sum, line) => sum + line.quantity,
                  0,
                );
                return (
                  <li
                    key={ticket.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-surface-container px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-on-surface">
                        {ticket.label}
                        <span className="ml-2 font-normal text-on-surface-variant">
                          {itemCount} item{itemCount === 1 ? '' : 's'}
                        </span>
                      </p>
                      <p className="text-xs text-on-surface-variant">
                        {ticketTotals ? money(ticketTotals.grandTotal) : '—'}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="secondary"
                        className="h-8 px-3 text-xs"
                        onClick={() => resumeTicket(ticket)}
                      >
                        Resume
                      </Button>
                      <Button
                        variant="ghost"
                        className="h-8 px-2 text-xs"
                        aria-label={`Discard ${ticket.label}`}
                        onClick={() => discardTicket(ticket)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          {cart.length === 0 && (
            <p className="text-sm text-on-surface-variant">
              Tap a product to add it to the cart.
            </p>
          )}
          {cart.map((line, lineIndex) => (
            <div key={line.key} className="rounded-xl bg-surface p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-on-surface">
                    {line.product.name}
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    {money(line.product.price)} each
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${line.product.name}`}
                  onClick={() => removeLine(line.key)}
                  className="rounded-full p-1.5 text-on-surface-variant transition-colors hover:bg-danger-container hover:text-on-danger-container"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <Button
                    variant="secondary"
                    className="h-9 w-9 px-0"
                    aria-label={`Reduce ${line.product.name} quantity`}
                    onClick={() => setLineQuantity(line.key, line.quantity - 1)}
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    inputMode="decimal"
                    aria-label={`${line.product.name} quantity`}
                    value={line.quantity}
                    onChange={(event) => setLineQuantity(line.key, Number(event.target.value))}
                    className="h-9 w-16 text-center"
                  />
                  <Button
                    variant="secondary"
                    className="h-9 w-9 px-0"
                    aria-label={`Increase ${line.product.name} quantity`}
                    onClick={() => setLineQuantity(line.key, line.quantity + 1)}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
                <p className="text-sm font-semibold text-on-surface">
                  {totals ? money(totals.lineTotals[lineIndex]) : '—'}
                </p>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Label
                  htmlFor={`discount-${line.key}`}
                  className="text-xs text-on-surface-variant"
                >
                  Discount
                </Label>
                <Input
                  id={`discount-${line.key}`}
                  type="text"
                  inputMode="decimal"
                  placeholder="0"
                  value={line.discount === '0' ? '' : line.discount}
                  onChange={(event) => setLineDiscount(line.key, event.target.value)}
                  className="h-8 w-24 text-sm"
                />
              </div>
            </div>
          ))}
        </div>

        {totals && cart.length > 0 && (
          <dl className="space-y-1 border-t border-surface-container-high pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-on-surface-variant">Subtotal</dt>
              <dd className="font-mono text-on-surface">{money(totals.subtotal)}</dd>
            </div>
            {Number(totals.discountTotal) !== 0 && (
              <div className="flex justify-between">
                <dt className="text-on-surface-variant">Discounts</dt>
                <dd className="font-mono text-on-surface">
                  −{money(totals.discountTotal)}
                </dd>
              </div>
            )}
            {taxRatePercent !== null && (
              <div className="flex justify-between">
                <dt className="text-on-surface-variant">
                  Tax ({formatDecimalString(taxRatePercent)}%, {taxMode})
                </dt>
                <dd className="font-mono text-on-surface">{money(totals.taxTotal)}</dd>
              </div>
            )}
            <div className="flex justify-between border-t border-surface-container-high pt-2">
              <dt className="text-base font-semibold text-on-surface">Total</dt>
              <dd className="font-mono text-xl font-semibold text-on-surface">
                {money(totals.grandTotal)}
              </dd>
            </div>
          </dl>
        )}

        {!chargeOpen ? (
          <Button
            className="h-14 text-base"
            disabled={cart.length === 0 || !effectiveLocationId}
            onClick={startCharge}
          >
            Charge {totals ? money(totals.grandTotal) : ''}
          </Button>
        ) : (
          <div className="space-y-3 rounded-2xl bg-surface p-4">
            <p className="text-sm font-semibold text-on-surface">Take payment</p>
            <div className="grid grid-cols-4 gap-2" role="group" aria-label="Payment method">
              {PAYMENT_METHODS.map((method) => (
                <button
                  key={method.value}
                  type="button"
                  aria-pressed={paymentMethod === method.value}
                  onClick={() => setPaymentMethod(method.value)}
                  className={cn(
                    'h-11 rounded-xl border text-sm font-medium transition-colors',
                    paymentMethod === method.value
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-gray-300 bg-surface text-on-surface hover:bg-secondary-container',
                  )}
                >
                  {method.label}
                </button>
              ))}
            </div>

            <div>
              <Label htmlFor="pos-tendered" className="text-xs text-on-surface-variant">
                {paymentMethod === 'cash' ? 'Cash received' : 'Amount received'}
              </Label>
              <Input
                id="pos-tendered"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={tendered}
                onChange={(event) => setTendered(event.target.value)}
                className="h-12 text-lg"
              />
            </div>

            {totals && paymentMethod === 'cash' && (
              <div className="flex flex-wrap gap-2">
                {cashSuggestions(totals.grandTotal).map((suggestion) => (
                  <Button
                    key={suggestion}
                    variant="secondary"
                    className="h-10"
                    onClick={() => setTendered(suggestion)}
                  >
                    {money(suggestion)}
                  </Button>
                ))}
              </div>
            )}

            <p className="text-sm" aria-live="polite">
              {tendered === '' ? null : change === null ? (
                <span className="text-red-600">
                  The amount received is short of the total.
                </span>
              ) : (
                <span className="text-on-surface">
                  Change:{' '}
                  <span className="font-semibold text-success">{money(change)}</span>
                </span>
              )}
            </p>

            {saleError && (
              <p role="alert" className="text-sm text-red-600">
                {saleError}
              </p>
            )}

            <div className="flex gap-2">
              <Button
                className="h-14 flex-1 text-base"
                disabled={!canComplete || submitting}
                onClick={() => void completeSale()}
              >
                {submitting ? 'Completing…' : 'Complete sale'}
              </Button>
              <Button variant="ghost" disabled={submitting} onClick={cancelCharge}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
