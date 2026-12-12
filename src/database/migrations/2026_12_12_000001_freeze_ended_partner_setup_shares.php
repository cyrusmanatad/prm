<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** M6-05 S3-01: profile edits stop reaching Brands whose relationship ended; snapshots refreshed after the end are cleared. */
return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            if (! app()->environment('testing')) {
                throw new RuntimeException('Partner setup requires PostgreSQL.');
            }

            return;
        }
        DB::unprepared(file_get_contents(database_path('sql/partner-setup-ended-shares.sql')));
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }
        // Restores the previous function only. Cleared snapshots cannot be restored and are not needed by it.
        preg_match('/CREATE FUNCTION app_save_setup_profile\(.*?END \$\$;/s', file_get_contents(database_path('sql/partner-setup.sql')), $save);
        DB::unprepared(preg_replace('/^CREATE FUNCTION/', 'CREATE OR REPLACE FUNCTION', $save[0]));
    }
};
