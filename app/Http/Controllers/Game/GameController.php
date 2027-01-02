<?php

namespace App\Http\Controllers\Game;

use App\Domain\Game\AvatarCatalog;
use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class GameController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $player = $request->user()->player()->with('avatar.wristItem')->first();

        return Inertia::render('game/index', [
            'step' => ! $player ? 'profile' : (! $player->avatar ? 'avatar' : 'today'),
            'profile' => $player?->only(['alias', 'goal', 'timezone', 'unit']),
            'avatar' => $player?->avatar?->appearance(),
            'avatarCatalog' => AvatarCatalog::options(),
        ]);
    }
}
