<?php

namespace App\Support\Otp;

use RuntimeException;

/**
 * Raised when an email one-time code cannot be issued or redeemed. The reason
 * is a stable machine-readable code so that the HTTP layer does not have to
 * interpret an error message.
 */
class OtpException extends RuntimeException
{
    public const CODE_INVALID = 'OTP_CODE_INVALID';

    public const CODE_EXPIRED = 'OTP_CODE_EXPIRED';

    public const CODE_LOCKED = 'OTP_LOCKED';

    public const CODE_ALREADY_VERIFIED = 'OTP_ALREADY_VERIFIED';

    public const CODE_TOO_SOON = 'OTP_TOO_SOON';

    public function __construct(public readonly string $reason, string $message)
    {
        parent::__construct($message);
    }
}
