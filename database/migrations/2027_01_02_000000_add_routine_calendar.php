<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('routine_dates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('player_id')->constrained()->cascadeOnDelete();
            $table->date('local_date');
            $table->json('codes');
            $table->unique(['player_id', 'local_date']);
        });
        Schema::table('routine_revisions', fn (Blueprint $table) => $table->json('week')->nullable());
        Schema::table('player_activities', fn (Blueprint $table) => $table->boolean('is_routine')->default(false));
    }

    public function down(): void
    {
        Schema::table('player_activities', fn (Blueprint $table) => $table->dropColumn('is_routine'));
        Schema::table('routine_revisions', fn (Blueprint $table) => $table->dropColumn('week'));
        Schema::dropIfExists('routine_dates');
    }
};
