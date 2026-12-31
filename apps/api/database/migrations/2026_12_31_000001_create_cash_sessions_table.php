<?php

use App\Application\Authorization\AuthorizationService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Cash/till sessions (ADR 0046). A session opens with a counted float
        // and closes once with a counted total. Expected cash is derived from
        // the cash movements in the session window, not stored until close, so
        // it cannot drift while the session is open.
        Schema::create('cash_sessions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignUuid('branch_id')->nullable()->constrained('branches')->nullOnDelete();
            $table->unsignedBigInteger('session_number');
            $table->string('document_number', 50);
            $table->string('status', 20)->default('open');
            // The float counted into the till at open, at the unit price scale.
            $table->bigInteger('opening_float')->default(0);
            // Snapshotted at close. The variance is counted minus expected.
            $table->bigInteger('expected_cash')->nullable();
            $table->bigInteger('counted_cash')->nullable();
            $table->bigInteger('variance')->nullable();
            $table->foreignUuid('opened_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignUuid('closed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('opened_at');
            $table->timestampTz('closed_at')->nullable();
            $table->string('note')->nullable();
            $table->timestampsTz();

            $table->unique(['organization_id', 'document_number']);
            $table->unique(['organization_id', 'session_number']);
            $table->index('organization_id');
            $table->index(['organization_id', 'status']);
        });

        // New permissions need to reach existing organizations' system roles.
        app(AuthorizationService::class)->backfill();
    }

    public function down(): void
    {
        Schema::dropIfExists('cash_sessions');
    }
};
