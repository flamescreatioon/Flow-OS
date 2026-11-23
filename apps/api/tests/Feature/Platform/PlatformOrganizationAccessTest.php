<?php

namespace Tests\Feature\Platform;

use App\Enums\OrganizationStatus;
use App\Enums\PlatformRole;
use App\Models\AuditEvent;
use App\Models\Branch;
use App\Models\Organization;
use App\Models\OrganizationMembership;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\WithRbac;
use Tests\TestCase;

class PlatformOrganizationAccessTest extends TestCase
{
    use WithRbac;

    private function actingAsPlatformAdmin(): User
    {
        $user = User::factory()->create();
        $user->forceFill(['platform_role' => PlatformRole::PlatformAdmin])->save();
        Sanctum::actingAs($user);

        return $user;
    }

    public function test_platform_endpoints_reject_unauthenticated_requests(): void
    {
        $organization = Organization::factory()->create();

        $this->getJson('/api/v1/platform/organizations')->assertUnauthorized();
        $this->getJson("/api/v1/platform/organizations/{$organization->id}")->assertUnauthorized();
        $this->postJson("/api/v1/platform/organizations/{$organization->id}/suspend")->assertUnauthorized();
    }

    public function test_organization_owner_without_platform_role_is_forbidden(): void
    {
        $organization = Organization::factory()->create();
        $owner = User::factory()->create();
        $this->createOrganizationOwner($organization, $owner);
        Sanctum::actingAs($owner);

        // Membership authority (even Owner) never grants platform authority.
        $this->getJson('/api/v1/platform/organizations')->assertForbidden();
        $this->getJson("/api/v1/platform/organizations/{$organization->id}")->assertForbidden();
        $this->postJson("/api/v1/platform/organizations/{$organization->id}/suspend")->assertForbidden();
    }

    public function test_platform_admin_can_list_all_organizations_without_membership(): void
    {
        $first = Organization::factory()->create(['name' => 'Alpha Trading']);
        $second = Organization::factory()->create(['name' => 'Beta Stores']);
        $admin = $this->actingAsPlatformAdmin();

        $response = $this->getJson('/api/v1/platform/organizations')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $names = collect($response->json('data'))->pluck('name')->all();
        $this->assertEqualsCanonicalizing(['Alpha Trading', 'Beta Stores'], $names);

        $listed = collect($response->json('data'))->firstWhere('id', $first->id);
        $this->assertArrayHasKey('memberships_count', $listed);

        // The platform role granted no membership anywhere.
        $this->assertDatabaseMissing('organization_memberships', ['user_id' => $admin->id]);
    }

    public function test_platform_admin_list_supports_status_and_search_filters(): void
    {
        Organization::factory()->create(['name' => 'Alpha Trading']);
        Organization::factory()->create(['name' => 'Beta Stores', 'status' => OrganizationStatus::Suspended]);
        $this->actingAsPlatformAdmin();

        $this->getJson('/api/v1/platform/organizations?status=suspended')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Beta Stores');

        $this->getJson('/api/v1/platform/organizations?q=alpha')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Alpha Trading');
    }

    public function test_show_includes_cross_tenant_counts(): void
    {
        $organization = Organization::factory()->create();
        $member = User::factory()->create();
        OrganizationMembership::factory()->for($member)->for($organization)->active()->create();
        Branch::factory()->for($organization)->create();
        $this->actingAsPlatformAdmin();

        $this->getJson("/api/v1/platform/organizations/{$organization->id}")
            ->assertOk()
            ->assertJsonPath('data.memberships_count', 1)
            ->assertJsonPath('data.branches_count', 1);
    }

    public function test_platform_admin_can_suspend_and_activate_an_organization(): void
    {
        $organization = Organization::factory()->create();
        $owner = User::factory()->create();
        $this->createOrganizationOwner($organization, $owner);
        $admin = $this->actingAsPlatformAdmin();

        $this->postJson("/api/v1/platform/organizations/{$organization->id}/suspend")
            ->assertOk()
            ->assertJsonPath('data.status', 'suspended');

        $this->assertDatabaseHas('audit_events', [
            'organization_id' => $organization->id,
            'actor_user_id' => $admin->id,
            'event_type' => 'organization.suspended',
        ]);
        $audit = AuditEvent::query()
            ->where('organization_id', $organization->id)
            ->where('event_type', 'organization.suspended')
            ->first();
        $this->assertSame('platform', $audit->metadata['via'] ?? null);

        $this->postJson("/api/v1/platform/organizations/{$organization->id}/activate")
            ->assertOk()
            ->assertJsonPath('data.status', 'active');

        $this->assertDatabaseHas('audit_events', [
            'organization_id' => $organization->id,
            'actor_user_id' => $admin->id,
            'event_type' => 'organization.active',
        ]);
    }

    public function test_suspended_organization_blocks_member_tenant_access(): void
    {
        $organization = Organization::factory()->create();
        $member = User::factory()->create();
        OrganizationMembership::factory()->for($member)->for($organization)->active()->create();
        $this->actingAsPlatformAdmin();

        $this->postJson("/api/v1/platform/organizations/{$organization->id}/suspend")->assertOk();

        Sanctum::actingAs($member);
        $this->withHeaders(['X-Organization-ID' => $organization->id])
            ->getJson("/api/v1/organizations/{$organization->id}/branches")
            ->assertForbidden()
            ->assertJsonPath('error.code', 'TENANT_ACCESS_DENIED');
    }

    public function test_closed_organization_cannot_be_suspended(): void
    {
        $organization = Organization::factory()->create(['status' => OrganizationStatus::Closed]);
        $this->actingAsPlatformAdmin();

        $this->postJson("/api/v1/platform/organizations/{$organization->id}/suspend")
            ->assertStatus(422);
    }

    public function test_unverified_platform_admin_cannot_suspend_organizations(): void
    {
        $organization = Organization::factory()->create();
        $admin = User::factory()->unverified()->create();
        $admin->forceFill(['platform_role' => PlatformRole::PlatformAdmin])->save();
        Sanctum::actingAs($admin);

        // Platform authority does not bypass the verified-writes guard.
        $this->postJson("/api/v1/platform/organizations/{$organization->id}/suspend")
            ->assertForbidden()
            ->assertJsonPath('error.code', 'EMAIL_NOT_VERIFIED');
    }
}
