<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(GameContentSeeder::class);
        // No crear cuentas de demostración en producción.
    }
}
