<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Exercise extends Model
{
    protected $fillable = ['code', 'name', 'instructions', 'equipment', 'muscle_group', 'image_key', 'image_alt', 'category', 'tips', 'alternative'];

    public function scopeVisibleTo(Builder $query, Player $player): Builder
    {
        // Private codes stay hidden even when the owner's account is removed.
        return $query->where(fn ($q) => $q->where('owner_id', $player->id)
            ->orWhere(fn ($q) => $q->whereNull('owner_id')->where('code', 'not like', 'mine-%')));
    }

    /** @return HasMany<MissionTemplate, $this> */
    public function templates(): HasMany
    {
        return $this->hasMany(MissionTemplate::class);
    }
}
