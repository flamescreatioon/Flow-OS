<?php

use App\Application\Authorization\AuthorizationService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sales', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained('organizations')->cascadeOnDelete();
            // A customer is optional (a walk-in sale). Customers are archived
            // rather than deleted while a sale references them.
            $table->foreignUuid('customer_id')->nullable()->constrained('customers')->restrictOnDelete();
            $table->string('customer_name', 200)->nullable();
            // The stock location the sale drew from; every line's movement
            // targets this location.
            $table->foreignUuid('location_id')->constrained('inventory_locations')->restrictOnDelete();
            $table->unsignedBigInteger('sale_number');
            $table->string('document_number', 50);
            // A sale is finalized on creation (ADR 0040); void is terminal
            // and keeps the record as evidence. There is no update or delete
            // path.
            $table->string('status', 20)->default('finalized');
            $table->timestampTz('voided_at')->nullable();
            $table->string('payment_method', 20)->default('cash');
            // The currency snapshot of the organization at sale time.
            $table->char('currency', 3)->default('NGN');
            // Document totals at the unit price scale, computed by the
            // server. The declared calculation is shared with invoicing
            // (ADR 0036): exclusive mode adds tax on top of line totals,
            // inclusive mode extracts it from them.
            $table->bigInteger('subtotal')->default(0);
            $table->bigInteger('discount_total')->default(0);
            $table->bigInteger('tax_total')->default(0);
            $table->bigInteger('grand_total')->default(0);
            // Single tender, settled at completion (ADR 0040). The amount
            // tendered must cover the grand total; the rest is change.
            $table->bigInteger('amount_paid')->default(0);
            $table->bigInteger('change_due')->default(0);
            // The tax snapshot at sale time: the percentage is at the unit
            // price scale (7.5000 for 7.5%).
            $table->bigInteger('tax_rate_percent')->nullable();
            $table->string('tax_mode', 20)->nullable();
            // The calendar date the sale happened, a DATE never a client
            // instant, and the UTC instant it was finalized.
            $table->date('sold_on');
            $table->timestampTz('sold_at');
            $table->string('note')->nullable();
            $table->timestampsTz();

            $table->unique(['organization_id', 'document_number']);
            $table->unique(['organization_id', 'sale_number']);
            $table->index('organization_id');
            $table->index(['organization_id', 'status']);
            $table->index(['organization_id', 'sold_on']);
            $table->index('customer_id');
        });

        Schema::create('sale_lines', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignUuid('sale_id')->constrained('sales')->restrictOnDelete();
            // A line references a catalogue product; its commercial values
            // are snapshotted so catalogue changes never rewrite history.
            $table->foreignUuid('product_id')->constrained('products')->restrictOnDelete();
            $table->string('description', 300);
            // The sold magnitude in thousandths of a unit of measure.
            $table->bigInteger('quantity');
            // The list price at sale time, resolved by the server from the
            // catalogue, scaled by the unit price scale.
            $table->bigInteger('unit_price');
            // A per-line discount amount at the unit price scale.
            $table->bigInteger('discount')->default(0);
            // The computed tax amount at the unit price scale (zero when tax
            // is disabled).
            $table->bigInteger('tax_amount')->default(0);
            // quantity x unit_price - discount, rounded half-up to the unit
            // price scale. In inclusive mode the tax sits inside this value.
            $table->bigInteger('line_total');
            // The movement that carried this line's stock effect; null for a
            // non-stocked product. A void records the correcting movement
            // against it.
            $table->foreignUuid('stock_movement_id')->nullable()->constrained('stock_movements')->nullOnDelete();
            $table->timestampsTz();

            $table->index(['organization_id', 'product_id']);
            $table->index('sale_id');
        });

        // Existing organizations need the new sales permissions granted to
        // their system roles.
        app(AuthorizationService::class)->backfill();
    }

    public function down(): void
    {
        Schema::dropIfExists('sale_lines');
        Schema::dropIfExists('sales');
    }
};
