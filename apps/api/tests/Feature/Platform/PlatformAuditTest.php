<?php

namespace Tests\Feature\Platform;

use App\Models\Organization;
use App\Models\PlatformAuditEvent;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\WithPlatformAdmin;
use Tests\TestCase;

class PlatformAuditTest extends TestCase
{
    use WithPlatformAdmin;

    public function test_platform_actions_appear_in_the_audit_log(): void
    {
        $admin = User::factory()->create();
        $this->createPlatformAdmin($admin);
        Sanctum::actingAs($admin);

        $organization = Organization::factory()->create();
        $this->postJson('/api/v1/platform/organizations/'.$organization->id.'/suspend')->assertOk();

        $this->getJson('/api/v1/platform/audit-events')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.event_type', 'platform.organization.suspended')
            ->assertJsonPath('data.0.actor.id', $admin->id)
            ->assertJsonPath('data.0.organization_id', $organization->id);
    }

    public function test_audit_log_filters_by_event_type(): void
    {
        $admin = User::factory()->create();
        $this->createPlatformAdmin($admin);
        Sanctum::actingAs($admin);

        $organization = Organization::factory()->create();
        $this->postJson('/api/v1/platform/organizations/'.$organization->id.'/suspend')->assertOk();
        $this->patchJson('/api/v1/platform/settings', ['signup_enabled' => false])->assertOk();

        $this->getJson('/api/v1/platform/audit-events?event_type=platform.settings.updated')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.event_type', 'platform.settings.updated');
    }

    public function test_audit_log_is_append_only(): void
    {
        $admin = User::factory()->create();
        $this->createPlatformAdmin($admin);
        Sanctum::actingAs($admin);

        $organization = Organization::factory()->create();
        $this->postJson('/api/v1/platform/organizations/'.$organization->id.'/suspend')->assertOk();

        $event = PlatformAuditEvent::firstOrFail();
        $event->event_type = 'tampered';
        $this->assertFalse($event->save());
    }
}
