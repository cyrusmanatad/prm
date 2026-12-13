<?php

namespace Tests\Acceptance;

use App\Models\User;
use App\Services\PrivacyExportData;
use App\Services\UploadScanner;
use App\Services\Workspaces;
use App\Tenancy\TenantContext;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\Support\BrandFixture;

/** Partner setup (D45, Part A) against the runtime role and row security. */
class PartnerSetupTest extends AcceptanceCase
{
    private const PASSWORD = 'password';

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('onboarding');
        // Staging behaviour by default: files are labelled unscanned. One test exercises the scanned path.
        config(['staging.enabled' => true, 'uploads.staging_unscanned' => true, 'uploads.enabled' => true]);
    }

    private function brand(): array
    {
        $user = User::factory()->create();

        return [$user, BrandFixture::create($user->id, 'Brand '.Str::random(6), $this->control)];
    }

    private function creator(): array
    {
        $user = User::factory()->create();

        return [$user, app(Workspaces::class)->create($user->id, 'Partner '.Str::random(6))];
    }

    private function connect(string $brandOrg, string $creatorOrg): string
    {
        $invitation = (string) Str::uuid();
        $id = (string) Str::uuid();
        $this->control->table('partner_invitations')->insert(['id' => $invitation, 'brand_org_id' => $brandOrg, 'recipient_email' => Str::random(12).'@example.test',
            'token_hash' => hash('sha256', $invitation), 'status' => 'accepted', 'expires_at' => now()->addDay()]);
        $this->control->table('partnerships')->insert(['id' => $id, 'brand_org_id' => $brandOrg, 'creator_org_id' => $creatorOrg, 'brand_name' => 'Brand',
            'creator_name' => 'Partner '.Str::random(6), 'invitation_id' => $invitation, 'accepted_at' => now()->subDay()]);

        return $id;
    }

    private function as(User $user, string $org): static
    {
        return $this->actingAs($user)->withSession(['active_org_id' => $org]);
    }

    private function member(string $org, string $role): User
    {
        $user = User::factory()->create();
        $this->control->table('memberships')->insert(['org_id' => $org, 'user_id' => $user->id, 'role' => $role]);

        return $user;
    }

    private function pdf(string $name = 'agreement.pdf'): UploadedFile
    {
        return UploadedFile::fake()->createWithContent($name, "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
    }

    private function profile(array $change = []): array
    {
        return ['version' => 0, 'business_name' => 'Maya Chen Studio', 'contact_name' => 'Maya Chen', 'phone' => '+63 917 555 0142',
            'email' => 'hello@mayachen.example', 'street' => '12 Kalayaan Ave', 'city' => 'Quezon City', 'region' => 'Metro Manila',
            'postal_code' => '1101', 'country' => 'Philippines', ...$change];
    }

    /** A Partner with a saved profile and one bank method, connected to a Brand. */
    private function setUpPair(): array
    {
        [$brand, $bo] = $this->brand();
        [$partner, $po] = $this->creator();
        $relationship = $this->connect($bo, $po);
        $this->as($partner, $po)->putJson('/partner/enablement/profile', $this->profile())->assertOk();
        $method = $this->postJson('/partner/enablement/payout-methods', ['kind' => 'bank', 'bank_name' => 'BPI', 'holder_name' => 'Maya Chen Studio',
            'value' => '0123-4567-4821', 'preferred' => true, 'password' => self::PASSWORD])->assertCreated()->json('id');

        return [$brand, $bo, $partner, $po, $relationship, $method];
    }

    public function test_profile_is_shared_as_a_snapshot_that_follows_edits_and_stays_private_to_other_workspaces(): void
    {
        [$brand, $bo, $partner, $po, $relationship] = $this->setUpPair();
        [$other, $oo] = $this->brand();
        $this->connect($oo, $po);

        // Nothing is shared until the Partner chooses.
        $this->as($brand, $bo)->getJson("/brand/enablement?partner=$relationship")->assertOk()->assertJsonPath('panel.profile', null);
        $this->as($partner, $po)->putJson("/partner/enablement/shares/$relationship", ['profile' => true, 'method' => null])->assertOk();
        $this->as($brand, $bo)->getJson("/brand/enablement?partner=$relationship")->assertJsonPath('panel.profile.business_name', 'Maya Chen Studio')
            ->assertJsonPath('partners.0.profile_shared', true);

        // Edits reach the Brand; another Brand of the same Partner sees nothing it was not given.
        $this->as($partner, $po)->putJson('/partner/enablement/profile', $this->profile(['version' => 1, 'city' => 'Makati']))->assertOk();
        $this->as($brand, $bo)->getJson("/brand/enablement?partner=$relationship")->assertJsonPath('panel.profile.city', 'Makati');
        $this->as($other, $oo)->getJson("/brand/enablement?partner=$relationship")->assertNotFound();
        $this->assertSame([], app(TenantContext::class)->run($other->id, $oo, fn () => \DB::table('partner_setup_profiles')->get()->all()));

        // Stale versions are refused; stopping sharing clears the snapshot.
        $this->as($partner, $po)->putJson('/partner/enablement/profile', $this->profile(['version' => 1]))->assertStatus(409);
        $this->putJson("/partner/enablement/shares/$relationship", ['profile' => false, 'method' => null])->assertOk();
        $this->as($brand, $bo)->getJson("/brand/enablement?partner=$relationship")->assertJsonPath('panel.profile', null);
    }

    public function test_payout_methods_are_encrypted_masked_password_checked_and_revealed_only_to_brand_managers_with_audit(): void
    {
        [$brand, $bo, $partner, $po, $relationship, $method] = $this->setUpPair();
        $stored = $this->control->table('partner_payout_methods')->where('id', $method)->first();
        $this->assertSame('•••• 4821', $stored->masked);
        $this->assertStringNotContainsString('01234567', $stored->secret);
        $this->assertStringNotContainsString('4821', $stored->secret);

        // Wrong passwords and viewers are refused.
        $this->as($partner, $po)->postJson('/partner/enablement/payout-methods', ['kind' => 'gcash', 'holder_name' => 'Maya Chen', 'value' => '09175550142',
            'password' => 'wrong-password'])->assertJsonValidationErrors('password');
        $viewer = $this->member($po, 'viewer');
        $this->as($viewer, $po)->postJson('/partner/enablement/payout-methods', ['kind' => 'gcash', 'holder_name' => 'Maya Chen', 'value' => '09175550142',
            'password' => self::PASSWORD])->assertForbidden();

        $this->as($partner, $po)->putJson("/partner/enablement/shares/$relationship", ['profile' => true, 'method' => $method])->assertOk();
        $page = $this->as($brand, $bo)->getJson("/brand/enablement?partner=$relationship")->assertOk();
        $page->assertJsonPath('panel.payout.masked', '•••• 4821')->assertJsonPath('partners.0.payout.bank_name', 'BPI');
        $this->assertStringNotContainsString('01234567', $page->getContent());
        $this->assertStringNotContainsString($stored->secret, $page->getContent());

        // A Brand member can read the masked value but not reveal it; an owner reveals with the password.
        $brandMember = $this->member($bo, 'member');
        $this->as($brandMember, $bo)->postJson("/brand/enablement/partners/$relationship/reveal", ['password' => self::PASSWORD])->assertForbidden();
        $this->as($brand, $bo)->postJson("/brand/enablement/partners/$relationship/reveal", ['password' => 'nope'])->assertJsonValidationErrors('password');
        $this->assertFalse($this->control->table('audit_logs')->where('event', 'payout_method.revealed')->where('subject_id', $relationship)->exists());
        $this->postJson("/brand/enablement/partners/$relationship/reveal", ['password' => self::PASSWORD])->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private')->assertJsonPath('value', '012345674821')->assertJsonPath('bank_name', 'BPI');
        $this->assertTrue($this->control->table('audit_logs')->where('event', 'payout_method.revealed')->where('subject_id', $relationship)->where('org_id', $bo)->exists());
    }

    public function test_a_failed_payout_save_keeps_the_payout_value_and_password_out_of_the_session(): void
    {
        [$partner, $po] = $this->creator();
        // A wrong password, then a malformed value: both redirect back with the other fields flashed.
        foreach ([['value' => '09175550142', 'password' => 'wrong-password'], ['value' => '0917555014x', 'password' => self::PASSWORD]] as $attempt) {
            $this->as($partner, $po)->from('/partner/enablement')->post('/partner/enablement/payout-methods', ['kind' => 'gcash', 'holder_name' => 'Maya Chen', ...$attempt])
                ->assertRedirect('/partner/enablement')->assertSessionHasErrors();
            $this->assertSame('Maya Chen', session()->getOldInput('holder_name'));
            $this->assertFalse(session()->hasOldInput('value'));
            $this->assertFalse(session()->hasOldInput('password'));
            $this->flushSession();
        }
    }

    public function test_a_session_written_after_a_failed_payout_save_is_encrypted_at_rest(): void
    {
        [$partner, $po] = $this->creator();
        // The runtime driver; the Acceptance configuration otherwise keeps sessions in memory.
        config(['session.driver' => 'database']);
        $this->as($partner, $po)->from('/partner/enablement')->post('/partner/enablement/payout-methods', ['kind' => 'gcash', 'holder_name' => 'Maya Chen Payee',
            'value' => '09175550142', 'password' => 'wrong-password'])->assertRedirect('/partner/enablement');
        $id = app('session')->driver('database')->getId();
        $payload = base64_decode((string) $this->control->table('sessions')->where('id', $id)->value('payload'), true);
        $this->assertNotEmpty($payload);
        $this->assertStringNotContainsString('Maya Chen Payee', $payload);
        $this->assertStringNotContainsString('09175550142', $payload);
        $this->assertStringNotContainsString('active_org_id', $payload);
        $this->assertArrayHasKey('mac', json_decode(base64_decode($payload), true) ?? []);
        $this->control->table('sessions')->where('id', $id)->delete();
    }

    public function test_a_changed_payout_method_is_flagged_until_acknowledged_and_disappears_when_the_relationship_ends(): void
    {
        [$brand, $bo, $partner, $po, $relationship, $method] = $this->setUpPair();
        $this->as($partner, $po)->putJson("/partner/enablement/shares/$relationship", ['profile' => true, 'method' => $method])->assertOk();

        // Editing only the label is not a change the Brand must confirm; a new account number is.
        $this->patchJson("/partner/enablement/payout-methods/$method", ['version' => 1, 'kind' => 'bank', 'bank_name' => 'BPI', 'branch' => 'Katipunan',
            'holder_name' => 'Maya Chen Studio', 'password' => self::PASSWORD])->assertOk();
        $this->as($brand, $bo)->getJson('/brand/enablement')->assertJsonPath('partners.0.payout_changed', false)->assertJsonPath('figures.changes', 0);
        $this->as($partner, $po)->patchJson("/partner/enablement/payout-methods/$method", ['version' => 2, 'kind' => 'bank', 'bank_name' => 'BPI',
            'holder_name' => 'Maya Chen Studio', 'value' => '9988-7766-5544', 'password' => self::PASSWORD])->assertOk();
        $this->as($brand, $bo)->getJson("/brand/enablement?partner=$relationship")->assertJsonPath('partners.0.payout_changed', true)
            ->assertJsonPath('figures.changes', 1)->assertJsonPath('panel.payout.previous_masked', '•••• 4821')->assertJsonPath('panel.payout.masked', '•••• 5544');
        $this->postJson("/brand/enablement/partners/$relationship/acknowledge")->assertOk();
        $this->getJson('/brand/enablement')->assertJsonPath('partners.0.payout_changed', false);
        $this->postJson("/brand/enablement/partners/$relationship/acknowledge")->assertNotFound();

        // Ending the relationship removes payout access at once and keeps the profile as last shared.
        $this->deleteJson("/partnerships/$relationship")->assertOk();
        $this->postJson("/brand/enablement/partners/$relationship/reveal", ['password' => self::PASSWORD])->assertNotFound();
        $panel = $this->getJson("/brand/enablement?partner=$relationship")->assertOk();
        $panel->assertJsonPath('panel.payout', null)->assertJsonPath('panel.profile.business_name', 'Maya Chen Studio');
        $this->getJson('/brand/enablement?show=ended')->assertJsonPath('partners.0.active', false)->assertJsonPath('figures.partners', 0);
        $this->assertSame([], app(TenantContext::class)->run($brand->id, $bo, fn () => \DB::table('partner_payout_shares')->get()->all()));
    }

    public function test_profile_edits_after_a_relationship_ends_do_not_reach_the_former_brand(): void
    {
        [$brand, $bo, $partner, $po, $relationship] = $this->setUpPair();
        [$other, $oo] = $this->brand();
        $current = $this->connect($oo, $po);
        $this->as($partner, $po)->putJson("/partner/enablement/shares/$relationship", ['profile' => true, 'method' => null])->assertOk();
        $this->putJson("/partner/enablement/shares/$current", ['profile' => true, 'method' => null])->assertOk();

        // The Partner ends one relationship, then changes its contact details.
        $this->deleteJson("/partnerships/$relationship")->assertOk();
        $frozen = $this->control->table('partner_setup_shares')->where('partnership_id', $relationship)->value('updated_at');
        $this->putJson('/partner/enablement/profile', $this->profile(['version' => 1, 'phone' => '+63 917 000 1111', 'city' => 'Pasig']))->assertOk();

        // The former Brand keeps the profile as last shared; the current Brand sees the change.
        $this->as($brand, $bo)->getJson("/brand/enablement?partner=$relationship")->assertOk()
            ->assertJsonPath('panel.active', false)->assertJsonPath('panel.profile.city', 'Quezon City')
            ->assertJsonPath('panel.profile.phone', '+63 917 555 0142')
            ->assertJsonMissing(['text' => 'Details updated']);
        $this->assertEquals($frozen, $this->control->table('partner_setup_shares')->where('partnership_id', $relationship)->value('updated_at'));
        $this->as($other, $oo)->getJson("/brand/enablement?partner=$current")->assertJsonPath('panel.profile.city', 'Pasig')
            ->assertJsonPath('panel.profile.phone', '+63 917 000 1111');
        // Neither Brand reads the other's relationship.
        $this->getJson("/brand/enablement?partner=$relationship")->assertNotFound();
        $this->as($brand, $bo)->getJson("/brand/enablement?partner=$current")->assertNotFound();
    }

    public function test_snapshots_refreshed_after_a_relationship_ended_are_cleared_once(): void
    {
        [, , $partner, $po, $first] = $this->setUpPair();
        [$brandB, $kept] = $this->brand();
        [$brandC, $stale] = $this->brand();
        [$brandD, $late] = $this->brand();
        $shares = ['active' => $first, 'kept' => $this->connect($kept, $po), 'stale' => $this->connect($stale, $po), 'late' => $this->connect($late, $po)];
        foreach ($shares as $relationship) {
            $this->as($partner, $po)->putJson("/partner/enablement/shares/$relationship", ['profile' => true, 'method' => null])->assertOk();
        }
        $this->deleteJson('/partnerships/'.$shares['kept'])->assertOk();
        $this->deleteJson('/partnerships/'.$shares['stale'])->assertOk();
        $this->deleteJson('/partnerships/'.$shares['late'])->assertOk();
        // Reproduce rows written before the fix. "stale": a profile save refreshed it after the relationship ended, so
        // its time matches that save's audit entry. "late": its last write after the end time was a sharing change that
        // committed while the ending waited, which is a genuine last-shared copy.
        foreach (['stale' => 1, 'late' => 2] as $kind => $minutes) {
            $at = Carbon::parse($this->control->table('partnerships')->where('id', $shares[$kind])->value('revoked_at'))
                ->addMinutes($minutes)->format('Y-m-d H:i:s.uP');
            $this->control->table('partner_setup_shares')->where('partnership_id', $shares[$kind])
                ->update(['profile' => json_encode(['business_name' => 'Maya Chen Studio', 'city' => 'Pasig']), 'updated_at' => $at]);
            if ($kind === 'stale') {
                $this->control->table('audit_logs')->insert(['id' => (string) Str::uuid(), 'org_id' => $po, 'actor_id' => $partner->id,
                    'event' => 'partner_setup.profile_saved', 'subject_id' => $po, 'occurred_at' => $at]);
            }
        }
        $untouched = [$shares['active'], $shares['kept'], $shares['late']];
        $before = $this->control->table('partner_setup_shares')->whereIn('partnership_id', $untouched)->orderBy('partnership_id')->get()->all();

        $repair = file_get_contents(database_path('sql/partner-setup-ended-shares-repair.sql'));
        $this->control->unprepared($repair);
        $this->control->unprepared($repair);

        $this->assertEquals($before, $this->control->table('partner_setup_shares')->whereIn('partnership_id', $untouched)->orderBy('partnership_id')->get()->all());
        $cleared = $this->control->table('partner_setup_shares')->where('partnership_id', $shares['stale'])->first();
        $this->assertNull($cleared->profile);
        $this->assertNull($cleared->shared_at);
        $this->as($brandC, $stale)->getJson('/brand/enablement?partner='.$shares['stale'])->assertOk()
            ->assertJsonPath('panel.profile', null)->assertJsonPath('panel.partner_name', $cleared->partner_name);
        $this->as($brandB, $kept)->getJson('/brand/enablement?partner='.$shares['kept'])->assertJsonPath('panel.profile.city', 'Quezon City');
        $this->getJson('/brand/enablement?partner='.$shares['stale'])->assertNotFound();
        $this->as($brandD, $late)->getJson('/brand/enablement?partner='.$shares['late'])->assertJsonPath('panel.profile.city', 'Pasig');
    }

    public function test_contract_template_signed_copy_review_and_downloads_follow_the_flow_and_stay_scoped(): void
    {
        [$brand, $bo, $partner, $po, $relationship] = $this->setUpPair();
        [$other, $oo] = $this->brand();

        // No template yet: the Partner cannot upload.
        $this->as($partner, $po)->postJson("/partner/enablement/contracts/$relationship", ['template' => (string) Str::uuid(), 'file' => $this->pdf()])
            ->assertJsonValidationErrors('file');
        $this->as($brand, $bo)->postJson('/brand/enablement/templates', ['file' => UploadedFile::fake()->createWithContent('a.txt', 'text')])
            ->assertJsonValidationErrors('file');
        $template = $this->postJson('/brand/enablement/templates', ['file' => $this->pdf('Partner agreement.pdf')])->assertCreated()->json('id');
        $this->assertSame('unscanned', $this->control->table('partner_contract_templates')->where('id', $template)->value('scan_state'));

        $brands = $this->as($partner, $po)->getJson('/partner/enablement')->assertOk();
        $brands->assertJsonPath('brands.0.template.id', $template)->assertJsonPath('brands.0.contract', 'awaiting');
        $this->get("/enablement/files/template/$template")->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->as($other, $oo)->get("/enablement/files/template/$template")->assertNotFound();

        $first = $this->as($partner, $po)->postJson("/partner/enablement/contracts/$relationship", ['template' => $template, 'file' => $this->pdf('signed.pdf')])
            ->assertCreated()->json('id');
        $this->postJson("/partner/enablement/contracts/$relationship", ['template' => $template, 'file' => $this->pdf('again.pdf')])->assertJsonValidationErrors('file');

        $this->as($brand, $bo)->getJson('/brand/enablement')->assertJsonPath('figures.contracts', 1)->assertJsonPath('partners.0.contract', 'submitted');
        $this->postJson("/brand/enablement/submissions/$first/changes", ['version' => 1])->assertJsonValidationErrors('reason');
        $this->postJson("/brand/enablement/submissions/$first/changes", ['version' => 1, 'reason' => 'Please also initial page 3.'])->assertOk();
        $this->postJson("/brand/enablement/submissions/$first/accept", ['version' => 1])->assertStatus(409);

        $this->as($partner, $po)->getJson('/partner/enablement')->assertJsonPath('brands.0.contract', 'changes_requested')
            ->assertJsonPath('brands.0.submission.reason', 'Please also initial page 3.');
        $second = $this->postJson("/partner/enablement/contracts/$relationship", ['template' => $template, 'file' => $this->pdf('signed-2.pdf')])
            ->assertCreated()->json('id');
        $this->assertSame('superseded', $this->control->table('partner_contract_submissions')->where('id', $first)->value('state'));

        $this->as($brand, $bo)->postJson("/brand/enablement/submissions/$second/accept", ['version' => 1])->assertOk();
        $this->get("/enablement/files/submission/$second")->assertOk();
        $this->as($partner, $po)->get("/enablement/files/submission/$second")->assertOk();
        $this->as($other, $oo)->get("/enablement/files/submission/$second")->assertNotFound();
        $this->as($partner, $po)->getJson("/partner/enablement/brands/$relationship")->assertJsonPath('contract.contract', 'accepted')
            ->assertJsonCount(2, 'contract.history');
        foreach (['contract_template.uploaded', 'contract.signed_uploaded', 'contract.changes_requested', 'contract.accepted'] as $event) {
            $this->assertTrue($this->control->table('audit_logs')->where('event', $event)->exists(), $event);
        }
    }

    public function test_outside_staging_files_wait_for_a_clean_scan_before_anyone_can_download_them(): void
    {
        config(['staging.enabled' => false, 'uploads.staging_unscanned' => false]);
        $scanner = new class extends UploadScanner
        {
            public string $result = 'pending';

            public function scan(string $bytes): string
            {
                return $this->result;
            }
        };
        $this->app->instance(UploadScanner::class, $scanner);
        [$brand, $bo] = $this->brand();
        $template = $this->as($brand, $bo)->postJson('/brand/enablement/templates', ['file' => $this->pdf()])->assertCreated()->json('id');
        $this->assertSame('pending', $this->control->table('partner_contract_templates')->where('id', $template)->value('scan_state'));
        $this->get("/enablement/files/template/$template")->assertForbidden();
        $scanner->result = 'clean';
        $this->get("/enablement/files/template/$template")->assertOk();
        $this->assertSame('clean', $this->control->table('partner_contract_templates')->where('id', $template)->value('scan_state'));
    }

    public function test_exports_and_closure_review_include_partner_setup_with_payout_values_only_for_the_partner(): void
    {
        [$brand, $bo, $partner, $po, $relationship, $method] = $this->setUpPair();
        $this->as($partner, $po)->putJson("/partner/enablement/shares/$relationship", ['profile' => true, 'method' => $method])->assertOk();
        $this->as($brand, $bo)->postJson('/brand/enablement/templates', ['file' => $this->pdf()])->assertCreated();

        $partnerExport = app(TenantContext::class)->run($partner->id, $po, fn () => app(PrivacyExportData::class)->collect($partner->id, $po));
        $this->assertSame('012345674821', $partnerExport['partner_payout_methods'][0]['value']);
        $this->assertArrayNotHasKey('secret', $partnerExport['partner_payout_methods'][0]);
        $this->assertNotEmpty($partnerExport['partner_setup_profiles']);

        $brandExport = app(TenantContext::class)->run($brand->id, $bo, fn () => app(PrivacyExportData::class)->collect($brand->id, $bo));
        $this->assertArrayNotHasKey('partner_payout_methods', $brandExport);
        $this->assertStringNotContainsString('012345674821', json_encode($brandExport));
        $this->assertSame('•••• 4821', json_decode($brandExport['partner_payout_shares'][0]['snapshot'], true)['masked']);
        $this->assertNotEmpty($brandExport['partner_contract_templates']);

        $inventory = json_decode($this->control->selectOne("SELECT app_privacy_inventory('workspace', NULL, ?::uuid) AS data", [$po])->data, true);
        foreach (['partner_setup_profiles', 'partner_payout_methods', 'partner_setup_shares', 'partner_payout_shares'] as $table) {
            $this->assertCount(1, $inventory[$table], $table);
        }
    }
}
