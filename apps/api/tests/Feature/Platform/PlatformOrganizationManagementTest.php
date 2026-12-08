<?php

namespace Tests\Feature\Platform;

use App\Enums\PlatformRole;
use App\Models\Organization;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\WithPlatformAdmin;
use Tests\TestCase;

class PlatformOrganizationManagementTest extends TestCase
{
    use WithPlatformAdmin;

    private function actingAsSuperAdmin(): User
    {
        $admin = User::factory()->create();
        $this->createPlatformAdmin($admin);
        Sanctum::actingAs($admin);

        return $admin;
    }

    public function test_index_lists_every_organization_regardless_of_membership(): void
    {
        $this->actingAsSuperAdmin();
        Organization::factory()->create(['name' => 'Acme Trading']);
        Organization::factory()->suspended()->create(['name' => 'Beta Stores']);

        $this->getJson('/api/v1/platform/organizations')
            ->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonStructure(['data' => [['id', 'name', 'status', 'memberships_count', 'branches_count', 'invoices_count']]]);
    }

    public function test_index_filters_by_status_and_search(): void
    {
        $this->actingAsSuperAdmin();
        Organization::factory()->create(['name' => 'Acme Trading']);
        Organization::factory()->suspended()->create(['name' => 'Beta Stores']);

        $this->getJson('/api/v1/platform/organizations?status=suspended')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.name', 'Beta Stores');

        $this->getJson('/api/v1/platform/organizations?q=Acme')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.name', 'Acme Trading');
    }

    public function test_show_returns_counts(): void
    {
        $this->actingAsSuperAdmin();
        $organization = Organization::factory()->create();

        $this->getJson('/api/v1/platform/organizations/'.$organization->id)
            ->assertOk()
            ->assertJsonPath('data.id', $organization->id)
            ->assertJsonPath('data.memberships_count', 0);
    }

    public function test_lifecycle_transitions_are_audited_on_both_surfaces(): void
    {
        $admin = $this->actingAsSuperAdmin();
        $organization = Organization::factory()->create();

        $this->postJson('/api/v1/platform/organizations/'.$organization->id.'/suspend')
            ->assertOk()
            ->assertJsonPath('data.status', 'suspended');

        $this->assertDatabaseHas('platform_audit_events', [
            'event_type' => 'platform.organization.suspended',
            'entity_id' => $organization->id,
            'actor_user_id' => $admin->id,
        ]);
        $this->assertDatabaseHas('audit_events', [
            'event_type' => 'organization.suspended',
            'organization_id' => $organization->id,
        ]);

        $this->postJson('/api/v1/platform/organizations/'.$organization->id.'/activate')
            ->assertOk()
            ->assertJsonPath('data.status', 'active');

        $this->postJson('/api/v1/platform/organizations/'.$organization->id.'/close')
            ->assertOk()
            ->assertJsonPath('data.status', 'closed');
    }

    public function test_invalid_lifecycle_transition_is_rejected(): void
    {
        $this->actingAsSuperAdmin();
        $organization = Organization::factory()->closed()->create();

        $this->postJson('/api/v1/platform/organizations/'.$organization->id.'/activate')
            ->assertStatus(422);
    }

    public function test_support_cannot_change_organization_lifecycle(): void
    {
        $support = User::factory()->create();
        $this->createPlatformAdmin($support, PlatformRole::Support);
        Sanctum::actingAs($support);
        $organization = Organization::factory()->create();

        $this->postJson('/api/v1/platform/organizations/'.$organization->id.'/suspend')
            ->assertForbidden();
    }
}
