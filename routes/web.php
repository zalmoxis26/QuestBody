<?php

use App\Http\Controllers\Game\AvatarController;
use App\Http\Controllers\Game\GameController;
use App\Http\Controllers\Game\JournalController;
use App\Http\Controllers\Game\MissionController;
use App\Http\Controllers\Game\ProfileController;
use App\Http\Controllers\Game\TrainingController;
use Illuminate\Support\Facades\Route;

Route::inertia('/', 'welcome')->name('home');

Route::middleware(['auth'])->group(function () {
    Route::get('/juego/panel', [JournalController::class, 'index'])->name('game.panel');
    Route::post('/juego/medallas/celebrar', [JournalController::class, 'celebrate'])->name('game.medals.celebrate');
    Route::post('/juego/avisos/bienvenida', [JournalController::class, 'welcome'])->name('game.inbox.welcome');
    Route::put('/juego/avisos', [JournalController::class, 'notifications'])->name('game.inbox.update');
    Route::post('/juego/entrenamientos', [JournalController::class, 'start'])->name('game.run.start');
    Route::put('/juego/entrenamientos/{run}/control', [JournalController::class, 'controls'])->whereNumber('run')->name('game.run.control');
    Route::post('/juego/entrenamientos/{run}/fin', [JournalController::class, 'finish'])->whereNumber('run')->name('game.run.finish');
    Route::get('/juego/gimnasio/ejercicios/{code}/historial', [TrainingController::class, 'exerciseHistory'])->name('game.gym.history');
    Route::post('/juego/ejercicios', [TrainingController::class, 'createExercise'])->name('game.training.create');
    Route::put('/juego/actividades/{activity}', [TrainingController::class, 'editActivity'])->whereNumber('activity')->name('game.training.edit');
    Route::put('/juego/sesiones/{session}/series/{set}', [MissionController::class, 'editSet'])->whereNumber(['session', 'set'])->name('game.session.edit');
    Route::put('/juego/medidas', [JournalController::class, 'body'])->name('game.body.save');
    Route::get('/juego/medidas/{entry}/foto', [JournalController::class, 'photo'])->whereNumber('entry')->name('game.body.photo');
    Route::delete('/juego/medidas/{entry}', [JournalController::class, 'deleteBody'])->whereNumber('entry')->name('game.body.delete');
    Route::post('/juego/aventura', [JournalController::class, 'adventure'])->name('game.adventure');
    Route::get('/jugar', GameController::class)->name('game');
    Route::get('/dashboard', GameController::class)->name('dashboard');
    Route::put('/juego/perfil', [ProfileController::class, 'update'])->name('game.profile.update');
    Route::put('/juego/avatar', [AvatarController::class, 'update'])->name('game.avatar.update');
    Route::put('/juego/avatar/munecas', [AvatarController::class, 'equipWrist'])->name('game.avatar.wrist');
    Route::get('/juego/progreso', [MissionController::class, 'progressPage'])->name('game.progress');
    Route::get('/juego/rutina/calendario', [TrainingController::class, 'calendar'])->name('game.training.calendar');
    Route::put('/juego/rutina/fecha', [TrainingController::class, 'saveDate'])->name('game.training.date');
    Route::get('/juego/rutina', [TrainingController::class, 'index'])->name('game.training.index');
    Route::put('/juego/rutina', [TrainingController::class, 'update'])->name('game.training.update');
    Route::put('/juego/entrenamiento/hoy', [TrainingController::class, 'saveToday'])->name('game.training.today');
    Route::delete('/juego/actividades/{activity}', [TrainingController::class, 'removeActivity'])->whereNumber('activity')->name('game.training.remove');
    Route::post('/juego/actividades', [TrainingController::class, 'activity'])->name('game.training.activity');
    Route::get('/juego/hoy', [MissionController::class, 'today'])->name('game.today');
    Route::post('/juego/misiones/hoy', [MissionController::class, 'assign'])->name('game.mission.assign');
    Route::put('/juego/misiones/hoy/orden', [MissionController::class, 'reorder'])->name('game.mission.order');
    Route::post('/juego/misiones/{mission}/sesion', [MissionController::class, 'session'])->whereNumber('mission')->name('game.mission.session');
    Route::delete('/juego/sesiones/{session}/series/{set}', [MissionController::class, 'removeSet'])->whereNumber(['session', 'set'])->name('game.session.remove');
    Route::post('/juego/sesiones/{session}/series', [MissionController::class, 'record'])->whereNumber('session')->name('game.session.record');
});

require __DIR__.'/settings.php';
