<?php

namespace App\Notifications;

use App\Support\Otp\OtpManager;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Carbon;

final class EmailOtpNotification extends Notification
{
    use Queueable;

    public function __construct(
        private readonly string $code,
        private readonly string $purpose,
        private readonly Carbon $expiresAt,
    ) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Your FlowOS verification code')
            ->greeting('Your verification code')
            ->line('Enter this code to verify your email address:')
            ->line('**'.$this->code.'**')
            ->line('The code expires in '.OtpManager::CODE_LIFETIME_MINUTES.' minutes and can be used once.')
            ->line('If you did not request this code, you can safely ignore this email.');
    }
}
