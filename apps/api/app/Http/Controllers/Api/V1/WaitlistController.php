<?php

namespace App\Http\Controllers\Api\V1;

use App\Application\Platform\PlatformSettingsService;
use App\Http\Requests\WaitlistSubscribeRequest;
use App\Models\WaitlistSubscription;
use Illuminate\Http\JsonResponse;

class WaitlistController
{
    /**
     * Public newsletter/waitlist signup. No auth, no tenant scope.
     * Idempotent on email: resubscribes return 200 with the existing row.
     */
    public function store(WaitlistSubscribeRequest $request): JsonResponse
    {
        abort_unless(
            app(PlatformSettingsService::class)->waitlistEnabled(),
            403,
            'The waitlist is currently closed.',
        );

        $email = mb_strtolower(trim($request->validated()['email']));
        $source = $request->validated()['source'] ?? 'landing';

        $existing = WaitlistSubscription::where('email', $email)->first();
        if ($existing !== null) {
            return response()->json([
                'data' => [
                    'id' => $existing->id,
                    'email' => $existing->email,
                    'subscribed' => true,
                ],
            ]);
        }

        $subscription = WaitlistSubscription::create([
            'email' => $email,
            'source' => $source,
        ]);

        return response()->json([
            'data' => [
                'id' => $subscription->id,
                'email' => $subscription->email,
                'subscribed' => true,
            ],
        ], 201);
    }
}
