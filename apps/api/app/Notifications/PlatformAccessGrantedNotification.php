<?php

namespace App\Notifications;

use App\Enums\PlatformRole;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Sent when an existing account is granted platform authority. The account is
 * already usable, so this is a notification rather than an invitation.
 */
final class PlatformAccessGrantedNotification extends Notification
{
    use Queueable;

    public function __construct(private readonly PlatformRole $role) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $url = rtrim((string) config('app.frontend_url'), '/').'/admin';

        return (new MailMessage)
            ->subject('Your '.config('app.name').' platform access is ready')
            ->greeting('You now have platform access')
            ->line('Your account has been granted '.$this->role->label().' access to the '.config('app.name').' platform back office.')
            ->line('Sign in with your existing credentials to open it.')
            ->action('Open the back office', $url)
            ->line('If you were not expecting this, contact your platform super admin.');
    }
}
