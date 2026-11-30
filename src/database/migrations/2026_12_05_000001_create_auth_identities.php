<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Google sign-in: one provider subject per account, part of the account closure review. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('auth_identities', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('provider', 32);
            $table->string('subject');
            $table->primary(['provider', 'subject']);
            $table->unique(['user_id', 'provider']);
        });
        if (DB::getDriverName() === 'pgsql') {
            DB::unprepared(file_get_contents(database_path('sql/auth-identities-privacy-inventory.sql')));
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            // Restore the inventory exactly as the previous migration defined it.
            DB::unprepared(file_get_contents(database_path('sql/media-kit-images-privacy-inventory.sql')));
        }
        Schema::dropIfExists('auth_identities');
    }
};
