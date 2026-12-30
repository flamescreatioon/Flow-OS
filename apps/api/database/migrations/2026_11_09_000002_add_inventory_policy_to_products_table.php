<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            // Optional catalogue copy. A description is presentation, not a
            // commercial record; transaction lines still snapshot the details
            // they need.
            $table->text('description')->nullable()->after('name');
            // Scanned at the POS terminal. The code is only unique inside an
            // organization: two businesses may stock the same manufacturer
            // barcode, and a SKU is still an alternative lookup key.
            $table->string('barcode', 100)->nullable()->after('sku');
            // The quantity below which the product is reported as low, in
            // thousandths of a unit of measure. Null means the product is not
            // watched. This is an inventory policy read by the stock read
            // models, not a stock quantity: balances remain derived.
            $table->bigInteger('reorder_point')->nullable()->after('price');

            $table->unique(['organization_id', 'barcode']);
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->dropUnique(['organization_id', 'barcode']);
            $table->dropColumn(['description', 'barcode', 'reorder_point']);
        });
    }
};
