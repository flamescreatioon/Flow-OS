<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The weighted-average cost read model, one row per product. Like the
        // stock balance it is derived: it is maintained in the same
        // transaction as the movement that changes it, and no endpoint
        // writes it directly.
        Schema::create('stock_valuations', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignUuid('product_id')->constrained('products')->restrictOnDelete();
            // The weighted average in the organization currency, scaled by
            // the unit price scale. Null until a costed inbound movement
            // exists for the product.
            $table->bigInteger('avg_unit_cost')->nullable();
            $table->timestampsTz();

            $table->unique(['organization_id', 'product_id']);
            $table->index('organization_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_valuations');
    }
};
