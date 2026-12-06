<?php

namespace Tests\Acceptance;

use App\Models\User;
use App\Services\KitEnquiries;
use App\Services\Workspaces;
use App\Tenancy\TenantContext;
use Illuminate\Database\QueryException;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Media kit enquiry form (D50), against real PostgreSQL RLS and the runtime role. */
class KitEnquiriesTest extends AcceptanceCase
{
    private int $version = 0;

    /** A signed-in creator with a published kit; returns [user, workspace, kit id]. */
    private function kit(bool $enquiries, string $experience = 'partner', bool $throttle = false): array
    {
        // Rate limits are covered by their own test; the others post more often than a person would.
        if (! $throttle) {
            $this->withoutMiddleware(ThrottleRequests::class);
        }
        $u = User::factory()->create();
        $org = app(Workspaces::class)->create($u->id, 'Enquiry studio', experience: $experience);
        if ($experience === 'professional') {
            // A Professional workspace works only with an active plan.
            $plan = (string) Str::uuid();
            $this->control->table('pilot_plan_versions')->insert(['id' => $plan, 'name' => $plan, 'version' => 1, 'quotas' => json_encode(['pipeline_entries' => 50])]);
            $this->control->table('pilot_assignments')->insert(['id' => (string) Str::uuid(), 'org_id' => $org, 'plan_id' => $plan, 'version' => 1, 'starts_at' => now()->subDay(), 'ends_at' => now()->addDay()]);
        }
        $this->actingAs($u)->withSession(['active_org_id' => $org]);
        $this->version = 0;
        $this->save(true, $enquiries);

        return [$u, $org, $this->control->table('media_kits')->where('org_id', $org)->value('id')];
    }

    private function save(bool $published, bool $enquiries): void
    {
        $this->putJson('/media-kit', ['title' => 'Maya Santos', 'bio' => '<p>Lifestyle creator</p>', 'published' => $published, 'consent' => true,
            'enquiries' => $enquiries, 'template' => 'classic', 'sections' => [], 'version' => $this->version])->assertOk();
        $this->version++;
    }

    /** The signed form value the contact page issues, shown $seconds ago. */
    private function form(string $kit, int $seconds = 30): string
    {
        return Crypt::encryptString(json_encode(['kit' => $kit, 'at' => now()->getTimestamp() - $seconds]));
    }

    private function enquiry(string $kit, array $overrides = []): array
    {
        return ['form' => $this->form($kit), 'idempotency_key' => (string) Str::uuid(), 'brand_name' => 'Northline Living', 'contact_name' => 'Avery Lane',
            'email' => 'avery@example.test', 'message' => 'A spring campaign, two Reels.', 'consent' => true, ...$overrides];
    }

    public function test_an_enquiry_becomes_a_private_lead_only_while_the_kit_takes_enquiries(): void
    {
        [$u, $org, $kit] = $this->kit(enquiries: false);
        $this->get('/kits/'.$kit)->assertOk()->assertDontSee('/kits/'.$kit.'/contact');
        $this->get('/kits/'.$kit.'/contact')->assertNotFound();
        $this->postJson('/kits/'.$kit.'/contact', $this->enquiry($kit))->assertNotFound();

        $this->save(true, true);
        $this->get('/kits/'.$kit)->assertOk()->assertSee('href="/kits/'.$kit.'/contact"', false);
        $views = $this->control->table('media_kits')->where('id', $kit)->value('views');
        $this->get('/kits/'.$kit.'/contact')->assertOk()->assertSee('KitContact')->assertSee('Maya Santos');
        $this->assertSame($views, $this->control->table('media_kits')->where('id', $kit)->value('views'), 'The contact page does not count as a kit view.');

        $data = $this->enquiry($kit);
        $this->postJson('/kits/'.$kit.'/contact', $data)->assertOk()->assertJsonPath('message', 'Enquiry sent');
        $this->postJson('/kits/'.$kit.'/contact', $data)->assertOk();
        $this->postJson('/kits/'.$kit.'/contact', [...$data, 'brand_name' => 'Changed'])->assertStatus(409);
        $lead = $this->control->table('pipeline_entries')->where('org_id', $org)->sole();
        $this->assertSame(['Northline Living', 'Avery Lane', 'avery@example.test', 'lead'], [$lead->brand_name, $lead->contact_name, $lead->contact_email, $lead->stage]);
        $this->assertSame("Sent from the enquiry form on your media kit.\n\nA spring campaign, two Reels.", $lead->notes);
        $this->assertSame($lead->id, $this->control->table('kit_enquiry_receipts')->where('kit_id', $kit)->sole()->id);

        // The creator sees it in Leads received; another workspace cannot read the receipt or write one directly.
        $this->getJson('/public-presence')->assertOk()->assertJsonPath('summary.leads', 1)->assertJsonPath('summary.enquiryLimitReached', false)->assertJsonPath('kit.enquiries', true);
        $other = User::factory()->create();
        $otherOrg = app(Workspaces::class)->create($other->id, 'Other studio');
        app(TenantContext::class)->run($other->id, $otherOrg, function () use ($org, $kit): void {
            $this->assertSame(0, DB::table('kit_enquiry_receipts')->count());
            try {
                DB::transaction(fn () => DB::table('kit_enquiry_receipts')->insert(['id' => (string) Str::uuid(), 'org_id' => $org, 'kit_id' => $kit, 'idempotency_key' => (string) Str::uuid(), 'payload_hash' => str_repeat('a', 64)]));
                $this->fail('Runtime wrote a receipt directly');
            } catch (QueryException $e) {
                $this->assertSame('42501', $e->errorInfo[0]);
            }
        });

        // Unpublished or suspended kits answer exactly like a missing kit.
        $this->actingAs($u)->withSession(['active_org_id' => $org]);
        $this->save(false, true);
        $this->get('/kits/'.$kit.'/contact')->assertNotFound();
        $this->postJson('/kits/'.$kit.'/contact', $this->enquiry($kit))->assertNotFound();
        $this->save(true, true);
        $this->control->table('platform_suspensions')->insert(['subject' => 'workspace', 'org_id' => $org, 'reason' => 'Synthetic review', 'suspended_by' => $u->id]);
        $this->get('/kits/'.$kit.'/contact')->assertNotFound();
        $this->postJson('/kits/'.$kit.'/contact', $this->enquiry($kit))->assertNotFound();
        $this->assertSame(1, $this->control->table('pipeline_entries')->where('org_id', $org)->count());

        // The closure inventory includes the receipt.
        $inventory = json_decode($this->control->selectOne("SELECT app_privacy_inventory('workspace', NULL, ?::uuid) AS data", [$org])->data, true);
        $this->assertCount(1, $inventory['kit_enquiry_receipts']);
    }

