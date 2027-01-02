<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Avatar extends Model
{
    protected $fillable = ['base_key', 'skin_key', 'shirt_key'];

    public function appearance(): array
    {
        return [
            ...$this->only(['base_key', 'skin_key', 'shirt_key']),
            'wrist_item_code' => $this->wristItem?->code,
        ];
    }

    /** @return BelongsTo<Player, $this> */
    public function player(): BelongsTo
    {
        return $this->belongsTo(Player::class);
    }

    /** @return BelongsTo<Item, $this> */
    public function wristItem(): BelongsTo
    {
        return $this->belongsTo(Item::class, 'wrist_item_id');
    }
}
