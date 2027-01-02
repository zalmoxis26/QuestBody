<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('players', function (Blueprint $table) {
            $table->json('weekly_routine')->nullable();
        });
        Schema::table('exercises', function (Blueprint $table) {
            $table->string('category', 20)->default('strength');
            $table->text('tips')->nullable();
            $table->string('alternative')->nullable();
        });
        Schema::create('player_activities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('player_id')->constrained()->cascadeOnDelete();
            $table->foreignId('exercise_id')->constrained()->restrictOnDelete();
            $table->uuid('request_id');
            $table->date('local_date');
            $table->string('category', 20);
            $table->unsignedSmallInteger('minutes');
            $table->dateTime('recorded_at');
            $table->unique(['player_id', 'request_id']);
            $table->index(['player_id', 'local_date']);
        });
        Schema::create('player_badges', function (Blueprint $table) {
            $table->id();
            $table->foreignId('player_id')->constrained()->cascadeOnDelete();
            $table->string('code');
            $table->dateTime('earned_at');
            $table->unique(['player_id', 'code']);
        });

        // Existing characters also receive the registration milestone.
        DB::table('avatars')->orderBy('id')->chunkById(500, function ($avatars): void {
            DB::table('player_badges')->insert($avatars->map(fn ($avatar) => [
                'player_id' => $avatar->player_id,
                'code' => 'first_avatar',
                'earned_at' => $avatar->created_at ?? now(),
            ])->all());
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('player_badges');
        Schema::dropIfExists('player_activities');
        Schema::table('exercises', function (Blueprint $table) {
            $table->dropColumn(['category', 'tips', 'alternative']);
        });
        Schema::table('players', function (Blueprint $table) {
            $table->dropColumn('weekly_routine');
        });
    }
};
