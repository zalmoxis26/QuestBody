<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('player_activities', function (Blueprint $table) {
            $table->unsignedInteger('reps')->nullable();
            $table->decimal('load', 10, 2)->nullable();
            $table->string('unit', 2)->nullable();
            $table->dateTime('deleted_at')->nullable();
        });
        Schema::create('player_daily_exercises', function (Blueprint $table) {
            $table->id();
            $table->foreignId('player_id')->constrained()->cascadeOnDelete();
            $table->foreignId('exercise_id')->constrained()->restrictOnDelete();
            $table->date('local_date');
            $table->unique(['player_id', 'local_date', 'exercise_id'], 'daily_exercise_unique');
        });
        Schema::create('mission_set_corrections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workout_session_id')->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('set_id')->unique();
            $table->uuid('request_id');
            $table->json('original');
            $table->dateTime('deleted_at');
            $table->unique(['workout_session_id', 'request_id'], 'corrected_set_request_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('mission_set_corrections');
        Schema::dropIfExists('player_daily_exercises');
        Schema::table('player_activities', function (Blueprint $table) {
            $table->dropColumn(['reps', 'load', 'unit', 'deleted_at']);
        });
    }
};
