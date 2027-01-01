<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('training_runs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('player_id')->constrained()->cascadeOnDelete();
            $table->uuid('request_id');
            $table->date('local_date');
            $table->dateTime('started_at');
            $table->dateTime('ended_at')->nullable();
            $table->unique(['player_id', 'request_id']);
            $table->index(['player_id', 'ended_at']);
        });
        foreach (['player_activities', 'exercise_sets'] as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->foreignId('training_run_id')->nullable()->constrained()->nullOnDelete();
                $table->string('kind', 16)->default('normal');
                $table->unsignedTinyInteger('rpe')->nullable();
                $table->unsignedTinyInteger('rir')->nullable();
            });
        }
        Schema::table('exercises', function (Blueprint $table) {
            $table->foreignId('owner_id')->nullable()->constrained('players')->nullOnDelete();
        });
        Schema::create('physique_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('player_id')->constrained()->cascadeOnDelete();
            $table->date('local_date');
            foreach (['weight_kg', 'arm', 'waist', 'chest', 'thigh', 'calf'] as $field) {
                $table->decimal($field, 6, 2)->nullable();
            }
            $table->longText('photo')->nullable();
            $table->unique(['player_id', 'local_date']);
        });
        Schema::create('routine_revisions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('player_id')->constrained()->cascadeOnDelete();
            $table->date('local_date');
            $table->json('active_days');
            $table->unique(['player_id', 'local_date']);
        });
        Schema::create('game_claims', function (Blueprint $table) {
            $table->id();
            $table->foreignId('player_id')->constrained()->cascadeOnDelete();
            $table->string('code', 60);
            $table->integer('coins');
            $table->dateTime('claimed_at');
            $table->unique(['player_id', 'code']);
        });
        Schema::table('players', function (Blueprint $table) {
            $table->json('game_style')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('players', fn (Blueprint $table) => $table->dropColumn('game_style'));
        Schema::dropIfExists('game_claims');
        Schema::dropIfExists('routine_revisions');
        Schema::dropIfExists('physique_entries');
        Schema::table('exercises', fn (Blueprint $table) => $table->dropConstrainedForeignId('owner_id'));
        foreach (['player_activities', 'exercise_sets'] as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->dropConstrainedForeignId('training_run_id');
                $table->dropColumn(['kind', 'rpe', 'rir']);
            });
        }
        Schema::dropIfExists('training_runs');
    }
};
