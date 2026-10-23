<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['name'])]
class Room extends Model
{
    public function sensors(): HasMany
    {
        return $this->hasMany(Sensor::class);
    }
}
