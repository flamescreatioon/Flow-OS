<?php

namespace App\Console\Commands;

use App\Enums\PlatformRole;
use App\Enums\UserStatus;
use App\Models\User;
use Illuminate\Console\Command;

/**
 * Bootstrap for platform administrators (ADR 0038). There is deliberately
 * no self-service path: granting the platform role requires server access.
 */
class PlatformAdminCommand extends Command
{
    protected $signature = 'flowos:platform-admin
                            {email : Email of an existing, active user}
                            {--revoke : Remove the platform role instead of granting it}';

    protected $description = 'Grant or revoke the platform administrator role for a user';

    public function handle(): int
    {
        $email = trim((string) $this->argument('email'));

        $user = User::where('email', $email)->first();

        if (! $user) {
            $this->error("No user found with email [{$email}].");

            return self::FAILURE;
        }

        if ($user->status !== UserStatus::Active) {
            $this->error("User [{$email}] is not active.");

            return self::FAILURE;
        }

        if ($this->option('revoke')) {
            if ($user->platform_role === null) {
                $this->info("User [{$email}] already has no platform role.");

                return self::SUCCESS;
            }

            $user->forceFill(['platform_role' => null])->save();
            $this->info("Platform role revoked for [{$email}].");

            return self::SUCCESS;
        }

        if ($user->platform_role === PlatformRole::PlatformAdmin) {
            $this->info("User [{$email}] is already a platform administrator.");

            return self::SUCCESS;
        }

        $user->forceFill(['platform_role' => PlatformRole::PlatformAdmin])->save();
        $this->info("User [{$email}] is now a platform administrator.");

        return self::SUCCESS;
    }
}
