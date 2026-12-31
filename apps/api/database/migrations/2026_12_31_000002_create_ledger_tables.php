<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The double-entry ledger (ADR 0046). Accounts are per organization;
        // the system chart is seeded lazily by LedgerService. Journal entries
        // are posted, immutable records; a correction is a reversing entry
        // that references the original, never an edit or a delete.
        Schema::create('ledger_accounts', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->string('code', 20);
            $table->string('name', 100);
            $table->string('type', 20);
            $table->timestampsTz();

            $table->unique(['organization_id', 'code']);
            $table->index('organization_id');
        });

        Schema::create('journal_entries', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->unsignedBigInteger('entry_number');
            $table->string('document_number', 50);
            // What raised the posting: a payment, or the reversal of one.
            $table->string('source_type', 30);
            $table->uuid('source_id')->nullable();
            $table->foreignUuid('reverses_journal_entry_id')->nullable()
                ->constrained('journal_entries')->nullOnDelete();
            $table->string('memo')->nullable();
            $table->timestampTz('posted_at');
            $table->foreignUuid('posted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();

            $table->unique(['organization_id', 'document_number']);
            $table->unique(['organization_id', 'entry_number']);
            $table->index('organization_id');
            $table->index(['organization_id', 'source_type', 'source_id']);
        });

        Schema::create('journal_lines', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignUuid('journal_entry_id')->constrained('journal_entries')->restrictOnDelete();
            $table->foreignUuid('ledger_account_id')->constrained('ledger_accounts')->restrictOnDelete();
            $table->bigInteger('debit')->default(0);
            $table->bigInteger('credit')->default(0);
            $table->timestampsTz();

            $table->index('journal_entry_id');
            $table->index('ledger_account_id');
            $table->index('organization_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('journal_lines');
        Schema::dropIfExists('journal_entries');
        Schema::dropIfExists('ledger_accounts');
    }
};
