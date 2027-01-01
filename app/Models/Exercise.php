<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Exercise extends Model
{
    protected $fillable = ['code', 'name', 'instructions', 'equipment', 'muscle_group', 'image_key', 'image_alt', 'category', 'tips', 'alternative'];

    /** @return HasMany<MissionTemplate, $this> */
    public function templates(): HasMany
    {
        return $this->hasMany(MissionTemplate::class);
    }
}
