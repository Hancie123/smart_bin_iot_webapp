<?php

namespace App\Notifications;

use App\Models\Alert;
use App\Notifications\Channels\TelegramChannel;
use App\Support\Settings;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\Notification as Notifier;

class AlertRaisedNotification extends Notification
{
    public function __construct(public Alert $alert) {}

    /**
     * Send to the configured email recipients and Telegram chat. Returns false when no
     * channel is configured.
     */
    public static function send(Alert $alert): bool
    {
        $routes = self::routes();

        if ($routes === []) {
            return false;
        }

        Notifier::routes($routes)->notifyNow(new self($alert));

        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public static function routes(): array
    {
        $routes = [];

        if ($emails = array_filter((array) Settings::get('notify_emails'))) {
            $routes['mail'] = $emails;
        }

        if (filled(Settings::get('telegram_chat_id')) && filled(Settings::get('telegram_bot_token'))) {
            $routes[TelegramChannel::class] = Settings::get('telegram_chat_id');
        }

        return $routes;
    }

    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        return array_keys($notifiable->routes);
    }

    public function toMail(object $notifiable): MailMessage
    {
        $message = (new MailMessage)
            ->subject('['.ucfirst($this->alert->severity).'] '.$this->alert->title)
            ->greeting($this->alert->title)
            ->line($this->alert->message)
            ->action('Open Smart Bin alerts', route('alerts.index'))
            ->line('Raised '.$this->alert->triggered_at->setTimezone(Settings::timezone())->format('j M Y, H:i').'.');

        return $this->alert->severity === Alert::SEVERITY_CRITICAL ? $message->error() : $message;
    }

    public function toTelegram(object $notifiable): string
    {
        $icon = match ($this->alert->severity) {
            Alert::SEVERITY_CRITICAL => '🔴',
            Alert::SEVERITY_WARNING => '🟠',
            default => 'ℹ️',
        };

        return sprintf(
            "%s <b>%s</b>\n%s\n\n<a href=\"%s\">Open Smart Bin</a>",
            $icon,
            e($this->alert->title),
            e($this->alert->message),
            route('alerts.index'),
        );
    }
}
