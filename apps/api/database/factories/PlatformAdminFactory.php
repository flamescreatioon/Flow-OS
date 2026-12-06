<?php

namespace Database\Factories;

use App\Enums\PlatformAdminStatus;
use App\Enums\PlatformRole;
use App\Models\PlatformAdmin;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Ramsey\Uuid\Uuid;

/**
 * @extends Factory<PlatformAdmin>
 */
class PlatformAdminFactory extends Factory
{
    protected $model = PlatformAdmin::class;

    public function definition(): array
    {
        return [
            'id' => Uuid::uuid7()->toString(),
            'user_id' => User::factory(),
            'role' => PlatformRole::SuperAdmin,
            'status' => PlatformAdminStatus::Active,
            'granted_at' => now(),
        ];
    }

    public function support(): static
    {
        return $this->state(fn (): array => ['role' => PlatformRole::Support]);
    }

    public function revoked(): static
    {
        return $this->state(fn (): array => [
            'status' => PlatformAdminStatus::Revoked,
            'revoked_at' => now(),
        ]);
    }
}
