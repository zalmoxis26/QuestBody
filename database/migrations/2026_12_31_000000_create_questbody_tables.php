<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('players', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('alias', 30);
            $table->string('goal', 20);
            $table->string('timezone', 64);
            $table->string('unit', 2);
            $table->timestamps();
        });

        Schema::create('items', function (Blueprint $table) {
            $table->id();
            $table->string('code')->unique();
            $table->string('name');
            $table->string('slot', 32);
            $table->string('asset_key');
            $table->timestamps();
        });

        Schema::create('avatars', function (Blueprint $table) {
            $table->id();
            $table->foreignId('player_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('base_key');
            $table->string('skin_key');
            $table->string('shirt_key');
            $table->foreignId('wrist_item_id')->nullable()->constrained('items')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('exercises', function (Blueprint $table) {
            $table->id();
            $table->string('code')->unique();
            $table->string('name');
            $table->text('instructions');
            $table->string('equipment');
            $table->string('muscle_group');
            $table->string('image_key');
            $table->string('image_alt');
            $table->timestamps();
        });

        Schema::create('mission_templates', function (Blueprint $table) {
            $table->id();
            $table->string('code')->unique();
            $table->foreignId('exercise_id')->constrained()->restrictOnDelete();
            $table->unsignedSmallInteger('target_sets');
            $table->unsignedInteger('xp_reward');
            $table->unsignedInteger('strength_reward');
            $table->timestamps();
        });

        Schema::create('player_missions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('player_id')->constrained()->cascadeOnDelete();
            $table->foreignId('template_id')->constrained('mission_templates')->restrictOnDelete();
            $table->foreignId('exercise_id')->constrained()->restrictOnDelete();
            $table->date('local_date');
            $table->string('timezone', 64);
            $table->dateTime('expires_at');
            $table->unsignedSmallInteger('target_sets');
            $table->unsignedInteger('xp_reward');
            $table->unsignedInteger('strength_reward');
            $table->enum('status', ['available', 'in_progress', 'completed', 'expired'])->default('available');
            $table->dateTime('completed_at')->nullable();
            $table->timestamps();
            $table->unique(['player_id', 'local_date']);
            $table->index(['player_id', 'status', 'expires_at']);
        });

        Schema::create('workout_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('player_mission_id')->unique()->constrained()->cascadeOnDelete();
            $table->dateTime('started_at');
            $table->dateTime('ended_at')->nullable();
            $table->timestamps();
        });

        Schema::create('exercise_sets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('workout_session_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('position');
            $table->uuid('request_id');
            $table->unsignedInteger('reps');
            $table->decimal('load', 10, 2);
            $table->enum('unit', ['kg', 'lb']);
            $table->dateTime('recorded_at');
            $table->timestamps();
            $table->unique(['workout_session_id', 'position']);
            $table->unique(['workout_session_id', 'request_id']);
        });

        Schema::create('xp_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('player_mission_id')->unique()->constrained()->cascadeOnDelete();
            $table->integer('xp_delta');
            $table->integer('strength_delta');
            $table->dateTime('awarded_at');
            $table->timestamps();
        });

        Schema::create('achievements', function (Blueprint $table) {
            $table->id();
            $table->string('code')->unique();
            $table->string('name');
            $table->foreignId('item_id')->constrained()->restrictOnDelete();
            $table->timestamps();
        });

        Schema::create('player_achievements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('player_id')->constrained()->cascadeOnDelete();
            $table->foreignId('achievement_id')->constrained()->restrictOnDelete();
            $table->foreignId('player_mission_id')->constrained()->cascadeOnDelete();
            $table->dateTime('earned_at');
            $table->timestamps();
            $table->unique(['player_id', 'achievement_id']);
        });

        Schema::create('player_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('player_id')->constrained()->cascadeOnDelete();
            $table->foreignId('item_id')->constrained()->restrictOnDelete();
            $table->dateTime('acquired_at');
            $table->timestamps();
            $table->unique(['player_id', 'item_id']);
        });

        // Keep positive mission targets consistent across MySQL and SQLite tests.
        foreach (['mission_templates', 'player_missions'] as $name) {
            if (DB::getDriverName() === 'mysql') {
                DB::statement("ALTER TABLE {$name} ADD CONSTRAINT {$name}_positive_target CHECK (target_sets > 0)");
            } elseif (DB::getDriverName() === 'sqlite') {
                foreach (['INSERT', 'UPDATE'] as $event) {
                    DB::unprepared("CREATE TRIGGER {$name}_positive_".strtolower($event)." BEFORE {$event} ON {$name} WHEN NEW.target_sets < 1 BEGIN SELECT RAISE(ABORT, 'target_sets must be positive'); END");
                }
            }
        }
    }

    public function down(): void
    {
        foreach ([
            'player_items', 'player_achievements', 'achievements', 'xp_transactions',
            'exercise_sets', 'workout_sessions', 'player_missions', 'mission_templates',
            'exercises', 'avatars', 'items', 'players',
        ] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
