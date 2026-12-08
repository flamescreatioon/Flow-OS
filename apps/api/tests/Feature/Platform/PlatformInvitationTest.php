<?php

namespace Tests\Feature\Platform;

use App\Enums\PlatformRole;
use App\Models\PlatformAdminInvitation;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class PlatformInvitationTest extends TestCase
{
    private const TOKEN = 'test-invitation-token';

    private function invitation(array $overrides = []): PlatformAdminInvitation
    {
        $invitation = new PlatformAdminInvitation;
        $invitation->forceFill(array_merge([
            'email' => 'newadmin@flowos.ng',
            'role' => PlatformRole::Support,
            'token_hash' => hash('sha256', self::TOKEN),
            'invited_by_user_id' => null,
            'expires_at' => now()->addDays(7),
        ], $overrides))->save();

        return $invitation;
    }

    public function test_show_describes_a_pending_invitation(): void
    {
        $this->invitation();

        $this->getJson('/api/v1/platform-invitations/'.self::TOKEN)
            ->assertOk()
            ->assertJsonPath('data.email', 'newadmin@flowos.ng')
            ->assertJsonPath('data.role', 'support')
            ->assertJsonPath('data.account_exists', false);
    }

    public function test_show_reports_an_existing_account(): void
    {
        User::factory()->create(['email' => 'newadmin@flowos.ng']);
        $this->invitation();

        $this->getJson('/api/v1/platform-invitations/'.self::TOKEN)
            ->assertOk()
            ->assertJsonPath('data.account_exists', true);
    }

    public function test_unknown_token_is_not_found(): void
    {
        $this->getJson('/api/v1/platform-invitations/not-a-token')->assertNotFound();
    }

    public function test_accept_creates_the_account_and_the_grant(): void
    {
        $invitation = $this->invitation();

        $this->postJson('/api/v1/platform-invitations/'.self::TOKEN.'/accept', [
            'name' => 'New Admin',
            'password' => 'Correct-Horse-9!',
            'password_confirmation' => 'Correct-Horse-9!',
        ])->assertCreated();

        $user = User::query()->where('email', 'newadmin@flowos.ng')->firstOrFail();

        $this->assertSame('New Admin', $user->name);
        $this->assertNotNull($user->email_verified_at);
        $this->assertTrue(Hash::check('Correct-Horse-9!', $user->password));

        $this->assertDatabaseHas('platform_admins', [
            'user_id' => $user->id,
            'role' => 'support',
            'status' => 'active',
        ]);
        $this->assertDatabaseHas('platform_admin_invitations', [
            'id' => $invitation->id,
            'accepted_user_id' => $user->id,
        ]);
        $this->assertDatabaseHas('platform_audit_events', [
            'event_type' => 'platform.admin.invitation_accepted',
        ]);
    }

    public function test_accept_for_an_existing_account_keeps_its_credentials(): void
    {
        $user = User::factory()->create([
            'email' => 'newadmin@flowos.ng',
            'password' => 'Existing-Password-1!',
        ]);
        $this->invitation();

        $this->postJson('/api/v1/platform-invitations/'.self::TOKEN.'/accept')
            ->assertCreated();

        $this->assertTrue(Hash::check('Existing-Password-1!', $user->fresh()->password));
        $this->assertDatabaseHas('platform_admins', [
            'user_id' => $user->id,
            'status' => 'active',
        ]);
    }

    public function test_expired_invitation_is_rejected(): void
    {
        $this->invitation(['expires_at' => now()->subDay()]);

        $this->getJson('/api/v1/platform-invitations/'.self::TOKEN)->assertNotFound();

        $this->postJson('/api/v1/platform-invitations/'.self::TOKEN.'/accept', [
            'name' => 'New Admin',
            'password' => 'Correct-Horse-9!',
            'password_confirmation' => 'Correct-Horse-9!',
        ])->assertStatus(422);

        $this->assertDatabaseMissing('platform_admins', ['role' => 'support']);
    }

    public function test_invitation_cannot_be_accepted_twice(): void
    {
        $this->invitation(['accepted_at' => now()]);

        $this->postJson('/api/v1/platform-invitations/'.self::TOKEN.'/accept', [
            'name' => 'New Admin',
            'password' => 'Correct-Horse-9!',
            'password_confirmation' => 'Correct-Horse-9!',
        ])->assertStatus(422);
    }

    public function test_a_new_account_requires_a_name_and_password(): void
    {
        $this->invitation();

        $this->postJson('/api/v1/platform-invitations/'.self::TOKEN.'/accept', [])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'VALIDATION_ERROR');

        $this->assertDatabaseMissing('users', ['email' => 'newadmin@flowos.ng']);
    }
}
