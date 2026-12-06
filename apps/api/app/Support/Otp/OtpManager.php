<?php

namespace App\Support\Otp;

use App\Models\EmailOtpCode;
use App\Models\User;
use App\Notifications\EmailOtpNotification;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Notification;

/**
 * Email one-time codes for account verification.
 *
 * Codes are six digits, valid for a short window, single-use, and stored only
 * as a hash. A code is bound to one account and one purpose, so a code issued
 * to verify an address cannot be replayed against another account.
 */
class OtpManager
{
    public const PURPOSE_EMAIL_VERIFICATION = 'email_verification';

    /**
     * Failed redemption attempts allowed before a code is burned.
     */
    public const MAX_ATTEMPTS = 5;

    public const CODE_LIFETIME_MINUTES = 10;

    /**
     * Minimum gap between two issued codes for the same account and purpose.
     */
    public const RESEND_COOLDOWN_SECONDS = 60;

    /**
     * Issue a code for the account and deliver it by email.
     *
     * @return array{expires_at: Carbon, resend_after: Carbon}
     */
    public function issue(User $user, string $purpose = self::PURPOSE_EMAIL_VERIFICATION): array
    {
        if ($purpose === self::PURPOSE_EMAIL_VERIFICATION && $user->hasVerifiedEmail()) {
            throw new OtpException(
                OtpException::CODE_ALREADY_VERIFIED,
                'This email address is already verified.'
            );
        }

        $this->assertNotThrottled($user, $purpose);

        // Any earlier code for the same purpose is retired, so only the most
        // recently delivered code can be redeemed.
        EmailOtpCode::query()
            ->where('user_id', $user->getKey())
            ->where('purpose', $purpose)
            ->whereNull('consumed_at')
            ->update(['consumed_at' => now()]);

        $code = $this->generateCode();

        $expiresAt = now()->addMinutes(self::CODE_LIFETIME_MINUTES);

        EmailOtpCode::create([
            'user_id' => $user->getKey(),
            'code_hash' => $this->hash($code),
            'purpose' => $purpose,
            'expires_at' => $expiresAt,
        ]);

        Notification::send($user, new EmailOtpNotification($code, $purpose, $expiresAt));

        return [
            'expires_at' => $expiresAt,
            'resend_after' => now()->addSeconds(self::RESEND_COOLDOWN_SECONDS),
        ];
    }

    /**
     * Redeem a code. On success the code is burned and the caller decides what
     * the redemption grants.
     */
    public function redeem(User $user, string $code, string $purpose = self::PURPOSE_EMAIL_VERIFICATION): void
    {
        $record = EmailOtpCode::query()
            ->where('user_id', $user->getKey())
            ->where('purpose', $purpose)
            ->whereNull('consumed_at')
            ->latest('created_at')
            ->first();

        if (! $record) {
            throw new OtpException(OtpException::CODE_INVALID, 'The verification code is not valid.');
        }

        if ($record->expires_at->isPast()) {
            throw new OtpException(OtpException::CODE_EXPIRED, 'The verification code has expired.');
        }

        if ($record->attempts >= self::MAX_ATTEMPTS) {
            throw new OtpException(OtpException::CODE_LOCKED, 'Too many incorrect attempts. Request a new code.');
        }

        if (! hash_equals($record->code_hash, $this->hash($this->normalize($code)))) {
            $record->forceFill(['attempts' => $record->attempts + 1])->save();

            throw new OtpException(OtpException::CODE_INVALID, 'The verification code is not valid.');
        }

        // Conditional update so two concurrent redemptions cannot both win.
        $consumed = EmailOtpCode::query()
            ->whereKey($record->getKey())
            ->whereNull('consumed_at')
            ->update(['consumed_at' => now()]);

        if ($consumed === 0) {
            throw new OtpException(OtpException::CODE_INVALID, 'The verification code is not valid.');
        }
    }

    private function assertNotThrottled(User $user, string $purpose): void
    {
        $lastIssuedAt = EmailOtpCode::query()
            ->where('user_id', $user->getKey())
            ->where('purpose', $purpose)
            ->latest('created_at')
            ->value('created_at');

        if ($lastIssuedAt !== null && Carbon::parse($lastIssuedAt)->addSeconds(self::RESEND_COOLDOWN_SECONDS)->isFuture()) {
            throw new OtpException(
                OtpException::CODE_TOO_SOON,
                'A code was sent recently. Please wait before requesting another.'
            );
        }
    }

    private function generateCode(): string
    {
        return str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    }

    private function normalize(string $code): string
    {
        return preg_replace('/\D/', '', $code) ?? '';
    }

    private function hash(string $code): string
    {
        return hash('sha256', $code);
    }
}
