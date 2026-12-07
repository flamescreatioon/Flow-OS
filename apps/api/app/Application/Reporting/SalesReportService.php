<?php

namespace App\Application\Reporting;

use App\Domain\Catalogue\ValueObjects\UnitPrice;
use App\Domain\Shared\ValueObjects\Quantity;
use App\Enums\SaleStatus;
use App\Models\Organization;
use App\Models\Sale;
use App\Models\SaleReturn;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Derived sales reporting over the owning domains' records (the
 * reporting-domain direction: read-only, computed on demand, never stored
 * as business truth — the same contract as the dashboard summary).
 *
 * Every dimension (product, cashier, branch) is aggregated for a date
 * range on `sold_on`, and the returns side is aggregated on `returned_on`
 * over the same range: the report answers "what did this period sell and
 * give back", not "what happened to sales made in this period". Gross
 * figures exclude voided sales, so gross − returned = net throughout.
 */
final class SalesReportService
{
    /**
     * Range totals for the period plus a per-day net-sales series.
     *
     * @return array<string, mixed>
     */
    public function summary(Organization $organization, string $from, string $to): array
    {
        $base = $this->salesInRange($organization, $from, $to);

        $gross = (int) $base->clone()->sum('grand_total');
        $count = (int) $base->clone()->count();

        $returns = SaleReturn::query()
            ->where('sale_returns.organization_id', $organization->id)
            ->whereBetween('returned_on', [$from, $to]);
        $returnedAmount = (int) $returns->clone()->sum('refund_total');
        $returnsCount = (int) $returns->clone()->count();

        $series = $base->clone()
            ->orderBy('sold_on')
            ->get(['sold_on', 'grand_total'])
            ->mapToGroups(fn (Sale $sale) => [
                $sale->sold_on?->format('Y-m-d') => (int) $sale->grand_total,
            ]);

        $buckets = [];
        $cursor = \DateTimeImmutable::createFromFormat('Y-m-d', $from);
        $end = \DateTimeImmutable::createFromFormat('Y-m-d', $to);

        while ($cursor <= $end) {
            $key = $cursor->format('Y-m-d');
            $buckets[$key] = array_sum($series->get($key, []));
            $cursor = $cursor->modify('+1 day');
        }

        return [
            'from' => $from,
            'to' => $to,
            'gross_sales' => UnitPrice::of($gross)->toString(),
            'sales' => $count,
            'returns_total' => UnitPrice::of($returnedAmount)->toString(),
            'returns' => $returnsCount,
            'net_sales' => UnitPrice::of($gross - $returnedAmount)->toString(),
            'series' => array_map(
                fn (string $date, int $total) => ['date' => $date, 'total' => UnitPrice::of($total)->toString()],
                array_keys($buckets),
                $buckets
            ),
        ];
    }

