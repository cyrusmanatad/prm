<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Media kit enquiry form (D50): the creator's switch, receipts, the capture function and the closure inventory. */
return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            if (! app()->environment('testing')) {
                throw new RuntimeException('Media kit enquiries require PostgreSQL.');
            }

            return;
        }
        DB::unprepared(file_get_contents(database_path('sql/media-kit-enquiries.sql')));
        DB::unprepared(file_get_contents(database_path('sql/kit-enquiries-privacy-inventory.sql')));
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }
        if (DB::table('kit_enquiry_receipts')->exists() || DB::table('media_kits')->where('enquiries', true)->exists()) {
            throw new RuntimeException('Rollback would discard kit enquiries or enquiry settings. Apply a forward fix.');
        }
        // Restore the inventory and quota trigger exactly as the previous migrations defined them.
        DB::unprepared(file_get_contents(database_path('sql/auth-identities-privacy-inventory.sql')));
        preg_match('/CREATE FUNCTION app_enforce_pilot_quota\(\).*?END \$\$;/s', file_get_contents(database_path('sql/pilot-entitlements.sql')), $quota);
        DB::unprepared(preg_replace('/^CREATE FUNCTION/', 'CREATE OR REPLACE FUNCTION', $quota[0]));
        DB::unprepared('DROP FUNCTION app_capture_kit_enquiry(uuid,uuid,text,text,text,text,text,uuid), app_public_kit_contact(uuid);
            DROP TABLE kit_enquiry_receipts; ALTER TABLE media_kits DROP COLUMN enquiries;');
    }
};
