<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('waitlist_subscriptions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            // Lowercased at write time; unique so resubscribes are idempotent.
            $table->string('email', 255)->unique();
            $table->string('source', 50)->default('landing');
            $table->timestampTz('confirmed_at')->nullable();
            $table->timestampsTz();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('waitlist_subscriptions');
    }
};
