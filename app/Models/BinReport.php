<?php

namespace App\Models;

use Database\Factories\BinReportFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

/**
 * A driver's report of a problem at a bin, usually with a photo. It stays an open alert until
 * an admin marks it resolved.
 */
#[Fillable(['bin_id', 'user_id', 'shift_id', 'kind', 'note', 'photo_path'])]
class BinReport extends Model
{
    /** @use HasFactory<BinReportFactory> */
    use HasFactory;

    public const KINDS = ['damaged', 'overflowing', 'blocked', 'other'];

    /**
     * Photos are private: served only to signed-in users through the app.
     */
    public const DISK = 'local';

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'resolved_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::deleting(fn (self $report) => $report->photo_path && Storage::disk(self::DISK)->delete($report->photo_path));
    }

    public function bin(): BelongsTo
    {
        return $this->belongsTo(Bin::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function resolvedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }

    /**
     * @param  Builder<self>  $query
     */
    public function scopeOpen(Builder $query): void
    {
        $query->whereNull('resolved_at');
    }

    /**
     * @return array<string, mixed>
     */
    public function present(): array
    {
        return [
            'id' => $this->id,
            'binId' => $this->bin_id,
            'kind' => $this->kind,
            'note' => $this->note,
            'photoUrl' => $this->photo_path ? route('reports.photo', $this) : null,
            'reporter' => $this->relationLoaded('user') ? $this->user?->name : null,
            'createdAt' => $this->created_at->toIso8601ZuluString(),
            'resolvedAt' => $this->resolved_at?->toIso8601ZuluString(),
        ];
    }
}
