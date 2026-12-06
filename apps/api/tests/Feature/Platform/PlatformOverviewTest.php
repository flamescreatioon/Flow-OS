<?php

namespace Tests\Feature\Platform;

use App\Models\Organization;
use App\Models\User;
use App\Models\WaitlistSubscription;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\WithPlatformAdmin;
use Tests\TestCase;

class PlatformOverviewTest extends TestCase
{
    use WithPlatformAdmin;

    public function test_overview_reports_platform_counts(): void
    {
        $admin = User::factory()->create();
        $this->createPlatformAdmin($admin);
        Sanctum::actingAs($admin);

        Organization::factory()->create();
        Organization::factory()->suspended()->create();
        User::factory()->count(2)->create();
        WaitlistSubscription::factory()->count(3)->create();

        $this->getJson('/api/v1/platform/overview')
            ->assertOk()
            ->assertJsonPath('data.organizations.total', 2)
            ->assertJsonPath('data.organizations.active', 1)
            ->assertJsonPath('data.organizations.suspended', 1)
            ->assertJsonPath('data.users.total', 3)
            ->assertJsonPath('data.waitlist.total', 3)
            ->assertJsonPath('data.platform_admins.active', 1)
            ->assertJsonPath('data.platform_admins.super_admins', 1)
            ->assertJsonStructure([
                'data' => [
                    'organizations' => ['total', 'active', 'suspended', 'closed', 'created_last_7_days'],
                    'users' => ['total', 'active', 'suspended', 'disabled', 'created_last_7_days'],
                    'memberships' => ['active'],
                    'invoices' => ['total', 'issued'],
                    'waitlist' => ['total', 'created_last_7_days'],
                    'platform_admins' => ['active', 'super_admins'],
                    'recent_organizations',
                    'recent_users',
                ],
            ]);
    }
}
