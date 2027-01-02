<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('player_missions', function (Blueprint $table) {
            $table->unsignedSmallInteger('target_minutes')->nullable();
        });
        Schema::table('exercise_sets', function (Blueprint $table) {
            $table->unsignedInteger('reps')->nullable()->change();
            $table->decimal('load', 10, 2)->nullable()->change();
            $table->enum('unit', ['kg', 'lb'])->nullable()->change();
            $table->unsignedSmallInteger('minutes')->nullable();
        });
    }

    public function down(): void
    {
        if (DB::table('player_missions')->whereNotNull('target_minutes')->exists()) {
            throw new RuntimeException('Hay misiones por tiempo. Conserva el historial antes de revertir.');
        }
        Schema::table('exercise_sets', function (Blueprint $table) {
            $table->dropColumn('minutes');
            $table->unsignedInteger('reps')->nullable(false)->change();
            $table->decimal('load', 10, 2)->nullable(false)->change();
            $table->enum('unit', ['kg', 'lb'])->nullable(false)->change();
        });
        Schema::table('player_missions', function (Blueprint $table) {
            $table->dropColumn('target_minutes');
        });
    }
};
