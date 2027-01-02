<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PlayerAchievement extends Model
{
    protected $fillable = ['achievement_id', 'player_mission_id', 'earned_at'];

    protected function casts(): array
    {
        return [
            'earned_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<Player, $this> */
    public function player(): BelongsTo
    {
        return $this->belongsTo(Player::class);
    }

    /** @return BelongsTo<Achievement, $this> */
    public function achievement(): BelongsTo
    {
        return $this->belongsTo(Achievement::class);
    }

    /** @return BelongsTo<PlayerMission, $this> */
    public function playerMission(): BelongsTo
    {
        return $this->belongsTo(PlayerMission::class);
    }
}
