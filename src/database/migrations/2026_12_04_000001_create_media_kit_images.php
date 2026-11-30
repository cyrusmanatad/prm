<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Media kit portfolio images (D48 part 2): metadata, public projections and the closure inventory. */
return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            if (! app()->environment('testing')) {
                throw new RuntimeException('Media kit images require PostgreSQL.');
            }

            return;
        }
        DB::unprepared(file_get_contents(database_path('sql/media-kit-images.sql')));
        DB::unprepared(file_get_contents(database_path('sql/media-kit-images-privacy-inventory.sql')));
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }
        if (DB::table('media_kit_images')->exists()) {
            throw new RuntimeException('Rollback would discard portfolio images. Apply a forward fix.');
        }
        // Restore the inventory and layout projection exactly as the previous migrations defined them.
        DB::unprepared(file_get_contents(database_path('sql/partner-setup-privacy-inventory.sql')));
        preg_match('/CREATE FUNCTION app_public_kit_layout.*?END \$\$;/s', file_get_contents(database_path('sql/media-kit-templates.sql')), $layout);
        DB::unprepared(preg_replace('/^CREATE FUNCTION/', 'CREATE OR REPLACE FUNCTION', $layout[0]));
        DB::unprepared('DROP FUNCTION app_public_kit_image(uuid,uuid), app_public_kit_images(uuid);
            DROP TABLE media_kit_images; DROP FUNCTION app_media_kit_image_immutable();');
    }
};
