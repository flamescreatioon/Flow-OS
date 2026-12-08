<?php

namespace App\Http\Controllers\Api\V1\Platform;

use App\Application\Platform\PlatformAdminInvitationService;
use App\Http\Requests\Platform\AcceptPlatformInvitationRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use LogicException;

/**
 * Public endpoints for the emailed invitation link. They sit outside the
 * `platform` middleware group because the recipient has no session yet.
 */
class PlatformInvitationController
{
    public function show(string $token, PlatformAdminInvitationService $service): JsonResponse
    {
        try {
            $invitation = $service->findPending($token);
        } catch (LogicException $exception) {
            abort(404, $exception->getMessage());
        }

        return response()->json(['data' => [
            'email' => $invitation->email,
            'role' => $invitation->role->value,
            'role_label' => $invitation->role->label(),
            'expires_at' => $invitation->expires_at->toISOString(),
            'account_exists' => User::query()->where('email', $invitation->email)->exists(),
        ]]);
    }

    public function accept(AcceptPlatformInvitationRequest $request, string $token, PlatformAdminInvitationService $service): JsonResponse
    {
        try {
            $user = $service->accept($token, $request->validated());
        } catch (LogicException $exception) {
            abort(422, $exception->getMessage());
        }

        return (new UserResource($user))->response()->setStatusCode(201);
    }
}
