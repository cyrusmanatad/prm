<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Purple becomes the default accent. Stored Burgundy values cannot be told apart from the old column default, so every
 * account moves to Purple; Burgundy stays selectable on the Appearance page.
 */
return new class extends Migration
{
    public function up(): void
    {
        $this->setDefault('purple');
        DB::table('users')->where('appearance', 'burgundy')->update(['appearance' => 'purple']);
    }

    /** Restores the old default only; accounts that are Purple after this migration keep Purple. */
    public function down(): void
    {
        $this->setDefault('burgundy');
    }

    private function setDefault(string $value): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement("ALTER TABLE users ALTER COLUMN appearance SET DEFAULT '{$value}'");
        } else {
            Schema::table('users', fn ($table) => $table->string('appearance', 16)->default($value)->change());
        }
    }
};
