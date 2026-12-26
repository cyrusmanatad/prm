<?php

namespace Tests\Acceptance;

use App\Http\ApiPath;
use App\Http\ApiRoutes;
use App\Http\Middleware\WorkspaceContext;
use App\Models\User;
use App\Services\Workspaces;
use App\Tenancy\ActiveWorkspace;
use Closure;
use Generator;
use Illuminate\Http\UploadedFile;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Routing\Middleware\ThrottleRequestsWithRedis;
use Illuminate\Support\Facades\Route as Routes;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Support\BrandFixture;

/**
 * Every workspace route follows the header and nothing else.
 *
 * One person owns two equal sets of workspaces and does the same work in both, step by step: in set A through the web
 * surface, in set B through the API while the session still points at A. A route that reads the session changes or
 * shows A, which this test sees in the rows of every table that names a workspace.
 */
class WorkspaceCoverageTest extends AcceptanceCase
{
    private User $user;

    /** @var array<string, true> */
    private array $covered = [];

    private string $fingerprint;

    private int $tables = 0;

    public function test_every_workspace_route_follows_the_header(): void
    {
        $this->withoutMiddleware([ThrottleRequests::class, ThrottleRequestsWithRedis::class]);
        $this->app->instance(ApiRoutes::class, new ApiRoutes(null));
        config(['staging.enabled' => true, 'uploads.staging_unscanned' => true, 'uploads.enabled' => true]);
        $this->user = User::factory()->create();
        $this->fingerprint = $this->fingerprintQuery();
        $this->assertGreaterThan(30, $this->tables);
        [$a, $b] = [$this->workspaces('A'), $this->workspaces('B')];
        [$left, $right] = [$this->scenario($a), $this->scenario($b)];

        while ($left->valid()) {
            $this->assertTrue($right->valid());
            [$own, $step] = [$left->current(), $right->current()];
            [$kind, $method, $path, $data] = $step;
            $name = "$method $path in $kind";
            $changes = $method !== 'GET';
            [$beforeA, $beforeB] = [$this->rows($a), $this->rows($b)];

            if ($this->names($own, $step)) {
                $refused = $this->api($a[$kind], $b[$kind], $own);
                if ($changes || ! $refused->isOk()) {
                    $this->assertContains($refused->getStatusCode(), [403, 404, 409, 422], "$name with a record of A: ".$refused->getContent());
                } else {
                    // Some pages ignore a record they cannot find and show the own list.
                    foreach ([...$this->ids($own), $a['partner'], $a['brand'], $a['professional']] as $id) {
                        $this->assertStringNotContainsString($id, (string) $refused->getContent(), "$name shows a record of A.");
                    }
                }
                $this->assertSame([$beforeA, $beforeB], [$this->rows($a), $this->rows($b)], "$name with a record of A changed something.");
            }
            if (! $changes) {
                $this->freezeTime();
            }
            $expected = $changes ? null : $this->web($b[$kind], $step);
            $answer = $this->api($a[$kind], $b[$kind], $step);
            $this->travelBack();
            $this->covered[$this->key($method)] = true;
            $this->assertTrue($answer->isSuccessful(), "$name: ".$answer->getStatusCode().' '.mb_substr((string) $answer->getContent(), 0, 600));
            $this->assertSame($b[$kind], $answer->headers->get(ActiveWorkspace::HEADER), $name);
            $this->assertSame($beforeA, $this->rows($a), "$name changed a workspace of A.");
            if ($changes) {
                $this->assertNotSame($beforeB, $this->rows($b), "$name changed nothing.");
            } else {
                $this->assertSame($expected->getStatusCode(), $answer->getStatusCode(), $name);
                // Paging links name the surface they were asked on, below the address of this environment.
                $root = trim(json_encode(url('/')), '"');
                $this->assertSame($this->content($expected), str_replace($root.'\/api\/app\/', $root.'\/', $this->content($answer)), "$name answers differently from the web surface.");
            }
            $twin = $this->web($a[$kind], $own);
            $this->assertTrue($twin->isSuccessful(), "$name on the web surface: ".$twin->getStatusCode());
            if (! $changes && $path !== '/workspace/entitlements') {
                $this->assertNotSame($this->content($twin), $this->content($answer), "$name cannot tell the two sets apart.");
            }
            $left->send($twin);
            $right->send($answer);
        }
        $this->assertFalse($right->valid());

        $all = [];
        foreach (Routes::getRoutes() as $route) {
            if ($route->getAction(ApiPath::ACTION) === true && in_array(WorkspaceContext::class, $route->gatherMiddleware(), true)) {
                foreach (array_diff($route->methods(), ['HEAD']) as $method) {
                    $all[] = $method.' '.Str::after($route->uri(), ApiPath::PREFIX.'/');
                }
            }
        }
        $this->assertGreaterThan(100, count($all));
        $this->assertSame([], array_values(array_diff($all, array_keys($this->covered))), 'These workspace routes have no step in this test.');
    }

