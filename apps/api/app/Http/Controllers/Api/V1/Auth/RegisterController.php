<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Application\Platform\PlatformSettingsService;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\JsonResponse;

class RegisterController
{
    public function __invoke(RegisterRequest $request): JsonResponse
    {
        abort_unless(
            app(PlatformSettingsService::class)->signupEnabled(),
            403,
            'Registration is currently closed.',
        );

        $user = User::create($request->validated());

        return (new UserResource($user))->response()->setStatusCode(201);
    }
}
