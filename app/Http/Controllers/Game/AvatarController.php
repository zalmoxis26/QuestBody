<?php

namespace App\Http\Controllers\Game;

use App\Domain\Game\TrainingProgress;
use App\Http\Controllers\Controller;
use App\Http\Requests\Game\SaveAvatarRequest;
use App\Models\Avatar;
use App\Models\Item;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AvatarController extends Controller
{
    public function update(SaveAvatarRequest $request): JsonResponse
    {
        $avatar = DB::transaction(function () use ($request): Avatar {
            $user = User::query()->lockForUpdate()->findOrFail($request->user()->id);
            $player = $user->player()->lockForUpdate()->first();
            abort_unless($player, 409, 'Primero guarda tu perfil.');

            // Only appearance keys are writable here. Equipment has its own action.
            $avatar = $player->avatar()->updateOrCreate([], $request->validated());
            TrainingProgress::awardAvatar($player);

            return $avatar;
        });

        return response()->json([
            'avatar' => $avatar->appearance(),
            'next_step' => 'today',
        ]);
    }

    public function equipWrist(Request $request): JsonResponse
    {
        $data = $request->validate(['item_code' => ['present', 'nullable', 'string', 'max:100']]);
        abort_if(array_diff(array_keys($request->all()), array_keys($data)) !== [], 422, 'Campos no permitidos.');

        $avatar = DB::transaction(function () use ($request, $data): Avatar {
            $player = $request->user()->player()->lockForUpdate()->first();
            abort_unless($player, 409, 'Primero guarda tu perfil.');
            $avatar = $player->avatar()->lockForUpdate()->first();
            abort_unless($avatar, 409, 'Primero crea tu avatar.');

            $itemId = null;
            if ($data['item_code'] !== null) {
                if (isset(\App\Domain\Game\Gear::catalog()[$data['item_code']])) {
                    \App\Domain\Game\Gear::unlock($player, TrainingProgress::stats($player)['level']);
                }
                $item = Item::where('code', $data['item_code'])->where('slot', 'wrist')->first();
                abort_unless($item && $player->items()->where('item_id', $item->id)->exists(), 403, 'No tienes este accesorio.');
                $itemId = $item->id;
            }

            $avatar->forceFill(['wrist_item_id' => $itemId])->save();

            return $avatar;
        });

        return response()->json(['avatar' => $avatar->appearance()]);
    }
}
