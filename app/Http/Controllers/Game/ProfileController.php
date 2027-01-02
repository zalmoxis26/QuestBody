<?php

namespace App\Http\Controllers\Game;

use App\Domain\Game\LocalDay;
use App\Http\Controllers\Controller;
use App\Http\Requests\Game\SaveProfileRequest;
use App\Models\Player;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ProfileController extends Controller
{
    public function update(SaveProfileRequest $request): JsonResponse
    {
        $data = $request->validated();

        $player = DB::transaction(function () use ($request, $data): Player {
            $user = User::query()->lockForUpdate()->findOrFail($request->user()->id);
            $existing = $user->player()->lockForUpdate()->first();

            if ($existing && $existing->timezone !== $data['timezone'] && $existing->missions()->exists()) {
                throw ValidationException::withMessages([
                    'timezone' => 'No puedes cambiar tu zona horaria después de recibir una misión.',
                ]);
            }

            return $user->player()->updateOrCreate([], $data);
        });

        $day = LocalDay::at($player->timezone);

        return response()->json([
            'profile' => $player->only(['alias', 'goal', 'timezone', 'unit']),
            'next_step' => $player->avatar()->exists() ? 'today' : 'avatar',
            'local_date' => $day->date,
            'expires_at' => $day->expiresAt->toIso8601String(),
        ]);
    }
}
