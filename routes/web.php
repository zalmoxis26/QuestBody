<?php

use App\Http\Controllers\Game\AvatarController;
use App\Http\Controllers\Game\GameController;
use App\Http\Controllers\Game\MissionController;
use App\Http\Controllers\Game\ProfileController;
use App\Http\Controllers\Game\TrainingController;
use Illuminate\Support\Facades\Route;

Route::inertia('/', 'welcome')->name('home');

Route::middleware(['auth'])->group(function () {
    Route::get('/jugar', GameController::class)->name('game');
    Route::get('/dashboard', GameController::class)->name('dashboard');
    Route::put('/juego/perfil', [ProfileController::class, 'update'])->name('game.profile.update');
    Route::put('/juego/avatar', [AvatarController::class, 'update'])->name('game.avatar.update');
    Route::put('/juego/avatar/munecas', [AvatarController::class, 'equipWrist'])->name('game.avatar.wrist');
    Route::get('/juego/progreso', [MissionController::class, 'progressPage'])->name('game.progress');
    Route::get('/juego/rutina', [TrainingController::class, 'index'])->name('game.training.index');
    Route::put('/juego/rutina', [TrainingController::class, 'update'])->name('game.training.update');
    Route::put('/juego/entrenamiento/hoy', [TrainingController::class, 'saveToday'])->name('game.training.today');
    Route::delete('/juego/actividades/{activity}', [TrainingController::class, 'removeActivity'])->whereNumber('activity')->name('game.training.remove');
    Route::post('/juego/actividades', [TrainingController::class, 'activity'])->name('game.training.activity');
    Route::get('/juego/hoy', [MissionController::class, 'today'])->name('game.today');
    Route::post('/juego/misiones/hoy', [MissionController::class, 'assign'])->name('game.mission.assign');
    Route::post('/juego/misiones/{mission}/sesion', [MissionController::class, 'session'])->whereNumber('mission')->name('game.mission.session');
    Route::delete('/juego/sesiones/{session}/series/{set}', [MissionController::class, 'removeSet'])->whereNumber(['session', 'set'])->name('game.session.remove');
    Route::post('/juego/sesiones/{session}/series', [MissionController::class, 'record'])->whereNumber('session')->name('game.session.record');
});

require __DIR__.'/settings.php';
