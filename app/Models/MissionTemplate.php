<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class MissionTemplate extends Model
{
    protected $fillable = ['code', 'exercise_id', 'target_sets', 'xp_reward', 'strength_reward'];

    /** @return BelongsTo<Exercise, $this> */
    public function exercise(): BelongsTo
    {
        return $this->belongsTo(Exercise::class);
    }

    /** @return HasMany<PlayerMission, $this> */
    public function missions(): HasMany
    {
        return $this->hasMany(PlayerMission::class, 'template_id');
    }
}