    public function test_automated_or_stale_posts_store_nothing(): void
    {
        [, $org, $kit] = $this->kit(enquiries: true);
        // A filled hidden field or an instant post is answered as sent but kept nowhere.
        $this->postJson('/kits/'.$kit.'/contact', $this->enquiry($kit, ['company_site' => 'https://spam.example']))->assertOk();
        $this->postJson('/kits/'.$kit.'/contact', $this->enquiry($kit, ['form' => $this->form($kit, 0)]))->assertOk();
        // Expired, forged and other kits' forms must be reloaded.
        foreach ([$this->form($kit, 7201), 'forged', $this->form((string) Str::uuid())] as $form) {
            $this->postJson('/kits/'.$kit.'/contact', $this->enquiry($kit, ['form' => $form]))->assertUnprocessable()->assertJsonValidationErrors('form');
        }
        $this->postJson('/kits/'.$kit.'/contact', $this->enquiry($kit, ['consent' => false, 'message' => str_repeat('x', 1001)]))
            ->assertUnprocessable()->assertJsonValidationErrors(['consent', 'message']);
        $this->assertSame(0, $this->control->table('pipeline_entries')->where('org_id', $org)->count());
    }

    public function test_daily_limit_and_pilot_quota_pause_the_form(): void
    {
        [, $org, $kit] = $this->kit(enquiries: true);
        $rows = array_map(fn () => ['id' => (string) Str::uuid(), 'org_id' => $org, 'kit_id' => $kit, 'idempotency_key' => (string) Str::uuid(), 'payload_hash' => str_repeat('a', 64)], range(1, KitEnquiries::DAILY_LIMIT));
        $this->control->table('kit_enquiry_receipts')->insert($rows);
        $this->postJson('/kits/'.$kit.'/contact', $this->enquiry($kit))->assertUnprocessable()->assertJsonPath('errors.limit.0', KitEnquiries::LIMIT_MESSAGE);
        $this->getJson('/public-presence')->assertJsonPath('summary.enquiryLimitReached', true);

        // Enquiries older than 24 hours no longer count.
        $this->control->table('kit_enquiry_receipts')->where('kit_id', $kit)->update(['created_at' => now()->subHours(25)]);
        $this->postJson('/kits/'.$kit.'/contact', $this->enquiry($kit))->assertOk();
        $this->assertSame(1, $this->control->table('pipeline_entries')->where('org_id', $org)->count());

        // A full pilot lead quota looks the same to the brand.
        $plan = (string) Str::uuid();
        $this->control->table('pilot_plan_versions')->insert(['id' => $plan, 'name' => $plan, 'version' => 1, 'quotas' => json_encode(['pipeline_entries' => 1])]);
        $this->control->table('pilot_assignments')->insert(['id' => (string) Str::uuid(), 'org_id' => $org, 'plan_id' => $plan, 'version' => 1, 'starts_at' => now()->subDay(), 'ends_at' => now()->addDay()]);
        $this->postJson('/kits/'.$kit.'/contact', $this->enquiry($kit))->assertUnprocessable()->assertJsonPath('errors.limit.0', KitEnquiries::LIMIT_MESSAGE);
        $this->assertSame(1, $this->control->table('pipeline_entries')->where('org_id', $org)->count());
    }

    public function test_professional_enquiries_say_portfolio(): void
    {
        [, $org, $kit] = $this->kit(enquiries: true, experience: 'professional');
        $this->postJson('/kits/'.$kit.'/contact', $this->enquiry($kit, ['message' => '']))->assertOk();
        $this->assertSame('Sent from the enquiry form on your portfolio.', $this->control->table('pipeline_entries')->where('org_id', $org)->value('notes'));
    }

    public function test_sending_is_rate_limited_per_client(): void
    {
        [, , $kit] = $this->kit(enquiries: true, throttle: true);
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/kits/'.$kit.'/contact', $this->enquiry($kit, ['consent' => false]))->assertUnprocessable();
        }
        $this->postJson('/kits/'.$kit.'/contact', $this->enquiry($kit))->assertStatus(429);
    }
}