    /** Without the time on Home: it comes from the database, so freezing the time here does not stop it. */
    private function content(TestResponse $answer): string
    {
        return preg_replace('/"clock":"[^"]+"/', '"clock":null', (string) $answer->getContent());
    }

    /**
     * Yields [workspace, method, address, data] and receives the answer. Values given as closures are made new for each request.
     *
     * @param  array{partner: string, brand: string, professional: string, name: string}  $set
     */
    private function scenario(array $set): Generator
    {
        $n = $set['name'];
        $uuid = fn () => (string) Str::uuid();
        $pdf = fn () => UploadedFile::fake()->createWithContent('agreement.pdf', "%PDF-1.4\n% Set $n\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

        // Connections between the Brand, the Partner and the professional.
        $invite = yield ['brand', 'POST', '/partner-invitations', ['email' => $this->user->email]];
        yield ['partner', 'POST', '/partnerships/accept', ['token' => explode('#', $invite->json('url'))[1], 'consent' => true]];
        $partnership = $this->control->table('partnerships')->where('brand_org_id', $set['brand'])->where('creator_org_id', $set['partner'])->value('id');
        yield ['brand', 'POST', '/partner-join-link', ['link_id' => null]];
        $link = $this->web($set['brand'], ['brand', 'GET', '/brand', []])->json('joinLink');
        yield ['professional', 'POST', '/join/accept', ['consent' => true], fn () => $this->post('/join/prepare', ['code' => $link['code']])];
        $joined = $this->control->table('partnerships')->where('brand_org_id', $set['brand'])->where('creator_org_id', $set['professional'])->value('id');

        // Leads and contacts.
        $lead = ['brand_name' => "Lead $n", 'currency' => 'PHP', 'value_minor' => '100', 'next_action_due' => '2027-06-01T09:00:00Z'];
        $entry = (yield ['partner', 'POST', '/pipeline', $lead])->json('id');
        yield ['partner', 'PATCH', "/pipeline/$entry", [...$lead, 'notes' => "Notes $n", 'version' => 1]];
        yield ['partner', 'POST', "/pipeline/$entry/stage", ['stage' => 'pitched', 'version' => 2]];
        yield ['partner', 'POST', "/pipeline/$entry/snooze", ['next_action_due' => '2027-07-01T09:00:00Z', 'version' => 3]];
        yield ['partner', 'POST', "/pipeline/$entry/activities", ['kind' => 'note', 'body' => "Activity $n", 'version' => 4]];
        $contact = (yield ['partner', 'POST', '/contacts', ['name' => "Contact $n"]])->json('id');
        yield ['partner', 'PATCH', "/contacts/$contact", ['name' => "Contact $n", 'notes' => 'Changed', 'version' => 1]];
        yield ['partner', 'POST', "/pipeline/$entry/contacts", ['contact_id' => $contact, 'version' => $this->version('pipeline_entries', $entry)]];
        $reminder = (yield ['partner', 'POST', '/reminders', ['title' => "Reminder $n", 'due_at' => '2027-06-01T09:00:00Z', 'pipeline_entry_id' => $entry]])->json('id');
        yield ['partner', 'PATCH', "/reminders/$reminder", ['title' => "Reminder $n", 'due_at' => '2027-06-02T09:00:00Z', 'version' => 1]];
        yield ['partner', 'POST', "/reminders/$reminder/complete", ['version' => 2]];
        $template = (yield ['partner', 'POST', '/outreach-templates', ['name' => "Template $n", 'body' => 'Hello']])->json('id')
            ?? $this->control->table('outreach_templates')->where('org_id', $set['partner'])->value('id');
        yield ['partner', 'PATCH', "/outreach-templates/$template", ['name' => "Template $n", 'body' => 'Changed', 'version' => 1]];

        // Follow-ups and schedules.
        $draft = ['recipient' => 'client@example.test', 'subject' => "Follow-up $n", 'body' => "Body $n"];
        $followUp = (yield ['partner', 'POST', '/automation/drafts', [...$draft, 'pipeline_entry_id' => $entry]])->json('id');
        yield ['partner', 'PATCH', "/automation/drafts/$followUp", [...$draft, 'version' => 1]];
        yield ['partner', 'POST', "/automation/drafts/$followUp/approve", ['version' => 2]];
        yield ['partner', 'GET', "/automation/drafts/$followUp/handoff?version=3", []];
        yield ['partner', 'POST', "/automation/drafts/$followUp/send", ['version' => 3]];
        yield ['partner', 'PUT', '/automation/preferences', ['version' => 0, 'timezone' => 'UTC', 'reminders' => true, 'weekly_digest' => true, 'follow_up_drafts' => true]];
        $weekly = ['name' => "Weekly $n", 'kind' => 'weekly_digest', 'weekday' => 1, 'local_time' => '09:00', 'consent' => true];
        $schedule = (yield ['partner', 'POST', '/automation/schedules', $weekly])->json('id');
        yield ['partner', 'PATCH', "/automation/schedules/$schedule", [...$weekly, 'weekday' => 2, 'version' => 1]];

        // Invoices and payments.
        $invoiceData = ['recipient_name' => "Client $n", 'currency' => 'USD', 'command_id' => $uuid, 'lines' => [['description' => "Line $n", 'quantity' => 1, 'unit_price_minor' => '500']]];
        $invoice = (yield ['professional', 'POST', '/finance/invoices', $invoiceData])->json('id');
        yield ['professional', 'PATCH', "/finance/invoices/$invoice", [...$invoiceData, 'version' => 1]];
        $payment = (yield ['professional', 'POST', '/finance/payments', ['currency' => 'USD', 'amount_minor' => '100', 'received_on' => '2026-12-01', 'evidence_reference' => "Evidence $n", 'command_id' => $uuid]])->json('id');
        $allocation = (yield ['professional', 'POST', "/finance/payments/$payment/allocate", ['version' => 1, 'invoice_id' => $invoice, 'invoice_version' => 2, 'amount_minor' => '10', 'command_id' => $uuid]])->json('id');

        // Public presence.
        yield ['partner', 'PUT', '/media-kit', ['title' => "Kit $n", 'bio' => 'About', 'published' => true, 'consent' => true, 'version' => 0]];
        $image = (yield ['partner', 'POST', '/media-kit/images', ['file' => fn () => $this->png($n), 'alt' => "Image $n"]])->json('id');
        yield ['partner', 'PATCH', "/media-kit/images/$image", ['alt' => "Image $n", 'caption' => 'Changed', 'version' => 1]];
        $leadLink = (yield ['partner', 'POST', '/lead-links', []])->json('id');

        // Client onboarding.
        $request = (yield ['partner', 'POST', '/onboarding-requests', ['pipeline_entry_id' => $entry, 'label' => "Onboarding $n"]])->json();
        $document = $this->document($request);
        yield ['partner', 'POST', "/onboarding-requests/{$request['id']}/documents/$document", []];
        yield ['partner', 'GET', "/onboarding-requests/{$request['id']}/documents/$document", []];

        // Brand campaigns, shared leads and incentives.
        $campaign = (yield ['brand', 'POST', '/brand/campaigns', ['title' => "Campaign $n"]])->json('id');
        yield ['brand', 'PATCH', "/brand/campaigns/$campaign/share", ['version' => 1, 'brief' => "Brief $n", 'due_date' => '2027-01-15', 'partner' => $partnership]];
        yield ['partner', 'PUT', '/partner-shared-profile', ['version' => 0, 'contact_name' => "Person $n"]];
        $this->control->table('pipeline_entries')->where('id', $entry)->update(['stage' => 'onboarded']);
        $registration = (yield ['partner', 'POST', '/lead-registrations', ['partnership' => $partnership, 'entry' => $entry, 'display_name' => "Shared $n", 'campaign' => $campaign]])->json('id');
        yield ['partner', 'PATCH', "/lead-registrations/$registration", ['version' => 1, 'display_name' => "Shared $n", 'summary' => 'Changed']];
        $incentive = (yield ['brand', 'POST', '/brand/incentives', ['title' => "Bonus $n"]])->json('id');
        yield ['brand', 'PATCH', "/brand/incentives/$incentive/share", ['version' => 1, 'title' => "Bonus $n", 'terms' => 'Paid within 30 days.', 'reward_type' => 'cash', 'amount_minor' => 200000,
            'currency' => 'PHP', 'rule_stage' => 'onboarded', 'leads_per_award' => 1, 'starts_on' => now()->subDay()->toDateString(), 'ends_on' => now()->addMonth()->toDateString(), 'audience' => [$partnership]]];
        $award = (yield ['partner', 'POST', "/partner/incentives/$incentive/claims", ['partnership' => $partnership, 'registrations' => [$registration]]])->json('id');
        yield ['brand', 'PATCH', "/brand/incentive-awards/$award/approve", ['version' => 1]];

        // Partner setup.
        yield ['partner', 'PUT', '/partner/enablement/profile', ['version' => 0, 'business_name' => "Studio $n"]];
        $bank = ['kind' => 'bank', 'bank_name' => 'BPI', 'holder_name' => "Studio $n", 'password' => 'password'];
        $payout = (yield ['partner', 'POST', '/partner/enablement/payout-methods', [...$bank, 'value' => '0123-4567-4821', 'preferred' => true]])->json('id');
        yield ['partner', 'PATCH', "/partner/enablement/payout-methods/$payout", [...$bank, 'branch' => 'Main', 'version' => 1]];
        yield ['partner', 'PUT', "/partner/enablement/shares/$partnership", ['profile' => true, 'method' => $payout]];
        yield ['brand', 'POST', "/brand/enablement/partners/$partnership/reveal", ['password' => 'password']];
        yield ['partner', 'PATCH', "/partner/enablement/payout-methods/$payout", [...$bank, 'value' => '9988-7766-5544', 'version' => 2]];
        yield ['brand', 'POST', "/brand/enablement/partners/$partnership/acknowledge", []];
        $contract = (yield ['brand', 'POST', '/brand/enablement/templates', ['file' => $pdf]])->json('id');
        $submission = (yield ['partner', 'POST', "/partner/enablement/contracts/$partnership", ['template' => $contract, 'file' => $pdf]])->json('id');
        yield ['brand', 'POST', "/brand/enablement/submissions/$submission/accept", ['version' => 1]];

        // Platform support, asked for by an operator and decided by the workspace.
        $grant = $this->supportRequest($set['partner']);
        yield ['partner', 'POST', "/workspace/support-access/$grant", ['expected_version' => 1, 'decision' => 'approve']];

        // Every page and export, now that both sets hold data.
        foreach (['/workspace/support-access', '/partner/home', '/partner', '/partner/leads', "/partner/leads?entry=$entry", '/pipeline', "/pipeline?entry=$entry", "/pipeline/$entry", '/partner/contacts', '/crm', '/crm/exports/contacts',
            '/partner/outreach-templates', '/outreach-templates', '/partner/onboarding', '/onboarding-requests', '/partner/media-kit', '/public-presence', "/media-kit/images/$image", '/automation',
            '/partner/brand-sharing', '/partner/campaigns', "/partner/campaigns/$campaign", '/partner/incentives', "/partner/incentives/$incentive", '/partner/enablement',
            "/partner/enablement/brands/$partnership", "/enablement/files/submission/$submission"] as $page) {
            yield ['partner', 'GET', $page, []];
        }
        foreach (['/brand', '/brand/home', "/brand/partners/$partnership", '/brand/lead-registrations', "/brand/lead-registrations/$registration", '/brand/campaigns', "/brand/campaigns/$campaign",
            '/brand/incentives', '/brand/enablement', "/brand/enablement?partner=$partnership", "/enablement/files/template/$contract"] as $page) {
            yield ['brand', 'GET', $page, []];
        }
        foreach (['/professional', '/professional/home', '/professional/exports/invoices', '/professional/leads', '/professional/contacts', '/professional/onboarding', '/professional/profile', '/professional/brand-sharing',
            '/professional/outreach-templates', '/professional/automation', '/professional/finance/invoices', '/professional/finance/payments', '/workspace/entitlements', '/finance/payments', '/finance/invoices',
            "/finance/invoices/$invoice"] as $page) {
            yield ['professional', 'GET', $page, []];
        }

        // Endings and removals.
        yield ['professional', 'POST', "/finance/allocations/$allocation/reverse", ['reason' => 'Mistake', 'command_id' => $uuid]];
        yield ['professional', 'POST', "/finance/invoices/$invoice/void", ['version' => fn () => $this->version('invoice_drafts', $invoice), 'command_id' => $uuid]];
        yield ['brand', 'POST', "/brand/incentives/$incentive/end", ['version' => $this->version('incentives', $incentive)]];
        yield ['partner', 'POST', "/onboarding-requests/{$request['id']}/revoke", ['version' => $this->version('onboarding_requests', $request['id'])]];
        yield ['partner', 'DELETE', "/partner/enablement/payout-methods/$payout", ['version' => $this->version('partner_payout_methods', $payout), 'password' => 'password']];
        yield ['partner', 'DELETE', "/lead-links/$leadLink", []];
        yield ['partner', 'DELETE', "/media-kit/images/$image", ['version' => 2]];
        yield ['partner', 'DELETE', "/automation/schedules/$schedule", ['version' => 2]];
        yield ['partner', 'DELETE', "/outreach-templates/$template", ['version' => 2]];
        yield ['partner', 'DELETE', "/lead-registrations/$registration", ['version' => $this->version('lead_registrations', $registration)]];
        yield ['partner', 'DELETE', "/reminders/$reminder", ['version' => 3]];
        yield ['partner', 'DELETE', "/pipeline/$entry/contacts", ['contact_id' => $contact, 'version' => $this->version('pipeline_entries', $entry)]];
        yield ['partner', 'POST', '/contacts/bulk', ['action' => 'delete', 'items' => [['id' => $contact, 'version' => $this->version('brand_contacts', $contact)]]]];
        $spare = (yield ['partner', 'POST', '/pipeline', [...$lead, 'brand_name' => "Spare $n"]])->json('id');
        yield ['partner', 'DELETE', "/pipeline/$spare", ['version' => 1]];
        yield ['brand', 'DELETE', '/partner-join-link', ['link_id' => $link['id']]];
        yield ['brand', 'DELETE', "/partnerships/$joined", []];
        $second = (yield ['brand', 'POST', '/partner-invitations', ['email' => 'someone-'.Str::lower($n).'@example.test']])->json('id');
        yield ['brand', 'DELETE', "/partner-invitations/$second", []];
        yield ['partner', 'PATCH', '/workspace', ['name' => "Renamed $n"]];
    }

    /** @return array{partner: string, brand: string, professional: string, name: string} */
    private function workspaces(string $name): array
    {
        $set = [
            'partner' => app(Workspaces::class)->create($this->user->id, "Partner $name"),
            'brand' => BrandFixture::create($this->user->id, "Brand $name ".Str::random(6), $this->control),
            'professional' => app(Workspaces::class)->create($this->user->id, "Professional $name", experience: 'professional'),
            'name' => $name,
        ];
        $quotas = array_fill_keys(['pipeline_entries', 'brand_contacts', 'reminders', 'onboarding_requests', 'outreach_templates', 'invoice_drafts', 'manual_payments'], 50);
        $this->asOperator('{directory.read,plans.assign}')->postJson('/admin/assignments', ['workspace' => $set['professional'], 'expected_version' => 0, 'name' => 'Synthetic '.Str::uuid(),
            'reason' => 'Synthetic acceptance activation', 'starts_at' => now()->subDay()->toIso8601String(), 'ends_at' => now()->addDay()->toIso8601String(), 'quotas' => $quotas])->assertOk();

        return $set;
    }

    private function asOperator(string $permissions): static
    {
        $operator = User::factory()->create();
        $this->control->table('platform_grants')->insert(['user_id' => $operator->id, 'permissions' => $permissions]);
        $this->control->table('users')->where('id', $operator->id)->update(['admin_totp_secret' => encrypt('JBSWY3DPEHPK3PXP'), 'admin_totp_confirmed_at' => now()]);

        return $this->actingAs($operator->refresh())->withSession(['platform_mfa' => ['user' => $operator->id, 'version' => 1, 'until' => time() + 900]]);
    }

    private function supportRequest(string $workspace): string
    {
        return $this->asOperator('{support.request}')->postJson('/admin/support-access', ['workspace' => $workspace, 'purpose' => 'Synthetic support check', 'hours' => 4, 'resources' => ['pipeline_entries']])
            ->assertCreated()->json('id');
    }

    /** A file sent by the client, waiting for its scan. */
    private function document(array $request): string
    {
        $this->postJson('/onboarding/session', ['token' => explode('token=', $request['url'])[1]])->assertOk();
        $document = $this->postJson("/onboarding/form/{$request['id']}/documents", ['version' => 1, 'file' => UploadedFile::fake()->createWithContent('note.txt', 'Synthetic note '.$request['id'])])->assertCreated()->json('id');
        $this->control->table('onboarding_documents')->where('id', $document)->update(['scan_state' => 'pending']);

        return $document;
    }

    private function png(string $text): UploadedFile
    {
        $image = imagecreatetruecolor(60, 20);
        imagestring($image, 5, 2, 2, $text, imagecolorallocate($image, 255, 255, 255));
        ob_start();
        imagepng($image);

        return UploadedFile::fake()->createWithContent('work.png', (string) ob_get_clean());
    }

    private function version(string $table, string $id): int
    {
        return (int) $this->control->table($table)->where('id', $id)->value('version');
    }

    private function web(string $workspace, array $step): TestResponse
    {
        // One lead on its own exists on the API only: there, the session on the same workspace is the comparison.
        return $step[1] === 'GET' && str_starts_with($step[2], '/pipeline/') ? $this->api($workspace, $workspace, $step) : $this->perform($workspace, $step, '', []);
    }

    private function api(string $session, string $header, array $step): TestResponse
    {
        return $this->perform($session, $step, '/'.ApiPath::PREFIX, [ActiveWorkspace::HEADER => $header]);
    }

    private function perform(string $session, array $step, string $prefix, array $headers): TestResponse
    {
        [, $method, $path, $data] = $step;
        $this->actingAs($this->user)->withSession(['active_org_id' => $session]);
        if (isset($step[4])) {
            $step[4]();
        }
        array_walk_recursive($data, function (&$value): void {
            $value = $value instanceof Closure ? $value() : $value;
        });
        $response = $this->json($method, $prefix.$path, $data, $headers);
        $this->assertSame($session, session('active_org_id'));

        return $response;
    }

    /** Whether the step of A names a record of A, so that it must be refused in B. */
    private function names(array $own, array $step): bool
    {
        return array_diff($this->ids($own), $this->ids($step)) !== [];
    }

    /** @return list<string> */
    private function ids(array $step): array
    {
        preg_match_all('/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/', $step[2].json_encode($step[3]), $found);

        return $found[0];
    }

    private function key(string $method): string
    {
        return $method.' '.Str::after($this->app['router']->current()->uri(), ApiPath::PREFIX.'/');
    }

    /** One checksum per table of all rows that name one of the workspaces, in any column. */
    private function fingerprintQuery(): string
    {
        $columns = $this->control->select("SELECT c.table_name AS name, string_agg(quote_ident(c.column_name), ',') AS columns
            FROM information_schema.columns c JOIN information_schema.tables t USING (table_schema, table_name)
            WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE' AND c.data_type = 'uuid' AND (c.column_name ~ '(^|_)org_id$' OR (c.table_name = 'organizations' AND c.column_name = 'id'))
            GROUP BY c.table_name ORDER BY c.table_name");
        $this->tables = count($columns);

        return implode(' UNION ALL ', array_map(fn ($table) => "SELECT '$table->name' AS name, md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) AS sum FROM \"$table->name\" t WHERE "
            .implode(' OR ', array_map(fn ($column) => "$column = ANY(:orgs::uuid[])", explode(',', $table->columns))), $columns));
    }

    /** @return array<string, string> */
    private function rows(array $set): array
    {
        $orgs = "'{".implode(',', [$set['partner'], $set['brand'], $set['professional']])."}'";

        return array_column($this->control->select(str_replace(':orgs', $orgs, $this->fingerprint)), 'sum', 'name');
    }
}
