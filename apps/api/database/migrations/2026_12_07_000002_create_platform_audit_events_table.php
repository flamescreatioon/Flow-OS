<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('platform_audit_events', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('event_type', 100);
            $table->string('entity_type', 100);
            $table->uuid('entity_id')->nullable();
            // Optional organization context for actions that target a tenant.
            // Platform events are not tenant-scoped and never establish tenant
            // context; this column only records what the action touched.
            $table->foreignUuid('organization_id')->nullable()->constrained('organizations')->nullOnDelete();
            $table->jsonb('metadata')->default('{}');
            $table->timestampTz('created_at')->nullable();

            $table->index(['created_at']);
            $table->index(['event_type']);
            $table->index(['entity_type', 'entity_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_audit_events');
    }
};
