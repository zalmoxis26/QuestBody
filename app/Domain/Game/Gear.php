<?php

namespace App\Domain\Game;

use App\Models\Item;
use App\Models\Player;
use Illuminate\Support\Facades\DB;

final class Gear
{
    public static function catalog(): array
    {
        return json_decode(file_get_contents(resource_path('js/game/gear.json')), true, 512, JSON_THROW_ON_ERROR);
    }

    public static function unlock(Player $player, int $level): void
    {
        $eligible = array_keys(array_filter(self::catalog(), fn ($gear) => $gear['level'] <= $level));
        if (! $eligible) {
            return;
        }
        $ids = Item::where('slot', 'wrist')->whereIn('code', $eligible)
            ->whereNotIn('id', $player->items()->select('item_id'))->pluck('id');
        $now = now();
        if ($ids->isNotEmpty()) {
            DB::table('player_items')->insertOrIgnore($ids->map(fn ($id) => [
                'player_id' => $player->id, 'item_id' => $id, 'acquired_at' => $now,
                'created_at' => $now, 'updated_at' => $now,
            ])->all());
        }
    }
}
