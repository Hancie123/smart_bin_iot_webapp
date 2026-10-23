<?php

namespace App\Notifications;

use App\Notifications\Channels\TelegramChannel;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class DailySummaryNotification extends Notification
{
    /**
     * @param  array<string, mixed>  $summary  from DailySummary::for()
     */
    public function __construct(public array $summary) {}

    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        return array_keys($notifiable->routes);
    }

    public function toMail(object $notifiable): MailMessage
    {
        $mail = (new MailMessage)
            ->subject('CareLink daily summary: '.$this->summary['label'])
            ->greeting('Daily summary for '.$this->summary['label']);

        foreach ($this->lines() as $line) {
            $mail->line($line);
        }

        return $mail->action('Open the full summary', route('reports.daily', ['date' => $this->summary['date']]));
    }

    public function toTelegram(object $notifiable): string
    {
        return '<b>CareLink daily summary</b> · '.e($this->summary['label'])."\n\n"
            .implode("\n", array_map(fn ($line) => '• '.e($line), $this->lines()))
            ."\n\n<a href=\"".route('reports.daily', ['date' => $this->summary['date']]).'">Open the full summary</a>';
    }

    /**
     * @return list<string>
     */
    protected function lines(): array
    {
        $activity = $this->summary['activity'];
        $night = $this->summary['night'];
        $env = $this->summary['environment'];

        $lines = [];
        $lines[] = 'Activity: '.$activity['total'].' activations'
            .($activity['typical'] !== null ? " (typical {$activity['typical']})" : '')
            .($activity['firstActive'] ? ", active {$activity['firstActive']}–{$activity['lastActive']}" : '').'.';

        if ($night['hasData']) {
            $lines[] = 'Night: '.($night['restMinutes'] !== null ? 'longest rest '.intdiv($night['restMinutes'], 60).'h '.($night['restMinutes'] % 60).'m, ' : '')
                ."{$night['getUps']} get-ups, {$night['bathroomVisits']} bathroom visits.";
        }

        if ($env['avg'] !== null) {
            $lines[] = "Temperature: {$env['min']}–{$env['max']}°C (average {$env['avg']}°C)"
                .($env['coldMinutesShare'] ? ", below threshold {$env['coldMinutesShare']}% of the time" : '').'.';
        }

        $lines[] = count($this->summary['alerts']) === 0
            ? 'No alerts.'
            : count($this->summary['alerts']).' alert(s): '.implode('; ', array_map(fn ($a) => $a['title'], $this->summary['alerts'])).'.';

        return $lines;
    }
}
