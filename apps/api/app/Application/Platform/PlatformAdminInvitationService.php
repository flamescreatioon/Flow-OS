<?php

namespace App\Application\Platform;

use App\Enums\PlatformRole;
use App\Enums\UserStatus;
use App\Models\PlatformAdminInvitation;
use App\Models\User;
use App\Notifications\PlatformAdminInvitationNotification;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use LogicException;

/**
 * Invites an email address to the platform back office. The account is created
 * on acceptance, so an operator can grant access to someone who has never
 * signed up. Only the token hash is persisted.
 */
final class PlatformAdminInvitationService
{
    private const TTL_DAYS = 7;

    public function invite(User $actor, string $email, PlatformRole $role, ?string $notes = null): PlatformAdminInvitation
    {
        $email = Str::lower(trim($email));

        return DB::transaction(function () use ($actor, $email, $role, $notes) {
            // A fresh invite supersedes any outstanding one for the address.
            PlatformAdminInvitation::query()
                ->where('email', $email)
                ->whereNull('accepted_at')
                ->delete();

            $token = Str::random(64);

            $invitation = new PlatformAdminInvitation;
            $invitation->forceFill([
                'email' => $email,
                'role' => $role,
                'token_hash' => $this->hash($token),
                'invited_by_user_id' => $actor->getKey(),
                'expires_at' => now()->addDays(self::TTL_DAYS),
                'notes' => $notes,
            ])->save();

            Notification::route('mail', $email)
                ->notify(new PlatformAdminInvitationNotification($invitation, $token));

            app(PlatformAuditLogger::class)->record(
                $actor,
                'platform.admin.invited',
                'platform_admin_invitation',
                $invitation->getKey(),
                ['email' => $email, 'role' => $role->value],
            );

            return $invitation;
        });
    }

    /**
     * Resolve a raw token to a pending invitation, or fail with a message that
     * is safe to show the recipient.
     */
    public function findPending(string $token): PlatformAdminInvitation
    {
        $invitation = PlatformAdminInvitation::query()
            ->where('token_hash', $this->hash($token))
            ->first();

        if ($invitation === null) {
            throw new LogicException('This invitation link is not valid.');
        }

        if ($invitation->isAccepted()) {
            throw new LogicException('This invitation has already been accepted.');
        }

        if ($invitation->isExpired()) {
            throw new LogicException('This invitation has expired. Ask a super admin to send a new one.');
        }

        return $invitation;
    }

    /**
     * Accept an invitation: create the account when the address is new, then
     * write the platform grant. Returns the account that now holds access.
     *
     * @param  array{name?: string|null, password?: string|null}  $data
     */
    public function accept(string $token, array $data): User
    {
        $invitation = $this->findPending($token);

        return DB::transaction(function () use ($invitation, $data) {
            $user = User::query()->where('email', $invitation->email)->first();

            if ($user === null) {
                $name = trim((string) ($data['name'] ?? ''));
                $password = (string) ($data['password'] ?? '');

                if ($name === '' || $password === '') {
                    throw new LogicException('A name and password are required to set up your account.');
                }

                $user = User::create([
                    'name' => $name,
                    'email' => $invitation->email,
                    'password' => $password,
                ]);

                // The invitation link was delivered to this address, which is
                // the same proof of ownership the email-verification flow uses.
                $user->forceFill([
                    'email_verified_at' => now(),
                    'status' => UserStatus::Active,
                ])->save();
            }

            app(PlatformAdminService::class)->grant(
                $invitation->invitedBy,
                $user,
                $invitation->role,
                $invitation->notes,
            );

            $invitation->forceFill([
                'accepted_at' => now(),
                'accepted_user_id' => $user->getKey(),
            ])->save();

            app(PlatformAuditLogger::class)->record(
                $user,
                'platform.admin.invitation_accepted',
                'platform_admin_invitation',
                $invitation->getKey(),
                ['user_id' => $user->getKey(), 'role' => $invitation->role->value],
            );

            return $user;
        });
    }

    private function hash(string $token): string
    {
        return hash('sha256', $token);
    }
}
