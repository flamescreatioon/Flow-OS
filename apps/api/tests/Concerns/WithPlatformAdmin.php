<?php

namespace Tests\Concerns;

use App\Enums\PlatformRole;
use App\Models\PlatformAdmin;
use App\Models\User;

trait WithPlatformAdmin
{
    public function createPlatformAdmin(?User $user = null, PlatformRole $role = PlatformRole::SuperAdmin): PlatformAdmin
    {
        return PlatformAdmin::factory()
            ->for($user ?? User::factory()->create())
            ->create(['role' => $role]);
    }
}
