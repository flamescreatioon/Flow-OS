<?php

namespace Tests\Feature\Console;

use App\Enums\PlatformRole;
use App\Enums\UserStatus;
use App\Models\User;
use Tests\TestCase;

class PlatformAdminCommandTest extends TestCase
{
    public function test_grants_platform_role_to_an_active_user(): void
    {
        $user = User::factory()->create();

        $this->artisan('flowos:platform-admin', ['email' => $user->email])
            ->expectsOutputToContain('is now a platform administrator')
            ->assertSuccessful();

        $this->assertSame(
            PlatformRole::PlatformAdmin,
            $user->fresh()->platform_role,
        );
    }

    public function test_granting_twice_is_idempotent(): void
    {
        $user = User::factory()->create(['platform_role' => PlatformRole::PlatformAdmin]);

        $this->artisan('flowos:platform-admin', ['email' => $user->email])
            ->expectsOutputToContain('already a platform administrator')
            ->assertSuccessful();

        $this->assertSame(PlatformRole::PlatformAdmin, $user->fresh()->platform_role);
    }

    public function test_revoke_removes_the_platform_role(): void
    {
        $user = User::factory()->create(['platform_role' => PlatformRole::PlatformAdmin]);

        $this->artisan('flowos:platform-admin', ['email' => $user->email, '--revoke' => true])
            ->expectsOutputToContain('revoked')
            ->assertSuccessful();

        $this->assertNull($user->fresh()->platform_role);
    }

    public function test_unknown_email_fails(): void
    {
        $this->artisan('flowos:platform-admin', ['email' => 'missing@example.com'])
            ->expectsOutputToContain('No user found')
            ->assertFailed();
    }

    public function test_inactive_user_cannot_be_granted_the_role(): void
    {
        $user = User::factory()->create(['status' => UserStatus::Suspended]);

        $this->artisan('flowos:platform-admin', ['email' => $user->email])
            ->expectsOutputToContain('not active')
            ->assertFailed();

        $this->assertNull($user->fresh()->platform_role);
    }
}
