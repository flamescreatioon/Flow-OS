<?php

namespace Tests\Feature\Platform;

use App\Models\Device;
use App\Models\Organization;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\WithPlatformAdmin;
use Tests\Concerns\WithRbac;
use Tests\TestCase;

class PlatformUserManagementTest extends TestCase
{
    use WithPlatformAdmin;
    use WithRbac;

    private function actingAsSuperAdmin(): User
    {
        $admin = User::factory()->create();
        $this->createPlatformAdmin($admin);
        Sanctum::actingAs($admin);

        return $admin;
    }

    public function test_index_lists_users_with_membership_counts(): void
    {
        $this->actingAsSuperAdmin();
        $organization = Organization::factory()->create();
        $member = User::factory()->create(['name' => 'Ada Member']);
        $this->createOrganizationMember($organization, $member);
        User::factory()->create(['name' => 'Bola Outsider']);

        $this->getJson('/api/v1/platform/users')
            ->assertOk()
            ->assertJsonPath('meta.total', 3)
            ->assertJsonStructure(['data' => [['id', 'name', 'email', 'status', 'memberships_count']]]);

        $this->getJson('/api/v1/platform/users?q=Ada')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.name', 'Ada Member')
            ->assertJsonPath('data.0.memberships_count', 1);
    }

    public function test_index_filters_platform_administrators(): void
    {
        $admin = $this->actingAsSuperAdmin();
        User::factory()->create();

        $this->getJson('/api/v1/platform/users?platform=yes')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $admin->id)
            ->assertJsonPath('data.0.platform_role', 'super_admin');

        $this->getJson('/api/v1/platform/users?platform=no')
            ->assertOk()
            ->assertJsonPath('meta.total', 1);
    }

    public function test_show_includes_memberships(): void
    {
        $this->actingAsSuperAdmin();
        $organization = Organization::factory()->create(['name' => 'Acme']);
        $user = User::factory()->create();
        $this->createOrganizationMember($organization, $user);

        $this->getJson('/api/v1/platform/users/'.$user->id)
            ->assertOk()
            ->assertJsonPath('data.memberships.0.organization_name', 'Acme')
            ->assertJsonPath('data.memberships.0.status', 'active');
    }

    public function test_suspend_revokes_tokens_and_devices(): void
    {
        $this->actingAsSuperAdmin();
        $target = User::factory()->create();
        $target->createToken('web');
        Device::factory()->for($target)->create();

        $this->postJson('/api/v1/platform/users/'.$target->id.'/suspend')
            ->assertOk()
            ->assertJsonPath('data.status', 'suspended');

        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->assertNotNull($target->devices()->first()->revoked_at);
        $this->assertDatabaseHas('platform_audit_events', [
            'event_type' => 'platform.user.suspended',
            'entity_id' => $target->id,
        ]);
    }

    public function test_activate_and_disable(): void
    {
        $this->actingAsSuperAdmin();
        $target = User::factory()->create();

        $this->postJson('/api/v1/platform/users/'.$target->id.'/disable')
            ->assertOk()
            ->assertJsonPath('data.status', 'disabled');

        $this->postJson('/api/v1/platform/users/'.$target->id.'/activate')
            ->assertOk()
            ->assertJsonPath('data.status', 'active');
    }

    public function test_administrators_cannot_change_their_own_status(): void
    {
        $admin = $this->actingAsSuperAdmin();

        $this->postJson('/api/v1/platform/users/'.$admin->id.'/suspend')
            ->assertStatus(422);
    }

    public function test_reset_mfa_clears_enrollment(): void
    {
        $this->actingAsSuperAdmin();
        $target = User::factory()->create();
        $target->forceFill([
            'mfa_secret' => 'secret',
            'mfa_enrolled_at' => now(),
            'mfa_recovery_codes' => ['code'],
        ])->save();

        $this->postJson('/api/v1/platform/users/'.$target->id.'/reset-mfa')
            ->assertOk()
            ->assertJsonPath('data.mfa_enrolled', false);

        $target->refresh();
        $this->assertNull($target->mfa_secret);
        $this->assertNull($target->mfa_enrolled_at);
        $this->assertNull($target->mfa_recovery_codes);
    }

    public function test_revoke_sessions_reports_token_count(): void
    {
        $this->actingAsSuperAdmin();
        $target = User::factory()->create();
        $target->createToken('web');
        $target->createToken('mobile');

        $this->postJson('/api/v1/platform/users/'.$target->id.'/revoke-sessions')
            ->assertOk()
            ->assertJsonPath('data.tokens_revoked', 2);
    }
}
