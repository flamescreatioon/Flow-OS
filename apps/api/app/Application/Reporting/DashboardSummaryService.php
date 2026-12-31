<?php

namespace App\Application\Reporting;

use App\Application\Inventory\LowStockService;
use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Domain\Shared\ValueObjects\Quantity;
use App\Enums\InvoiceStatus;
use App\Enums\SaleStatus;
use App\Models\Customer;
use App\Models\Expense;
use App\Models\GoodsReceipt;
use App\Models\Invoice;
use App\Models\Organization;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Models\StockBalance;
use App\Models\Supplier;

/**
 * The organization dashboard summary (ADR: reporting-domain.md).
 *
 * A derived, presentation-oriented read model. Every number here is an
 * aggregate over the owning domains' authoritative records and nothing in
 * this service writes; it can be recomputed at any time.
 */
final class DashboardSummaryService
{
    private const MONTHS_OF_TREND = 6;

    /**
     * @return array<string, mixed>
     */
    public function summary(Organization $organization): array
    {
        $issued = Invoice::query()
            ->where('organization_id', $organization->id)
            ->where('status', 'issued');

        $invoicedTotal = (int) $issued->clone()->sum('grand_total');
        $issuedCount = $issued->clone()->count();

        $purchasesTotal = (int) GoodsReceipt::query()
            ->where('organization_id', $organization->id)
            ->sum('total_cost');

        $expensesTotal = (int) Expense::query()
            ->where('organization_id', $organization->id)
            ->where('status', 'recorded')
            ->sum('amount');
        $expensesCount = Expense::query()
            ->where('organization_id', $organization->id)
            ->where('status', 'recorded')
            ->count();

        // Voided sales drop out of every aggregate automatically: they are
        // excluded from the status filter, the same rule expenses use.
        $finalized = Sale::query()
            ->where('organization_id', $organization->id)
            ->where('status', SaleStatus::Finalized->value);

        // Returns are money given back against finalized sales, so the sales
        // card reports net sales. A return can only reference a finalized
        // sale, and a sale with returns cannot be voided (ADR 0041), so the
        // two aggregates never double-count.
        $returnsTotal = (int) SaleReturn::query()
            ->where('organization_id', $organization->id)
            ->sum('refund_total');
        $returnsCount = SaleReturn::query()
            ->where('organization_id', $organization->id)
            ->count();

        $salesTotal = (int) $finalized->clone()->sum('grand_total') - $returnsTotal;
        $salesCount = $finalized->clone()->count();

        $customers = Customer::query()
            ->where('organization_id', $organization->id)
            ->whereNull('archived_at')
            ->count();

        $suppliers = Supplier::query()
            ->where('organization_id', $organization->id)
            ->whereNull('archived_at')
            ->count();

        $products = Product::query()
            ->where('organization_id', $organization->id)
            ->whereNull('archived_at')
            ->count();

        $stockUnits = (int) StockBalance::query()
            ->where('organization_id', $organization->id)
            ->sum('quantity');

        $productsInStock = StockBalance::query()
            ->where('organization_id', $organization->id)
            ->where('quantity', '!=', 0)
            ->distinct('product_id')
            ->count('product_id');

        // The same predicate the low-stock list uses, so the dashboard card
        // and the list never disagree.
        $lowStock = app(LowStockService::class)->count($organization);

        $statusCounts = ['draft' => 0, 'issued' => 0, 'voided' => 0];
        $byStatus = Invoice::query()
            ->where('organization_id', $organization->id)
            ->selectRaw('status, count(*) as aggregate')
            ->groupBy('status')
            ->get();
        foreach ($byStatus as $row) {
            // The model casts status to the enum; keyed aggregation uses the
            // backing value.
            $status = $row->status;
            $key = $status instanceof InvoiceStatus ? $status->value : (string) $status;
            $statusCounts[$key] = (int) $row->aggregate;
        }

        return [
            'invoiced_total' => UnitPrice::of($invoicedTotal)->toString(),
            'issued_invoices' => $issuedCount,
            'purchases_total' => UnitPrice::of($purchasesTotal)->toString(),
            'expenses_total' => UnitPrice::of($expensesTotal)->toString(),
            'expenses' => $expensesCount,
            'sales_total' => UnitPrice::of($salesTotal)->toString(),
            'sales' => $salesCount,
            'returns_total' => UnitPrice::of($returnsTotal)->toString(),
            'returns' => $returnsCount,
            'customers' => $customers,
            'suppliers' => $suppliers,
            'products' => $products,
            'stock_units' => Quantity::of($stockUnits)->toString(),
            'products_in_stock' => $productsInStock,
            'low_stock' => $lowStock,
            'invoices_by_status' => $statusCounts,
            'revenue_by_month' => $this->revenueByMonth($organization->id),
            'sales_by_month' => $this->salesByMonth($organization->id),
        ];
    }

