<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class XpTransaction extends Model
{
    protected $fillable = ['xp_delta', 'strength_delta', 'awarded_at'];

    protected function casts(): array
    {
        return [
            'awarded_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<PlayerMission, $this> */
    public function playerMission(): BelongsTo
    {
        return $this->belongsTo(PlayerMission::class);
    }
}
