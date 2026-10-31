<?php

namespace App\Notifications;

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
            ->subject('Smart Bin daily summary: '.$this->summary['label'])
            ->greeting('Daily summary for '.$this->summary['label']);

        foreach ($this->lines() as $line) {
            $mail->line($line);
        }

        return $mail->action('Open the full summary', route('reports.daily', ['date' => $this->summary['date']]));
    }

    public function toTelegram(object $notifiable): string
    {
        return '<b>Smart Bin daily summary</b> · '.e($this->summary['label'])."\n\n"
            .implode("\n", array_map(fn ($line) => '• '.e($line), $this->lines()))
            ."\n\n<a href=\"".route('reports.daily', ['date' => $this->summary['date']]).'">Open the full summary</a>';
    }

    /**
     * @return list<string>
     */
    protected function lines(): array
    {
        $totals = $this->summary['totals'];
        $full = collect($this->summary['bins'])->where('reachedFull', true)->pluck('name');
        $smelly = collect($this->summary['bins'])->where('odourLevel', 'strong')->pluck('name');

        $lines = [];
        $lines[] = "Bins: {$totals['reporting']} of {$totals['bins']} reported, emptied {$totals['emptied']} time(s).";
        $lines[] = $full->isEmpty() ? 'No bin reached full.' : 'Reached full: '.$full->implode(', ').'.';

        if ($smelly->isNotEmpty()) {
            $lines[] = 'Strong odour: '.$smelly->implode(', ').'.';
        }

        $lines[] = count($this->summary['alerts']) === 0
            ? 'No alerts.'
            : count($this->summary['alerts']).' alert(s): '.implode('; ', array_map(fn ($a) => $a['title'], $this->summary['alerts'])).'.';

        return $lines;
    }
}
