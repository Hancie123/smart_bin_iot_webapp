<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['name', 'kind', 'plan_x', 'plan_y', 'plan_w', 'plan_h'])]
class Room extends Model
{
    public const KINDS = ['bedroom', 'bathroom', 'kitchen', 'living', 'hallway', 'other'];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'plan_x' => 'integer',
            'plan_y' => 'integer',
            'plan_w' => 'integer',
            'plan_h' => 'integer',
        ];
    }

    public function sensors(): HasMany
    {
        return $this->hasMany(Sensor::class);
    }
}
