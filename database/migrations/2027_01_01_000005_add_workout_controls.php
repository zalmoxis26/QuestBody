<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('training_runs', function (Blueprint $table) {
            $table->string('focus_code', 100)->nullable();
            $table->string('focus_source', 10)->nullable();
            $table->unsignedInteger('rest_seconds')->default(0);
            $table->unsignedSmallInteger('rest_target')->default(90);
            $table->dateTime('rest_started_at')->nullable();
            $table->dateTime('rest_ends_at')->nullable();
        });
        Schema::table('player_missions', fn (Blueprint $table) => $table->unsignedTinyInteger('daily_order')->nullable());
    }

    public function down(): void
    {
        Schema::table('player_missions', fn (Blueprint $table) => $table->dropColumn('daily_order'));
        Schema::table('training_runs', fn (Blueprint $table) => $table->dropColumn([
            'focus_code', 'focus_source', 'rest_seconds', 'rest_target', 'rest_started_at', 'rest_ends_at',
        ]));
    }
};
