<?php

namespace App\Console\Commands;

use App\Application\Platform\PlatformAdminService;
use App\Enums\PlatformRole;
use App\Models\User;
use Illuminate\Console\Command;
use LogicException;

/**
 * Bootstrap and manage platform grants from the server. This is the only way
 * to create the first super admin; the API cannot grant a role to a user who
 * is not already a platform admin.
 */
class GrantPlatformAdmin extends Command
{
    protected $signature = 'platform:grant
        {email : Email of an existing account}
        {--role=super_admin : super_admin or support}
        {--revoke : Revoke the grant instead of granting it}';

    protected $description = 'Grant or revoke platform administration for an existing account.';

    public function handle(PlatformAdminService $service): int
    {
        $user = User::query()->where('email', $this->argument('email'))->first();

        if ($user === null) {
            $this->error('No account exists with that email.');

            return self::FAILURE;
        }

        if ($this->option('revoke')) {
            $admin = $user->platformAdmin;

            if ($admin === null || ! $admin->isActive()) {
                $this->error('That account has no active platform grant.');

                return self::FAILURE;
            }

            try {
                $service->revoke(null, $admin);
            } catch (LogicException $exception) {
                $this->error($exception->getMessage());

                return self::FAILURE;
            }

            $this->info("Revoked platform access for {$user->email}.");

            return self::SUCCESS;
        }

        $role = PlatformRole::tryFrom((string) $this->option('role'));

        if ($role === null) {
            $this->error('Unknown role. Use super_admin or support.');

            return self::FAILURE;
        }

        try {
            $service->grant(null, $user, $role);
        } catch (LogicException $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $this->info("Granted {$role->value} platform access to {$user->email}.");

        return self::SUCCESS;
    }
}
