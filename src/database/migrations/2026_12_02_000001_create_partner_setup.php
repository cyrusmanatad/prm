<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Partner setup (D45, Part A): profile, payout methods, sharing and contracts, plus the workspace closure review. */
return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::unprepared(file_get_contents(database_path('sql/partner-setup.sql')));
            DB::unprepared(file_get_contents(database_path('sql/partner-setup-privacy-inventory.sql')));
        } elseif (! app()->environment('testing')) {
            throw new RuntimeException('Partner setup requires PostgreSQL.');
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }
        foreach (['partner_setup_profiles', 'partner_payout_methods', 'partner_contract_templates'] as $table) {
            if (DB::table($table)->exists()) {
                throw new RuntimeException('Rollback would discard Partner setup records. Apply a forward fix.');
            }
        }
        // Restore the closure inventory exactly as the incentives migration defined it.
        preg_match('/CREATE (?:OR REPLACE )?FUNCTION app_privacy_inventory\(.*?END \$\$;/s', file_get_contents(database_path('sql/incentive-privacy-inventory.sql')), $match);
        if (! $match) {
            throw new RuntimeException('Earlier definition of app_privacy_inventory not found.');
        }
        DB::unprepared(preg_replace('/^CREATE (?:OR REPLACE )?FUNCTION/', 'CREATE OR REPLACE FUNCTION', $match[0]));
        DB::unprepared('DROP FUNCTION app_set_partner_file_scan(text,uuid,text), app_decide_contract(uuid,integer,boolean,text),
                app_record_contract_submission(uuid,uuid,uuid,text,text,text,integer,text), app_contract_template_for(uuid),
                app_record_contract_template(uuid,uuid,text,text,text,integer,text), app_acknowledge_payout_change(uuid), app_reveal_payout(uuid),
                app_set_setup_share(uuid,boolean,uuid), app_remove_payout_method(uuid,integer), app_save_payout_method(uuid,integer,jsonb,text,text,text),
                app_save_setup_profile(integer,jsonb), app_payout_snapshot(partner_payout_methods), app_partner_profile_json(uuid), app_is_partner_workspace(uuid);
            DROP TABLE partner_contract_submissions, partner_contract_templates, partner_payout_shares, partner_setup_shares, partner_payout_methods, partner_setup_profiles');
    }
};
