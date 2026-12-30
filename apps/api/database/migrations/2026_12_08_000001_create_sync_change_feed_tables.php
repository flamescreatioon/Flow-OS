<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The per-organization change log behind pull sync (ADR 0044).
 *
 * `sequence` is allocated from `sync_sequences` inside the writing transaction,
 * so it is monotonic per organization and never reused after a rollback. It is
 * the only ordering authority: not a timestamp, not a UUID, and deliberately not
 * a global counter, which would leak cross-tenant write volume through a cursor.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sync_sequences', function (Blueprint $table) {
            $table->foreignUuid('organization_id')->primary()->constrained('organizations')->cascadeOnDelete();
            // The highest sequence handed out for this organization.
            $table->unsignedBigInteger('last_sequence')->default(0);
            $table->timestampsTz();
        });

        Schema::create('sync_changes', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained('organizations')->cascadeOnDelete();
            // Monotonic within the organization. Unique per organization so a
            // duplicate allocation is a database error, not a silent reorder.
            $table->unsignedBigInteger('sequence');
            // The resource family a client applies, e.g. `product`, `invoice`.
            $table->string('resource', 50);
            $table->uuid('resource_id');
            // created | updated | deleted. A delete is a tombstone: the row it
            // describes may no longer exist.
            $table->string('operation', 20);
            // The current state of the resource, so a client that missed several
            // updates can converge without replaying a diff it cannot apply.
            $table->json('payload')->nullable();
            $table->timestampTz('recorded_at');

            $table->unique(['organization_id', 'sequence']);
            // The pull query: everything after a cursor, in order.
            $table->index(['organization_id', 'sequence']);
            $table->index(['organization_id', 'resource', 'resource_id']);
        });

        Schema::table('devices', function (Blueprint $table) {
            // Accountability only: a device never gains access by having synced
            // before, and the client's cursor still decides what it receives.
            $table->unsignedBigInteger('last_synced_sequence')->nullable();
            $table->timestampTz('last_synced_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('devices', function (Blueprint $table) {
            $table->dropColumn(['last_synced_sequence', 'last_synced_at']);
        });

        Schema::dropIfExists('sync_changes');
        Schema::dropIfExists('sync_sequences');
    }
};
