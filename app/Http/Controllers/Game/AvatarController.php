<?php

namespace App\Http\Controllers\Game;

use App\Http\Controllers\Controller;
use App\Http\Requests\Game\SaveAvatarRequest;
use App\Models\Avatar;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class AvatarController extends Controller
{
    public function update(SaveAvatarRequest $request): JsonResponse
    {
        $avatar = DB::transaction(function () use ($request): Avatar {
            $user = User::query()->lockForUpdate()->findOrFail($request->user()->id);
            $player = $user->player()->lockForUpdate()->first();
            abort_unless($player, 409, 'Primero guarda tu perfil.');

            // Only appearance keys are writable here. Equipment has its own future action.
            return $player->avatar()->updateOrCreate([], $request->validated());
        });

        return response()->json([
            'avatar' => $avatar->appearance(),
            'next_step' => 'today',
        ]);
    }
}
