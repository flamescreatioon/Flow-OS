<?php

namespace Database\Factories;

use App\Models\WaitlistSubscription;
use Illuminate\Database\Eloquent\Factories\Factory;
use Ramsey\Uuid\Uuid;

/**
 * @extends Factory<WaitlistSubscription>
 */
class WaitlistSubscriptionFactory extends Factory
{
    protected $model = WaitlistSubscription::class;

    public function definition(): array
    {
        return [
            'id' => Uuid::uuid7()->toString(),
            'email' => fake()->unique()->safeEmail(),
            'source' => 'landing',
        ];
    }
}
