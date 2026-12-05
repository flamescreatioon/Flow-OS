<?php

namespace Tests\Feature\Waitlist;

use App\Models\WaitlistSubscription;
use Tests\TestCase;

class WaitlistSubscribeTest extends TestCase
{
    public function test_subscribe_creates_row_and_returns_201(): void
    {
        $response = $this->postJson('/api/v1/waitlist', ['email' => ' Ada@Example.NG ']);

        $response->assertCreated()->assertJsonPath('data.email', 'ada@example.ng');
        $this->assertDatabaseHas('waitlist_subscriptions', [
            'email' => 'ada@example.ng',
            'source' => 'landing',
        ]);
    }

    public function test_resubscribe_is_idempotent_and_returns_200(): void
    {
        $this->postJson('/api/v1/waitlist', ['email' => 'ada@example.ng'])->assertCreated();

        $response = $this->postJson('/api/v1/waitlist', ['email' => 'ADA@example.ng']);

        $response->assertOk()->assertJsonPath('data.email', 'ada@example.ng');
        $this->assertSame(1, WaitlistSubscription::where('email', 'ada@example.ng')->count());
    }

    public function test_invalid_email_is_rejected(): void
    {
        $this->postJson('/api/v1/waitlist', ['email' => 'not-an-email'])->assertUnprocessable();
        $this->postJson('/api/v1/waitlist', ['email' => ''])->assertUnprocessable();
        $this->postJson('/api/v1/waitlist', [])->assertUnprocessable();
        $this->assertSame(0, WaitlistSubscription::count());
    }

    public function test_no_auth_or_tenant_context_required(): void
    {
        // Guest request with no token and no organization headers succeeds.
        $response = $this->postJson('/api/v1/waitlist', ['email' => 'guest@example.ng']);

        $response->assertCreated();
        $row = WaitlistSubscription::where('email', 'guest@example.ng')->firstOrFail();
        $this->assertNotEmpty($row->id);
    }
}
