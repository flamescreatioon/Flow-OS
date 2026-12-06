<?php

namespace App\Application\Platform;

use App\Enums\UserStatus;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * Platform-level account administration. These operations change account
 * state and revoke credentials; they never read or write tenant data.
 */
final class PlatformUserService
{
    public function suspend(User $actor, User $target): User
    {
        return $this->transition($actor, $target, UserStatus::Suspended, 'platform.user.suspended');
    }

    public function activate(User $actor, User $target): User
    {
        return $this->transition($actor, $target, UserStatus::Active, 'platform.user.activated');
    }

    public function disable(User $actor, User $target): User
    {
        return $this->transition($actor, $target, UserStatus::Disabled, 'platform.user.disabled');
    }

    /**
     * Revoke every API token and device for the account. Returns the number of
     * tokens removed.
     */
    public function revokeSessions(User $actor, User $target): int
    {
        return DB::transaction(function () use ($actor, $target) {
            $revoked = $this->revokeCredentials($target);

            app(PlatformAuditLogger::class)->record(
                $actor,
                'platform.user.sessions_revoked',
                'user',
                $target->getKey(),
                ['user_id' => $target->getKey(), 'tokens_revoked' => $revoked],
            );

            return $revoked;
        });
    }

    /**
     * Clear MFA enrollment so the account can re-enroll. Recovery codes and
     * pending challenges are discarded with the secret.
     */
    public function resetMfa(User $actor, User $target): User
    {
        return DB::transaction(function () use ($actor, $target) {
            $target->forceFill([
                'mfa_secret' => null,
                'mfa_pending_secret' => null,
                'mfa_recovery_codes' => null,
                'mfa_enrolled_at' => null,
                'mfa_last_used_counter' => null,
            ])->save();

            $target->mfaChallenges()->delete();

            app(PlatformAuditLogger::class)->record(
                $actor,
                'platform.user.mfa_reset',
                'user',
                $target->getKey(),
                ['user_id' => $target->getKey()],
            );

            return $target->fresh();
        });
    }

    private function transition(User $actor, User $target, UserStatus $status, string $eventType): User
    {
        if ($target->getKey() === $actor->getKey()) {
            throw new LogicException('You cannot change your own account status.');
        }

        return DB::transaction(function () use ($actor, $target, $status, $eventType) {
            $previous = $target->status;

            if ($previous === $status) {
                return $target;
            }

            $target->forceFill(['status' => $status])->save();

            if ($status !== UserStatus::Active) {
                $this->revokeCredentials($target);
            }

            app(PlatformAuditLogger::class)->record(
                $actor,
                $eventType,
                'user',
                $target->getKey(),
                ['user_id' => $target->getKey(), 'from' => $previous->value, 'to' => $status->value],
            );

            return $target->fresh();
        });
    }

    private function revokeCredentials(User $target): int
    {
        $tokens = $target->tokens()->delete();

        $target->devices()->whereNull('revoked_at')->update(['revoked_at' => now()]);

        return $tokens;
    }
}