    /**
     * The last six calendar months, always present, bucketed in PHP from the
     * issued rows so the query stays portable across database drivers.
     *
     * @return array<int, array{month: string, total: string}>
     */
    private function revenueByMonth(string $organizationId): array
    {
        $since = now()->startOfMonth()->subMonths(self::MONTHS_OF_TREND - 1);

        $buckets = [];
        for ($offset = self::MONTHS_OF_TREND - 1; $offset >= 0; $offset--) {
            $buckets[now()->startOfMonth()->subMonths($offset)->format('Y-m')] = 0;
        }

        Invoice::query()
            ->where('organization_id', $organizationId)
            ->where('status', 'issued')
            ->where('issued_at', '>=', $since)
            ->orderBy('issued_at')
            ->get(['issued_at', 'grand_total'])
            ->each(function (Invoice $invoice) use (&$buckets): void {
                $month = $invoice->issued_at?->format('Y-m');

                if ($month !== null && array_key_exists($month, $buckets)) {
                    $buckets[$month] += $invoice->grand_total;
                }
            });

        return array_map(
            fn (string $month, int $total) => [
                'month' => $month,
                'total' => UnitPrice::of($total)->toString(),
            ],
            array_keys($buckets),
            $buckets
        );
    }

    /**
     * The last six calendar months of net POS sales, bucketed the same way
     * as revenue_by_month: finalized sales by sale date, less returns by
     * return date.
     *
     * @return array<int, array{month: string, total: string}>
     */
    private function salesByMonth(string $organizationId): array
    {
        $since = now()->startOfMonth()->subMonths(self::MONTHS_OF_TREND - 1);

        $buckets = [];
        for ($offset = self::MONTHS_OF_TREND - 1; $offset >= 0; $offset--) {
            $buckets[now()->startOfMonth()->subMonths($offset)->format('Y-m')] = 0;
        }

        Sale::query()
            ->where('organization_id', $organizationId)
            ->where('status', SaleStatus::Finalized->value)
            ->where('sold_on', '>=', $since->toDateString())
            ->orderBy('sold_on')
            ->get(['sold_on', 'grand_total'])
            ->each(function (Sale $sale) use (&$buckets): void {
                $month = $sale->sold_on?->format('Y-m');

                if ($month !== null && array_key_exists($month, $buckets)) {
                    $buckets[$month] += $sale->grand_total;
                }
            });

        SaleReturn::query()
            ->where('organization_id', $organizationId)
            ->where('returned_on', '>=', $since->toDateString())
            ->orderBy('returned_on')
            ->get(['returned_on', 'refund_total'])
            ->each(function (SaleReturn $return) use (&$buckets): void {
                $month = $return->returned_on?->format('Y-m');

                if ($month !== null && array_key_exists($month, $buckets)) {
                    $buckets[$month] -= $return->refund_total;
                }
            });

        return array_map(
            fn (string $month, int $total) => [
                'month' => $month,
                'total' => UnitPrice::of($total)->toString(),
            ],
            array_keys($buckets),
            $buckets
        );
    }
}
