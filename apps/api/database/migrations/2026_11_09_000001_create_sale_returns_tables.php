<?php

use App\Application\Authorization\AuthorizationService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sale_returns', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained('organizations')->cascadeOnDelete();
            // A return always belongs to one finalized sale; the sale is the
            // authority for what may come back (ADR 0041).
            $table->foreignUuid('sale_id')->constrained('sales')->restrictOnDelete();
            $table->unsignedBigInteger('return_number');
            $table->string('document_number', 50);
            // A return is recorded on creation and kept as evidence. There is
            // no update or delete path; a mistake would be corrected by a
            // future reversal document, not by editing history.
            $table->string('status', 20)->default('recorded');
            $table->string('refund_method', 20)->default('cash');
            // The currency snapshot inherited from the sale.
            $table->char('currency', 3)->default('NGN');
            // The refunded amounts, computed from the sold lines by the
            // server at the shared unit price scale. The server authors the
            // money; a client never states a refund total.
            $table->bigInteger('subtotal')->default(0);
            $table->bigInteger('discount_total')->default(0);
            $table->bigInteger('tax_total')->default(0);
            $table->bigInteger('refund_total')->default(0);
            $table->string('reason', 500)->nullable();
            // The calendar day the goods came back and the UTC instant the
            // return was recorded.
            $table->date('returned_on');
            $table->timestampTz('returned_at');
            $table->timestampsTz();

            $table->unique(['organization_id', 'document_number']);
            $table->unique(['organization_id', 'return_number']);
            $table->index('organization_id');
            $table->index(['organization_id', 'returned_on']);
            $table->index('sale_id');
        });

        Schema::create('sale_return_lines', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignUuid('sale_return_id')->constrained('sale_returns')->restrictOnDelete();
            // The sold line being returned. Its remaining returnable
            // quantity is derived from the return lines recorded against it,
            // so the sum can never exceed what was sold.
            $table->foreignUuid('sale_line_id')->constrained('sale_lines')->restrictOnDelete();
            $table->foreignUuid('product_id')->constrained('products')->restrictOnDelete();
            $table->string('description', 300);
            // The returned magnitude in thousandths of a unit of measure.
            $table->bigInteger('quantity');
            // Snapshots of the sold line, prorated to the returned quantity
            // by the server.
            $table->bigInteger('unit_price');
            $table->bigInteger('discount')->default(0);
            $table->bigInteger('tax_amount')->default(0);
            $table->bigInteger('line_total');
            // The return-category movement that carried this line's stock
            // back; null for a non-stocked product.
            $table->foreignUuid('stock_movement_id')->nullable()->constrained('stock_movements')->nullOnDelete();
            $table->timestampsTz();

            $table->index(['organization_id', 'product_id']);
            $table->index('sale_return_id');
            $table->index('sale_line_id');
        });

        // Existing organizations need the new return permissions granted to
        // their system roles.
        app(AuthorizationService::class)->backfill();
    }

    public function down(): void
    {
        Schema::dropIfExists('sale_return_lines');
        Schema::dropIfExists('sale_returns');
    }
};
