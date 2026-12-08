<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('platform_admin_invitations', function (Blueprint $table) {
            $table->uuid('id')->primary();
            // The address is the identity here: the account may not exist yet.
            $table->string('email', 255);
            $table->string('role', 32);
            // Only the hash is stored; the raw token lives in the emailed link.
            $table->string('token_hash', 64)->unique();
            $table->foreignUuid('invited_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('expires_at');
            $table->timestampTz('accepted_at')->nullable();
            $table->foreignUuid('accepted_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->text('notes')->nullable();
            $table->timestampsTz();

            $table->index(['email', 'accepted_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_admin_invitations');
    }
};
