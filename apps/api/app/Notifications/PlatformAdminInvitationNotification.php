<?php

namespace App\Notifications;

use App\Models\PlatformAdminInvitation;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

final class PlatformAdminInvitationNotification extends Notification
{
    use Queueable;

    public function __construct(
        private readonly PlatformAdminInvitation $invitation,
        private readonly string $token,
    ) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $url = rtrim((string) config('app.frontend_url'), '/').'/accept-invitation/'.$this->token;

        return (new MailMessage)
            ->subject('You have been invited to administer '.config('app.name'))
            ->greeting('You have been invited to the platform team')
            ->line('You have been offered '.$this->invitation->role->label().' access to the '.config('app.name').' platform back office.')
            ->line('Accept the invitation to set up your account. This link expires '.$this->invitation->expires_at?->toDayDateTimeString().'.')
            ->action('Accept invitation', $url)
            ->line('If you were not expecting this invitation, you can safely ignore this email.');
    }
}
