<?php

namespace Tests\Feature\Auth;

use App\Models\EmailOtpCode;
use App\Models\User;
use App\Notifications\EmailOtpNotification;
use App\Support\Otp\OtpManager;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EmailOtpTest extends TestCase
{
    public function test_code_is_emailed_and_verifies_the_address(): void
    {
        Notification::fake();
        $user = User::factory()->unverified()->create();
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/auth/email/otp')
            ->assertStatus(202)
            ->assertJsonPath('message', 'Verification code sent.');

        $code = $this->sentCode($user);

        $this->postJson('/api/v1/auth/email/otp/verify', ['code' => $code])
            ->assertOk()
            ->assertJsonPath('data.id', $user->id);

        $this->assertNotNull($user->fresh()->email_verified_at);
        $this->assertNotNull(EmailOtpCode::firstOrFail()->consumed_at);
    }

    public function test_code_is_single_use(): void
    {
        Notification::fake();
        $user = User::factory()->unverified()->create();
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/auth/email/otp')->assertStatus(202);
        $code = $this->sentCode($user);

        $this->postJson('/api/v1/auth/email/otp/verify', ['code' => $code])->assertOk();

        // Replaying the same code after verification is a no-op, not a second grant.
        $user->forceFill(['email_verified_at' => null])->save();
        $this->postJson('/api/v1/auth/email/otp/verify', ['code' => $code])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'OTP_CODE_INVALID');
    }

    public function test_wrong_code_counts_an_attempt_and_locks_after_the_bound(): void
    {
        Notification::fake();
        $user = User::factory()->unverified()->create();
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/auth/email/otp')->assertStatus(202);
        $code = $this->sentCode($user);
        $wrong = $code === '000000' ? '111111' : '000000';

        for ($i = 0; $i < OtpManager::MAX_ATTEMPTS; $i++) {
            $this->postJson('/api/v1/auth/email/otp/verify', ['code' => $wrong])
                ->assertStatus(422)
                ->assertJsonPath('error.code', 'OTP_CODE_INVALID');
        }

        $this->postJson('/api/v1/auth/email/otp/verify', ['code' => $code])
            ->assertStatus(423)
            ->assertJsonPath('error.code', 'OTP_LOCKED');

        $this->assertNull($user->fresh()->email_verified_at);
    }

    public function test_expired_code_is_rejected(): void
    {
        Notification::fake();
        $user = User::factory()->unverified()->create();
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/auth/email/otp')->assertStatus(202);
        $code = $this->sentCode($user);

        $this->travel(OtpManager::CODE_LIFETIME_MINUTES + 1)->minutes();

        $this->postJson('/api/v1/auth/email/otp/verify', ['code' => $code])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'OTP_CODE_EXPIRED');
    }

    public function test_resend_is_throttled_and_retires_the_previous_code(): void
    {
        Notification::fake();
        $user = User::factory()->unverified()->create();
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/auth/email/otp')->assertStatus(202);
        $first = $this->sentCode($user);

        $this->postJson('/api/v1/auth/email/otp')
            ->assertStatus(429)
            ->assertJsonPath('error.code', 'OTP_TOO_SOON');

        $this->travel(OtpManager::RESEND_COOLDOWN_SECONDS + 1)->seconds();

        $this->postJson('/api/v1/auth/email/otp')->assertStatus(202);
        $second = $this->sentCode($user);

        $this->postJson('/api/v1/auth/email/otp/verify', ['code' => $first])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'OTP_CODE_INVALID');

        $this->postJson('/api/v1/auth/email/otp/verify', ['code' => $second])->assertOk();
    }

    public function test_verified_account_cannot_request_a_code(): void
    {
        Notification::fake();
        $user = User::factory()->create();
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/auth/email/otp')
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'OTP_ALREADY_VERIFIED');

        Notification::assertNothingSent();
    }

    public function test_code_is_required_and_must_be_six_digits(): void
    {
        $user = User::factory()->unverified()->create();
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/auth/email/otp/verify', [])->assertStatus(422);
        $this->postJson('/api/v1/auth/email/otp/verify', ['code' => '12345'])->assertStatus(422);
    }

    public function test_guest_cannot_request_or_redeem_a_code(): void
    {
        $this->postJson('/api/v1/auth/email/otp')->assertUnauthorized();
        $this->postJson('/api/v1/auth/email/otp/verify', ['code' => '123456'])->assertUnauthorized();
    }

    private function sentCode(User $user): string
    {
        $code = null;

        Notification::assertSentTo($user, EmailOtpNotification::class, function (EmailOtpNotification $notification) use (&$code): bool {
            $code = (fn () => $this->code)->call($notification);

            return true;
        });

        return $code;
    }
}
