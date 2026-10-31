<?php

namespace App\Notifications\Channels;

use App\Support\Settings;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Throwable;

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
            try {
                Http::timeout(10)
                    ->post("https://api.telegram.org/bot{$token}/sendMessage", [
                        'chat_id' => $chatId,
                        'text' => $text,
                        'parse_mode' => 'HTML',
                        'disable_web_page_preview' => true,
                    ])
                    ->throw();
            } catch (Throwable $e) {
                // The token is part of the URL, which connection errors quote. The original is not
                // chained, since logging it would print the token anyway.
                throw new RuntimeException('Telegram: '.self::redact($e->getMessage(), $token));
            }
        }
    }

    public static function redact(string $message, string $token): string
    {
        return str_replace([$token, rawurlencode($token)], '[bot token]', $message);
    }
}