    /**
     * Net units and revenue per product: sold quantities from the sale
     * lines, less what came back through returns, labelled with the
     * product's current catalogue name (products are archived, never
     * deleted, so the join always resolves). Sorted by net revenue.
     *
     * @return array<int, array<string, string>>
     */
    public function byProduct(Organization $organization, string $from, string $to): array
    {
        $sold = SaleLineRows::collect(
            DB::table('sale_lines')
                ->join('sales', 'sales.id', '=', 'sale_lines.sale_id')
                ->where('sale_lines.organization_id', $organization->id)
                ->where('sales.status', SaleStatus::Finalized->value)
                ->whereBetween('sales.sold_on', [$from, $to])
                ->groupBy('sale_lines.product_id')
                ->get([
                    'sale_lines.product_id',
                    DB::raw('SUM(sale_lines.quantity) as quantity'),
                    DB::raw('SUM(sale_lines.line_total) as amount'),
                ])
        );

        $returned = SaleLineRows::collect(
            DB::table('sale_return_lines')
                ->join('sale_returns', 'sale_returns.id', '=', 'sale_return_lines.sale_return_id')
                ->where('sale_return_lines.organization_id', $organization->id)
                ->whereBetween('sale_returns.returned_on', [$from, $to])
                ->groupBy('sale_return_lines.product_id')
                ->get([
                    'sale_return_lines.product_id',
                    DB::raw('SUM(sale_return_lines.quantity) as quantity'),
                    DB::raw('SUM(sale_return_lines.line_total) as amount'),
                ])
        );

        $names = DB::table('products')
            ->where('products.organization_id', $organization->id)
            ->whereIn('products.id', $sold->keys()->union($returned->keys()))
            ->pluck('name', 'id');

        $rows = [];
        foreach ($sold->keys()->union($returned->keys()) as $productId) {
            $soldRow = $sold->get($productId, ['quantity' => 0, 'amount' => 0]);
            $returnedRow = $returned->get($productId, ['quantity' => 0, 'amount' => 0]);
            $gross = (int) $soldRow['amount'];
            $givenBack = (int) $returnedRow['amount'];

            $rows[] = [
                'product_id' => $productId,
                'label' => $names->get($productId, 'Unknown product'),
                'quantity_sold' => Quantity::of((int) $soldRow['quantity'])->toString(),
                'quantity_returned' => Quantity::of((int) $returnedRow['quantity'])->toString(),
                'gross_revenue' => UnitPrice::of($gross)->toString(),
                'returned_amount' => UnitPrice::of($givenBack)->toString(),
                'net_revenue' => UnitPrice::of($gross - $givenBack)->toString(),
            ];
        }

        usort($rows, fn (array $a, array $b) => bccomp($b['net_revenue'], $a['net_revenue'], UnitPrice::SCALE));

        return $rows;
    }

    /**
     * Net revenue per counter operator. Returns carry no operator of their
     * own, so a refund is attributed to the cashier who made the original
     * sale through its sale row.
     *
     * @return array<int, array<string, string|int|null>>
     */
    public function byCashier(Organization $organization, string $from, string $to): array
    {
        $gross = $this->sumGrouped(
            $this->salesInRange($organization, $from, $to)
                ->addSelect('sales.cashier_id')
                ->groupBy('sales.cashier_id'),
            'cashier_id'
        );

        $refunds = $this->sumGrouped(
            DB::table('sale_returns')
                ->join('sales', 'sales.id', '=', 'sale_returns.sale_id')
                ->where('sale_returns.organization_id', $organization->id)
                ->whereBetween('sale_returns.returned_on', [$from, $to])
                ->groupBy('sales.cashier_id')
                ->get(['sales.cashier_id', DB::raw('SUM(sale_returns.refund_total) as amount')])
                ->mapWithKeys(fn ($row) => [$row->cashier_id => ['amount' => (int) $row->amount, 'count' => 0]]),
            null
        );

        $names = DB::table('users')
            ->whereIn('users.id', collect($gross->keys())->merge($refunds->keys())->filter()->unique())
            ->pluck('name', 'id');

        $rows = [];
        foreach ($gross->keys()->union($refunds->keys()) as $cashierId) {
            $grossRow = $gross->get($cashierId, ['amount' => 0, 'count' => 0]);
            $refundRow = $refunds->get($cashierId, ['amount' => 0, 'count' => 0]);
            $grossAmount = (int) $grossRow['amount'];
            $refundAmount = (int) $refundRow['amount'];

            $rows[] = [
                'cashier_id' => $cashierId,
                'cashier_name' => $cashierId === null ? null : $names->get($cashierId, 'Unknown'),
                'sales' => (int) $grossRow['count'],
                'gross_sales' => UnitPrice::of($grossAmount)->toString(),
                'returns_total' => UnitPrice::of($refundAmount)->toString(),
                'net_sales' => UnitPrice::of($grossAmount - $refundAmount)->toString(),
            ];
        }

        usort($rows, function (array $a, array $b) {
            // Unattributed history sorts last; attributed rows by net, name
            // as the tiebreak.
            if ($a['cashier_id'] === null) {
                return 1;
            }
            if ($b['cashier_id'] === null) {
                return -1;
            }
            $net = bccomp($b['net_sales'], $a['net_sales'], UnitPrice::SCALE);

            return $net !== 0 ? (int) $net : strcmp($a['cashier_name'], $b['cashier_name']);
        });

        return $rows;
    }

