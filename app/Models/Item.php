<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Item extends Model
{
    protected $fillable = ['code', 'name', 'slot', 'asset_key'];

    /** @return HasMany<PlayerItem, $this> */
    public function owners(): HasMany
    {
        return $this->hasMany(PlayerItem::class);
    }
}
