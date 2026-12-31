<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WorkoutSession extends Model
{
    protected $fillable = ['started_at', 'ended_at'];

    protected function casts(): array
    {
        return [
            'started_at' => 'immutable_datetime',
            'ended_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<PlayerMission, $this> */
    public function playerMission(): BelongsTo
    {
        return $this->belongsTo(PlayerMission::class);
    }

    /** @return HasMany<ExerciseSet, $this> */
    public function sets(): HasMany
    {
        return $this->hasMany(ExerciseSet::class);
    }
}