    /**
     * Net revenue rolled up by the branch of the selling location.
     * Locations without a branch report into an explicit "no branch"
     * bucket rather than disappearing.
     *
     * @return array<int, array<string, string|int|null>>
     */
    public function byBranch(Organization $organization, string $from, string $to): array
    {
        $gross = $this->sumGrouped(
            DB::table('sales')
                ->join('inventory_locations', 'inventory_locations.id', '=', 'sales.location_id')
                ->leftJoin('branches', 'branches.id', '=', 'inventory_locations.branch_id')
                ->where('sales.organization_id', $organization->id)
                ->where('sales.status', SaleStatus::Finalized->value)
                ->whereBetween('sales.sold_on', [$from, $to])
                ->groupBy('branches.id')
                ->get([
                    'branches.id',
                    'branches.name',
                    DB::raw('SUM(sales.grand_total) as amount'),
                    DB::raw('COUNT(*) as count'),
                ])
        );

        $refunds = DB::table('sale_returns')
            ->join('sales', 'sales.id', '=', 'sale_returns.sale_id')
            ->join('inventory_locations', 'inventory_locations.id', '=', 'sales.location_id')
            ->leftJoin('branches', 'branches.id', '=', 'inventory_locations.branch_id')
            ->where('sale_returns.organization_id', $organization->id)
            ->whereBetween('sale_returns.returned_on', [$from, $to])
            ->groupBy('branches.id')
            ->get(['branches.id', DB::raw('SUM(sale_returns.refund_total) as amount')])
            ->mapWithKeys(fn ($row) => [$row->id => (int) $row->amount]);

        $rows = [];
        foreach ($gross->keys()->union($refunds->keys()) as $branchId) {
            $grossRow = $gross->get($branchId, ['amount' => 0, 'count' => 0, 'name' => null]);
            $grossAmount = (int) $grossRow['amount'];
            $refundAmount = $refunds->get($branchId, 0);

            $rows[] = [
                'branch_id' => $branchId,
                'branch_name' => $branchId === null ? null : $grossRow['name'],
                'sales' => (int) $grossRow['count'],
                'gross_sales' => UnitPrice::of($grossAmount)->toString(),
                'returns_total' => UnitPrice::of($refundAmount)->toString(),
                'net_sales' => UnitPrice::of($grossAmount - $refundAmount)->toString(),
            ];
        }

        usort($rows, function (array $a, array $b) {
            if ($a['branch_id'] === null) {
                return 1;
            }
            if ($b['branch_id'] === null) {
                return -1;
            }
            $net = bccomp($b['net_sales'], $a['net_sales'], UnitPrice::SCALE);

            return $net !== 0 ? (int) $net : strcmp((string) $a['branch_name'], (string) $b['branch_name']);
        });

        return $rows;
    }

    private function salesInRange(Organization $organization, string $from, string $to): Builder
    {
        return Sale::query()
            ->where('sales.organization_id', $organization->id)
            ->where('sales.status', SaleStatus::Finalized->value)
            ->whereBetween('sales.sold_on', [$from, $to]);
    }

    /**
     * Normalize grouped {id, amount, count} rows into a collection keyed by
     * the grouping column.
     *
     * @return Collection<string|int, array{amount: int, count: int}>
     */
    private function sumGrouped(Collection $rows, ?string $keyColumn): Collection
    {
        return $rows->mapWithKeys(function ($row) use ($keyColumn) {
            $key = $keyColumn === null ? $row->cashier_id : $row->{$keyColumn};

            return [$key => ['amount' => (int) $row->amount, 'count' => (int) $row->count]];
        });
    }
}

/**
 * Internal helper: group raw aggregate rows by product and normalize the
 * sums to integers.
 */
final class SaleLineRows
{
    /**
     * @return Collection<string, array{quantity: int, amount: int}>
     */
    public static function collect(Collection $rows): Collection
    {
        return $rows->mapWithKeys(fn ($row) => [
            $row->product_id => ['quantity' => (int) $row->quantity, 'amount' => (int) $row->amount],
        ]);
    }
}
