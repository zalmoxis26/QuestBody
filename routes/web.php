<?php

use App\Http\Controllers\Game\GameController;
use App\Http\Controllers\Game\ProfileController;
use Illuminate\Support\Facades\Route;

Route::inertia('/', 'welcome')->name('home');

Route::middleware(['auth'])->group(function () {
    Route::get('/jugar', GameController::class)->name('game');
    Route::get('/dashboard', GameController::class)->name('dashboard');
    Route::put('/juego/perfil', [ProfileController::class, 'update'])->name('game.profile.update');
});

require __DIR__.'/settings.php';
