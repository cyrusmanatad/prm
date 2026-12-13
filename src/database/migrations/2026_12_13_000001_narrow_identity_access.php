<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** M6-05 S1-01: the runtime keeps only the identity access it uses; protected account columns change through guarded functions. */
return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            if (! app()->environment('testing')) {
                throw new RuntimeException('Identity access requires PostgreSQL.');
            }

            return;
        }
        DB::unprepared(file_get_contents(database_path('sql/identity-access.sql')));
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }
        // Restores the previous grants and cascade only; no data is discarded.
        DB::unprepared(file_get_contents(database_path('sql/identity-access-down.sql')));
    }
};
