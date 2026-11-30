<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Media kit templates and structured sections (D48): a layout key and creator-entered sections. */
return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            if (! app()->environment('testing')) {
                throw new RuntimeException('Media kits require PostgreSQL.');
            }

            return;
        }
        DB::unprepared(file_get_contents(database_path('sql/media-kit-templates.sql')));
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }
        if (DB::table('media_kits')->where('template', '<>', 'classic')->orWhereRaw("sections <> '{}'::jsonb")->exists()) {
            throw new RuntimeException('Rollback would discard chosen templates or media kit sections. Apply a forward fix.');
        }
        DB::unprepared('DROP FUNCTION app_public_kit_layout(uuid);
            ALTER TABLE media_kits DROP CONSTRAINT media_kits_sections_check, DROP CONSTRAINT media_kits_template_check,
                DROP COLUMN sections, DROP COLUMN template;');
    }
};
