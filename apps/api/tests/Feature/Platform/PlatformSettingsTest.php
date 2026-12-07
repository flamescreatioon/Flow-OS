<?php

namespace Tests\Feature\Platform;

use App\Enums\PlatformRole;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\WithPlatformAdmin;
use Tests\TestCase;

class PlatformSettingsTest extends TestCase
{
    use WithPlatformAdmin;

    private function actingAsSuperAdmin(): User
    {
        $admin = User::factory()->create();
        $this->createPlatformAdmin($admin);
        Sanctum::actingAs($admin);

        return $admin;
    }

    public function test_defaults_are_returned_before_any_change(): void
    {
        $this->actingAsSuperAdmin();

        $this->getJson('/api/v1/platform/settings')
            ->assertOk()
            ->assertJsonPath('data.signup_enabled', true)
            ->assertJsonPath('data.waitlist_enabled', true)
            ->assertJsonPath('data.maintenance_mode', false)
            ->assertJsonPath('data.support_email', 'support@flowos.ng');
    }

    public function test_settings_are_persisted_and_audited(): void
    {
        $admin = $this->actingAsSuperAdmin();

        $this->patchJson('/api/v1/platform/settings', [
            'signup_enabled' => false,
            'support_email' => 'help@flowos.ng',
        ])
            ->assertOk()
            ->assertJsonPath('data.signup_enabled', false)
            ->assertJsonPath('data.support_email', 'help@flowos.ng');

        $this->assertDatabaseHas('platform_settings', ['key' => 'signup_enabled']);
        $this->assertDatabaseHas('platform_audit_events', [
            'event_type' => 'platform.settings.updated',
            'actor_user_id' => $admin->id,
        ]);
    }

    public function test_unknown_keys_are_ignored(): void
    {
        $this->actingAsSuperAdmin();

        $this->patchJson('/api/v1/platform/settings', ['not_a_setting' => true])
            ->assertOk();

        $this->assertDatabaseMissing('platform_settings', ['key' => 'not_a_setting']);
    }

    public function test_disabling_signup_blocks_registration(): void
    {
        $this->actingAsSuperAdmin();
        $this->patchJson('/api/v1/platform/settings', ['signup_enabled' => false])->assertOk();

        $this->postJson('/api/v1/auth/register', [
            'name' => 'New Owner',
            'email' => 'new@flowos.ng',
            'password' => 'StrongPassw0rd!x',
            'password_confirmation' => 'StrongPassw0rd!x',
        ])->assertForbidden();
    }

    public function test_disabling_waitlist_blocks_public_signup(): void
    {
        $this->actingAsSuperAdmin();
        $this->patchJson('/api/v1/platform/settings', ['waitlist_enabled' => false])->assertOk();

        $this->postJson('/api/v1/waitlist', ['email' => 'lead@example.com'])->assertForbidden();
    }

    public function test_maintenance_mode_blocks_public_and_tenant_traffic_but_not_health_or_platform(): void
    {
        $this->actingAsSuperAdmin();
        $this->patchJson('/api/v1/platform/settings', ['maintenance_mode' => true])->assertOk();

        $this->getJson('/api/v1/health')->assertOk();
        $this->getJson('/api/v1/platform/overview')->assertOk();
        $this->postJson('/api/v1/waitlist', ['email' => 'lead@example.com'])
            ->assertStatus(503)
            ->assertJsonPath('error.code', 'MAINTENANCE_MODE');
        $this->getJson('/api/v1/organizations')->assertStatus(503);
    }

    public function test_support_cannot_change_settings(): void
    {
        $support = User::factory()->create();
        $this->createPlatformAdmin($support, PlatformRole::Support);
        Sanctum::actingAs($support);

        $this->patchJson('/api/v1/platform/settings', ['signup_enabled' => false])
            ->assertForbidden();
    }

    public function test_landing_content_is_editable_and_audited(): void
    {
        $this->actingAsSuperAdmin();

        $this->patchJson('/api/v1/platform/settings', [
            'landing_content' => [
                'hero' => ['title' => 'Run your shop from anywhere.'],
                'faq' => ['items' => [['q' => 'Is it offline?', 'a' => 'Yes, fully.']]],
            ],
        ])
            ->assertOk()
            ->assertJsonPath('data.landing_content.hero.title', 'Run your shop from anywhere.');

        $this->assertDatabaseHas('platform_settings', ['key' => 'landing_content']);
        $this->assertDatabaseHas('platform_audit_events', [
            'event_type' => 'platform.settings.updated',
        ]);
    }

    public function test_landing_content_rejects_unknown_shapes(): void
    {
        $this->actingAsSuperAdmin();

        $this->patchJson('/api/v1/platform/settings', [
            'landing_content' => ['hero' => ['title' => str_repeat('a', 201)]],
        ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'VALIDATION_ERROR');
    }
}
