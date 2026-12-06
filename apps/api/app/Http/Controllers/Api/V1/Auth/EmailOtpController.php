<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Requests\Auth\VerifyEmailOtpRequest;
use App\Http\Resources\UserResource;
use App\Support\Otp\OtpException;
use App\Support\Otp\OtpManager;
use Illuminate\Auth\Events\Verified;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class EmailOtpController
{
    /**
     * Send a one-time code to the authenticated account's email address.
     */
    public function send(Request $request, OtpManager $otp): JsonResponse
    {
        try {
            $issued = $otp->issue($request->user());
        } catch (OtpException $exception) {
            return $this->failure($exception);
        }

        return response()->json([
            'message' => 'Verification code sent.',
            'data' => [
                'expires_at' => $issued['expires_at']->toISOString(),
                'resend_after' => $issued['resend_after']->toISOString(),
            ],
        ], 202);
    }

    /**
     * Redeem a one-time code and mark the account's email as verified.
     */
    public function verify(VerifyEmailOtpRequest $request, OtpManager $otp): JsonResponse
    {
        $user = $request->user();

        if ($user->hasVerifiedEmail()) {
            return response()->json(['data' => new UserResource($user)]);
        }

        try {
            $otp->redeem($user, $request->validated('code'));
        } catch (OtpException $exception) {
            return $this->failure($exception);
        }

        $user->markEmailAsVerified();
        event(new Verified($user));

        return response()->json(['data' => new UserResource($user->refresh())]);
    }

    private function failure(OtpException $exception): JsonResponse
    {
        $status = match ($exception->reason) {
            OtpException::CODE_ALREADY_VERIFIED => 409,
            OtpException::CODE_TOO_SOON => 429,
            OtpException::CODE_LOCKED => 423,
            default => 422,
        };

        return response()->json([
            'error' => ['code' => $exception->reason, 'message' => $exception->getMessage()],
        ], $status);
    }
}
