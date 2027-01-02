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
            $table->index('player_id', 'missions_player_lookup');
        });
        Schema::table('player_missions', function (Blueprint $table) {
            $table->dropUnique(['player_id', 'local_date']);
            $table->unique(['player_id', 'local_date', 'template_id'], 'missions_player_date_template_unique');
        });
    }

    public function down(): void
    {
        $duplicates = DB::table('player_missions')->select('player_id', 'local_date')
            ->groupBy('player_id', 'local_date')->havingRaw('COUNT(*) > 1')->exists();

        if ($duplicates) {
            throw new RuntimeException('No se puede revertir: existen varias misiones para el mismo día. Conserva los datos y resuelve el historial antes de revertir.');
        }

        Schema::table('player_missions', function (Blueprint $table) {
            $table->unique(['player_id', 'local_date']);
            $table->dropUnique('missions_player_date_template_unique');
        });
        Schema::table('player_missions', function (Blueprint $table) {
            $table->dropIndex('missions_player_lookup');
        });
    }
};
