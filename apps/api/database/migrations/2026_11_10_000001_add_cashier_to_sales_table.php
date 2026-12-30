<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The member who completed the sale at the counter, recorded at
        // finalization for sales-by-cashier reporting. Sales completed
        // before attribution existed stay null and report as
        // unattributed; the audit trail remains their history.
        Schema::table('sales', function (Blueprint $table) {
            $table->foreignUuid('cashier_id')
                ->nullable()
                ->after('customer_name')
                ->constrained('users')
                ->nullOnDelete();
            $table->index(['organization_id', 'cashier_id']);
        });
    }

    public function down(): void
    {
        Schema::table('sales', function (Blueprint $table) {
            $table->dropIndex(['organization_id', 'cashier_id']);
            $table->dropConstrainedForeignId('cashier_id');
        });
    }
};
