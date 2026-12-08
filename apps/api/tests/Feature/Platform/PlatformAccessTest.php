<?php

namespace Tests\Feature\Platform;

use App\Enums\PlatformRole;
use App\Models\PlatformAdmin;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\WithPlatformAdmin;
use Tests\TestCase;

class PlatformAccessTest extends TestCase
{
    use WithPlatformAdmin;

    public function test_platform_routes_require_authentication(): void
    {
        $this->getJson('/api/v1/platform/overview')->assertUnauthorized();
    }

    public function test_regular_users_are_denied(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->getJson('/api/v1/platform/overview')
            ->assertForbidden()
            ->assertJsonPath('error.code', 'PLATFORM_ACCESS_DENIED');
    }

    public function test_revoked_grants_are_denied(): void
    {
        $user = User::factory()->create();
        PlatformAdmin::factory()->for($user)->revoked()->create();
        Sanctum::actingAs($user);

        $this->getJson('/api/v1/platform/overview')->assertForbidden();
    }

    public function test_support_can_read_but_not_manage(): void
    {
        $user = User::factory()->create();
        $this->createPlatformAdmin($user, PlatformRole::Support);
        Sanctum::actingAs($user);

        $this->getJson('/api/v1/platform/overview')->assertOk();
        $this->getJson('/api/v1/platform/organizations')->assertOk();
        $this->getJson('/api/v1/platform/users')->assertOk();
        $this->getJson('/api/v1/platform/audit-events')->assertOk();
        $this->getJson('/api/v1/platform/waitlist')->assertOk();
        $this->getJson('/api/v1/platform/settings')->assertOk();

        $this->getJson('/api/v1/platform/admins')->assertForbidden();
        $this->patchJson('/api/v1/platform/settings', ['signup_enabled' => false])->assertForbidden();
    }

    public function test_super_admin_can_manage(): void
    {
        $user = User::factory()->create();
        $this->createPlatformAdmin($user);
        Sanctum::actingAs($user);

        $this->getJson('/api/v1/platform/admins')->assertOk();
        $this->patchJson('/api/v1/platform/settings', ['signup_enabled' => false])->assertOk();
    }

    public function test_platform_role_is_only_disclosed_to_the_account_itself(): void
    {
        $admin = User::factory()->create();
        $this->createPlatformAdmin($admin);
        Sanctum::actingAs($admin);

        $this->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('data.platform_role', 'super_admin');

        $other = User::factory()->create();
        Sanctum::actingAs($other);
        $this->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('data.platform_role', null);
    }
}
