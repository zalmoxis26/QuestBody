<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class PlayerMission extends Model
{
    protected $fillable = ['template_id', 'exercise_id', 'local_date', 'timezone', 'expires_at', 'target_sets', 'target_minutes', 'xp_reward', 'strength_reward', 'status', 'completed_at'];

    protected function casts(): array
    {
        return [
            'local_date' => 'immutable_date',
            'expires_at' => 'immutable_datetime',
            'completed_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<Player, $this> */
    public function player(): BelongsTo
    {
        return $this->belongsTo(Player::class);
    }

    /** @return BelongsTo<MissionTemplate, $this> */
    public function template(): BelongsTo
    {
        return $this->belongsTo(MissionTemplate::class, 'template_id');
    }

    /** @return BelongsTo<Exercise, $this> */
    public function exercise(): BelongsTo
    {
        return $this->belongsTo(Exercise::class);
    }

    /** @return HasOne<WorkoutSession, $this> */
    public function session(): HasOne
    {
        return $this->hasOne(WorkoutSession::class);
    }

    /** @return HasOne<XpTransaction, $this> */
    public function xpTransaction(): HasOne
    {
        return $this->hasOne(XpTransaction::class);
    }
}
