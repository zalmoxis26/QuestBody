<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('players', function (Blueprint $table) {
            $table->string('reminder_slot', 12)->default('open');
            $table->json('notice_reads')->nullable();
            $table->dateTime('first_addition_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('players', fn (Blueprint $table) => $table->dropColumn([
            'reminder_slot', 'notice_reads', 'first_addition_at',
        ]));
    }
};
