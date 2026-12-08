<?php

namespace Tests\Feature\Platform;

use App\Application\Platform\LandingContentService;
use App\Application\Platform\PlatformSettingsService;
use App\Models\User;
use Tests\TestCase;

/**
 * The marketing site is a separate deployment, so it learns about maintenance
 * mode and its own copy from these two unauthenticated endpoints.
 */
class PlatformPublicSurfaceTest extends TestCase
{
    public function test_status_reports_the_default_switches(): void
    {
        $this->getJson('/api/v1/status')
            ->assertOk()
            ->assertJsonPath('data.maintenance_mode', false)
            ->assertJsonPath('data.signup_enabled', true)
            ->assertJsonPath('data.waitlist_enabled', true);
    }

    public function test_status_and_landing_stay_reachable_during_maintenance(): void
    {
        app(PlatformSettingsService::class)->update(User::factory()->create(), [
            'maintenance_mode' => true,
        ]);

        $this->getJson('/api/v1/status')
            ->assertOk()
            ->assertJsonPath('data.maintenance_mode', true);

        $this->getJson('/api/v1/landing')->assertOk();

        // Public writes are still refused, which is the point of the switch.
        $this->postJson('/api/v1/waitlist', ['email' => 'lead@example.com'])
            ->assertStatus(503)
            ->assertJsonPath('error.code', 'MAINTENANCE_MODE');
    }

    public function test_landing_returns_the_shipped_copy_by_default(): void
    {
        $this->getJson('/api/v1/landing')
            ->assertOk()
            ->assertJsonPath('data.hero.title', 'Sell every day, with or without internet.')
            ->assertJsonCount(3, 'data.features.items')
            ->assertJsonCount(3, 'data.pricing.plans')
            ->assertJsonCount(5, 'data.faq.items');
    }

    public function test_landing_merges_stored_overrides_over_the_defaults(): void
    {
        app(PlatformSettingsService::class)->update(User::factory()->create(), [
            'landing_content' => [
                'hero' => ['title' => 'Run your shop from anywhere.'],
                'faq' => ['items' => [['q' => 'Is it offline?', 'a' => 'Yes, fully.']]],
            ],
        ]);

        $this->getJson('/api/v1/landing')
            ->assertOk()
            // Overridden.
            ->assertJsonPath('data.hero.title', 'Run your shop from anywhere.')
            ->assertJsonCount(1, 'data.faq.items')
            // Untouched siblings keep their defaults.
            ->assertJsonPath('data.hero.primary_cta_label', 'Get Started Now')
            ->assertJsonCount(3, 'data.features.items');
    }

    public function test_landing_content_service_falls_back_when_the_setting_is_empty(): void
    {
        $content = app(LandingContentService::class)->all();

        $this->assertSame('Sell every day, with or without internet.', $content['hero']['title']);
        $this->assertCount(5, $content['trusted_by']);
    }
}
