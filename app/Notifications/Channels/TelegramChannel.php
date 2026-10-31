<?php

namespace App\Notifications\Channels;

use App\Support\Settings;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\Http;

/**
 * Sends a notification's toTelegram() text through the bot configured in Settings, to one chat
 * or to each of a list (the main chat plus a zone team's).
 */
class TelegramChannel
{
    public function send(object $notifiable, Notification $notification): void
    {
        $chatIds = array_filter((array) $notifiable->routeNotificationFor(self::class, $notification), 'filled');
        $token = Settings::get('telegram_bot_token');

        if ($chatIds === [] || blank($token)) {
            return;
        }

        $text = $notification->toTelegram($notifiable);

        foreach ($chatIds as $chatId) {
            Http::timeout(10)
                ->post("https://api.telegram.org/bot{$token}/sendMessage", [
                    'chat_id' => $chatId,
                    'text' => $text,
                    'parse_mode' => 'HTML',
                    'disable_web_page_preview' => true,
                ])
                ->throw();
        }
    }
}
