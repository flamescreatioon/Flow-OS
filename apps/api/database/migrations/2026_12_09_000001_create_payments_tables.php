<?php

use App\Application\Authorization\AuthorizationService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Settlement records (ADR 0045). A payment is money received or paid
        // out; it is not a sale, a return, or an invoice. What a payment
        // settles is expressed by an allocation row, so one payment may settle
        // several documents and one document may be settled by several
        // payments (partial and split settlement).
        Schema::create('payments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained('organizations')->cascadeOnDelete();
            // The direction of the money. `in` is money received from a
            // customer, `out` is money paid to a supplier. A payment has no
            // stock effect and never mutates a document's totals.
            $table->string('direction', 10)->default('in');
            $table->unsignedBigInteger('payment_number');
            $table->string('document_number', 50);
            // A recorded payment is kept as evidence. Void is terminal and is
            // recorded as a correcting reversal, never as a deletion.
            $table->string('status', 20)->default('recorded');
            $table->timestampTz('voided_at')->nullable();
            $table->string('method', 20)->default('cash');
            // The currency snapshot of the organization at payment time.
            $table->char('currency', 3)->default('NGN');
            // The amount received, at the unit price scale, computed by the
            // server from the sum of the allocations.
            $table->bigInteger('amount');
            // The counterparty. A walk-in cash payment may carry neither.
            $table->foreignUuid('customer_id')->nullable()->constrained('customers')->restrictOnDelete();
            $table->foreignUuid('supplier_id')->nullable()->constrained('suppliers')->restrictOnDelete();
            $table->string('reference', 100)->nullable();
            // The calendar day the money moved and the UTC instant the
            // payment was recorded.
            $table->date('paid_on');
            $table->timestampTz('paid_at');
            $table->string('note')->nullable();
            $table->timestampsTz();

            $table->unique(['organization_id', 'document_number']);
            $table->unique(['organization_id', 'payment_number']);
            $table->index('organization_id');
            $table->index(['organization_id', 'status']);
            $table->index(['organization_id', 'paid_on']);
            $table->index('customer_id');
            $table->index('supplier_id');
        });

        Schema::create('payment_allocations', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignUuid('payment_id')->constrained('payments')->restrictOnDelete();
            // The document this part of the payment settles. Exactly one
            // document reference is set: a sale, a sale return, or an invoice.
            // The reference is a uuid column plus a type discriminator rather
            // than a polymorphic pair so the foreign keys stay enforceable.
            $table->string('allocatable_type', 30);
            $table->uuid('allocatable_id');
            // The settled amount at the unit price scale.
            $table->bigInteger('amount');
            $table->timestampsTz();

            $table->index('payment_id');
            $table->index(['allocatable_type', 'allocatable_id']);
            $table->index('organization_id');
        });

        // Existing organizations need the new payment permissions granted to
        // their system roles.
        app(AuthorizationService::class)->backfill();
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_allocations');
        Schema::dropIfExists('payments');
    }
};
