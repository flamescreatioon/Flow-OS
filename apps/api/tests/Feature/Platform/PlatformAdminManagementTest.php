<?php

namespace Tests\Feature\Platform;

use App\Enums\PlatformRole;
use App\Models\PlatformAdmin;
use App\Models\User;
use App\Notifications\PlatformAccessGrantedNotification;
use App\Notifications\PlatformAdminInvitationNotification;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\WithPlatformAdmin;
use Tests\TestCase;

class PlatformAdminManagementTest extends TestCase
{
    use WithPlatformAdmin;

    private function actingAsSuperAdmin(): User
    {
        $admin = User::factory()->create();
        $this->createPlatformAdmin($admin);
        Sanctum::actingAs($admin);

        return $admin;
    }

    public function test_super_admin_grants_platform_access_by_email(): void
    {
        Notification::fake();
        $this->actingAsSuperAdmin();
        $target = User::factory()->create(['email' => 'ops@flowos.ng']);

        $this->postJson('/api/v1/platform/admins', [
            'email' => 'ops@flowos.ng',
            'role' => 'support',
            'notes' => 'Support rotation',
        ])
            ->assertCreated()
            ->assertJsonPath('data.status', 'granted')
            ->assertJsonPath('data.admin.role', 'support')
            ->assertJsonPath('data.admin.user.email', 'ops@flowos.ng');

        $this->assertDatabaseHas('platform_admins', [
            'user_id' => $target->id,
            'role' => 'support',
            'status' => 'active',
        ]);
        $this->assertDatabaseHas('platform_audit_events', ['event_type' => 'platform.admin.granted']);

        Notification::assertSentTo($target, PlatformAccessGrantedNotification::class);
    }

    public function test_duplicate_grant_is_rejected(): void
    {
        $this->actingAsSuperAdmin();
        $target = User::factory()->create();
        $this->createPlatformAdmin($target);

        $this->postJson('/api/v1/platform/admins', [
            'email' => $target->email,
            'role' => 'support',
        ])->assertStatus(422);
    }

    public function test_unknown_email_is_invited_instead_of_rejected(): void
    {
        Notification::fake();
        $this->actingAsSuperAdmin();

        $this->postJson('/api/v1/platform/admins', [
            'email' => 'nobody@flowos.ng',
            'role' => 'support',
        ])
            ->assertStatus(202)
            ->assertJsonPath('data.status', 'invited')
            ->assertJsonPath('data.email', 'nobody@flowos.ng')
            ->assertJsonPath('data.role', 'support');

        $this->assertDatabaseHas('platform_admin_invitations', [
            'email' => 'nobody@flowos.ng',
            'role' => 'support',
            'accepted_at' => null,
        ]);
        $this->assertDatabaseMissing('platform_admins', ['role' => 'support']);
        $this->assertDatabaseHas('platform_audit_events', ['event_type' => 'platform.admin.invited']);

        Notification::assertSentOnDemand(PlatformAdminInvitationNotification::class);
    }

    public function test_role_can_be_changed(): void
    {
        $this->actingAsSuperAdmin();
        $target = User::factory()->create();
        $grant = $this->createPlatformAdmin($target, PlatformRole::Support);

        $this->patchJson('/api/v1/platform/admins/'.$grant->id, ['role' => 'super_admin'])
            ->assertOk()
            ->assertJsonPath('data.role', 'super_admin');

        $this->assertDatabaseHas('platform_audit_events', ['event_type' => 'platform.admin.role_changed']);
    }

    public function test_grant_can_be_revoked(): void
    {
        $this->actingAsSuperAdmin();
        $target = User::factory()->create();
        $grant = $this->createPlatformAdmin($target, PlatformRole::Support);

        $this->deleteJson('/api/v1/platform/admins/'.$grant->id)
            ->assertOk()
            ->assertJsonPath('data.status', 'revoked');

        $this->assertDatabaseHas('platform_admins', ['id' => $grant->id, 'status' => 'revoked']);
    }

    public function test_administrators_cannot_revoke_their_own_grant(): void
    {
        $admin = $this->actingAsSuperAdmin();
        $grant = $admin->platformAdmin;

        $this->deleteJson('/api/v1/platform/admins/'.$grant->id)->assertStatus(422);
    }

    public function test_the_last_super_admin_cannot_be_demoted(): void
    {
        $admin = $this->actingAsSuperAdmin();
        $grant = $admin->platformAdmin;

        $this->patchJson('/api/v1/platform/admins/'.$grant->id, ['role' => 'support'])
            ->assertStatus(422);
    }

    public function test_support_cannot_manage_platform_administrators(): void
    {
        $support = User::factory()->create();
        $this->createPlatformAdmin($support, PlatformRole::Support);
        Sanctum::actingAs($support);

        $this->getJson('/api/v1/platform/admins')->assertForbidden();
        $this->postJson('/api/v1/platform/admins', [
            'email' => User::factory()->create()->email,
            'role' => 'support',
        ])->assertForbidden();
    }

    public function test_revoked_grants_are_listed_for_history(): void
    {
        $this->actingAsSuperAdmin();
        $target = User::factory()->create();
        PlatformAdmin::factory()->for($target)->revoked()->create();

        $this->getJson('/api/v1/platform/admins?status=revoked')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.status', 'revoked');
    }
}
