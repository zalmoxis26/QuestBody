<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Player extends Model
{
    protected $fillable = ['alias', 'goal', 'timezone', 'unit'];

    protected function casts(): array
    {
        return ['weekly_routine' => 'array', 'game_style' => 'array', 'notice_reads' => 'array', 'medal_peaks' => 'array'];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return HasOne<Avatar, $this> */
    public function avatar(): HasOne
    {
        return $this->hasOne(Avatar::class);
    }

    /** @return HasMany<PlayerMission, $this> */
    public function missions(): HasMany
    {
        return $this->hasMany(PlayerMission::class);
    }

    /** @return HasMany<PlayerAchievement, $this> */
    public function achievements(): HasMany
    {
        return $this->hasMany(PlayerAchievement::class);
    }

    /** @return HasMany<PlayerItem, $this> */
    public function items(): HasMany
    {
        return $this->hasMany(PlayerItem::class);
    }
}
