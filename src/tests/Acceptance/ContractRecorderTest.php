<?php

namespace Tests\Acceptance;

use App\Http\ApiPath;
use App\Http\ApiRoutes;
use App\Models\User;
use App\Services\Authenticator;
use App\Services\Workspaces;
use App\Tenancy\ActiveWorkspace;
use App\Tenancy\TenantContext;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route as Routes;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Support\BrandFixture;
use Tests\Support\ContractRecording;

/**
 * Records the contracts of the API: what every open endpoint of ApiRoutes answers, under the real runtime role.
 *
 * src/scripts/check-contracts.py runs it with CONTRACTS_OUTPUT and compares the result with contracts/fixtures. Without
 * that variable nothing is written, but every answer is still recorded and checked for values that would not be stable.
 * contracts/manifest.json lists the scenarios each endpoint needs.
 *
 * All IDs are random on purpose. Every time that an answer can contain is seeded, and lies in the past or in 2099.
 */
class ContractRecorderTest extends AcceptanceCase
{
    private const NEW_LEAD = ['brand_name' => 'Dune Studio', 'value_minor' => '150000', 'currency' => 'PHP'];

    private ContractRecording $recording;

    private ?User $user = null;

    private User $owner;

    private User $viewer;

    /** An owner with two workspaces of its own. */
    private User $several;

    private string $org;

    /** A suspended workspace, and one the owner was removed from. */
    private string $suspended;

    private string $revoked;

    private string $foreign;

    private string $foreignLead;

    private string $lead;

    private string $partnership;

    /** @var array<string, User> Accounts that are refused before any workspace is looked at */
    private array $refused = [];

    protected function setUp(): void
    {
        parent::setUp();
        // The clock of the limits stands still, so that waiting times do not depend on the speed of this test.
        $this->freezeTime();
        // Settings that change an answer and that an environment file could set.
        config(['app.debug' => false, 'uploads.enabled' => true, 'staging.enabled' => false,
            'services.google' => ['client_id' => 'x', 'client_secret' => 'x', 'redirect' => 'https://example.test/callback']]);
        $this->recording = new ContractRecording;
    }

    public function test_it_records_every_open_endpoint(): void
    {
        $this->seedAccounts();
        $this->seedLeads();
        $this->signIn();
        $this->signOut();
        $this->authenticator();
        $this->sessionContext();
        $this->enterWorkspace();
        $this->selectWorkspace();
        $this->listLeads();
        $this->readLead();
        $this->createLead();
        $this->updateLead();
        $this->moveLead();

        $folders = array_map(ContractRecording::folder(...), ApiRoutes::OPEN);
        $this->assertSame($folders, array_values(array_unique($folders)), 'Two endpoints would share a folder.');
        $this->assertEqualsCanonicalizing($folders, $this->recording->folders(), 'Every open endpoint needs recorded scenarios.');
        if ($output = getenv('CONTRACTS_OUTPUT')) {
            $this->recording->write($output);
        }
    }

    /** `workspace_mismatch` needs a second workspace in the address, which only file downloads accept. */
    public function test_no_open_endpoint_can_answer_with_a_workspace_mismatch(): void
    {
        $files = array_filter(iterator_to_array(Routes::getRoutes(), false), fn (Route $route) => $route->getAction(ApiPath::ACTION) === true
            && $route->getAction(ActiveWorkspace::FILE) === true && app(ApiRoutes::class)->allows($route));
        $this->assertSame([], array_values(array_map(fn (Route $route) => $route->uri(), $files)), 'Record a workspace-mismatch scenario for this file route, then change this test.');
    }

    private function signIn(): void
    {
        $endpoint = 'POST login';
        $login = fn (User $user, string $password = 'password') => ['email' => $user->email, 'password' => $password];
        $send = fn (string $scenario, array $body) => $this->record($endpoint, $scenario, '/login', $body);

        $this->as(null);
        $send('success', $login($this->owner));
        $this->as(null);
        $send('email-unverified', $login($this->refused['email-unverified']));
        config(['security.owner_mfa' => true]);
        $this->as(null);
        $send('authenticator-check', $login($this->enrolled()[0]));
        config(['security.owner_mfa' => false]);
        $this->as(null);
        $send('wrong-password', $login($this->owner, 'wrong'));
        $send('validation-failed', ['email' => 'not-an-address']);
        $send('account-suspended', $login($this->refused['account-suspended']));
        $this->repeat(fn () => $this->json('POST', '/api/app/login', $login($this->owner, 'wrong')), 5);
        $this->record($endpoint, 'locked-out', '/login', $login($this->owner), fresh: false);
        $this->limited($endpoint, '/login', []);
        $this->tokenMissing($endpoint, '/login', $login($this->owner));
        $this->as($this->owner);
        $send('already-signed-in', $login($this->owner));
    }

    private function signOut(): void
    {
        $this->as($this->owner);
        $this->record('POST logout', 'success', '/logout');
        $this->as(null);
        $this->record('POST logout', 'already-signed-out', '/logout');
        $this->as($this->owner);
        $this->tokenMissing('POST logout', '/logout', []);
        $this->as($this->refused['account-suspended']);
        $this->record('POST logout', 'account-suspended', '/logout');
    }

    private function authenticator(): void
    {
        config(['security.owner_mfa' => true]);
        foreach ([
            ['POST account/authenticator/verify', '/account/authenticator/verify', 'code', '123456', '000000'],
            ['POST account/authenticator/recover', '/account/authenticator/recover', 'recovery_code', 'ABCDE-FGHJK', 'AAAAA-AAAAA'],
        ] as [$endpoint, $path, $field, $shown, $wrong]) {
            [$user, $code, $recovery] = $this->enrolled();
            $this->as($user);
            $this->record($endpoint, 'success', $path, [$field => $field === 'code' ? $code : $recovery], shown: [$field => $shown]);
            [$user] = $this->enrolled();
            $this->as($user);
            $this->record($endpoint, 'wrong-code', $path, [$field => $wrong]);
            $this->record($endpoint, 'validation-failed', $path);
            $this->repeat(fn () => $this->json('POST', '/api/app'.$path, [$field => $wrong]), 5);
            $this->record($endpoint, 'locked-out', $path, [$field => $wrong], fresh: false);
            $this->limited($endpoint, $path, []);
            $this->tokenMissing($endpoint, $path, [$field => $wrong]);
            if ($field === 'code') {
                $this->as($this->owner);
                $this->record($endpoint, 'not-set-up', $path, [$field => $wrong]);
            }
            $this->refusals($endpoint, $path, [$field => $wrong], ['signed-out', 'email-unverified', 'account-suspended']);
        }
        config(['security.owner_mfa' => false]);
    }

    private function sessionContext(): void
    {
        $show = fn (string $scenario, ?string $workspace = null) => $this->record('GET session/context', $scenario, '/session/context', workspace: $workspace);
        $this->as($this->owner);
        $show('success', $this->org);
        $show('membership-revoked', $this->revoked);
        $show('workspace-suspended', $this->suspended);
        $show('workspace-required', 'not-a-workspace');
        $this->as($this->several);
        $show('choose-workspace');

        [$professional, $workspace] = $this->professional();
        $this->as($professional);
        $show('plan-pending', $workspace);
        $this->plan($workspace, 1, ['pipeline_entries' => 50, 'brand_contacts' => 100]);
        $show('plan-active', $workspace);

        $this->as($this->owner, ['google_pending' => ['subject' => 'synthetic', 'email' => $this->owner->email, 'user' => $this->owner->id, 'portal' => null, 'until' => time() + 600]]);
        $show('google-link', $this->org);
        $this->as($this->owner, ['partnership_token' => ['encrypted' => encrypt(str_repeat('a', 64)), 'expires' => time() + 900]]);
        $show('invitation', $this->org);
        $waiting = $this->person('Bea Brand');
        $this->change($waiting, ['registration_workspace_id' => (string) Str::uuid(), 'registration_workspace_kind' => 'brand']);
        $this->as($waiting);
        $show('brand-request');

        config(['security.owner_mfa' => true]);
        $this->as($this->owner);
        $show('authenticator-setup', $this->org);
        $this->as($this->enrolled()[0]);
        $show('authenticator-check');
        config(['security.owner_mfa' => false]);
        $this->as($this->refused['email-unverified']);
        $show('email-unverified');
        $this->as($this->refused['account-closing']);
        $show('account-closing');
        $this->refusals('GET session/context', '/session/context', [], ['signed-out', 'account-suspended']);
    }

    private function enterWorkspace(): void
    {
        [$endpoint, $path] = ['POST workspace/enter', '/workspace/enter'];
        $this->as($this->owner);
        $this->record($endpoint, 'success', $path, ['workspace_id' => $this->org]);
        $this->record($endpoint, 'validation-failed', $path, ['workspace_id' => 'not-a-workspace']);
        $this->namedWorkspaces($endpoint, $path, 'workspace_id');
        $this->limited($endpoint, $path, ['workspace_id' => 'not-a-workspace']);
        $this->tokenMissing($endpoint, $path, ['workspace_id' => $this->org]);
        $this->as($this->several);
        $this->record($endpoint, 'choose-workspace', $path);

        // The first workspace makes its creator an owner, who then needs an authenticator before seeing it.
        $registered = $this->person('Rae Registered');
        $this->change($registered, ['registration_workspace_id' => (string) Str::uuid(), 'registration_workspace_kind' => 'creator', 'registration_workspace_experience' => 'partner']);
        config(['security.owner_mfa' => true]);
        $this->as($registered);
        $this->record($endpoint, 'authenticator-setup', $path);
        config(['security.owner_mfa' => false]);
        $this->refusals($endpoint, $path, ['workspace_id' => $this->org]);
    }

    private function selectWorkspace(): void
    {
        [$endpoint, $path] = ['POST workspace/select', '/workspace/select'];
        $this->as($this->owner);
        $this->record($endpoint, 'success', $path, ['org_id' => $this->org]);
        $this->record($endpoint, 'validation-failed', $path);
        $this->namedWorkspaces($endpoint, $path, 'org_id');
        $this->tokenMissing($endpoint, $path, ['org_id' => $this->org]);
        $this->refusals($endpoint, $path, ['org_id' => $this->org]);
    }

    private function listLeads(): void
    {
        $list = fn (string $scenario, string $query = '', ?string $workspace = null) => $this->record('GET pipeline', $scenario, '/pipeline'.$query, workspace: $workspace ?? $this->org);
        $unknown = (string) Str::uuid();
        $paged = $this->workspace($this->owner, 'Paged Studio');
        foreach (range(1, 27) as $number) {
            $this->lead($paged, $number, ['brand_name' => sprintf('Paged lead %02d', $number)]);
        }
        $this->as($this->owner);
        $list('success');
        $list('selected', '?entry='.$this->lead);
        $list('filtered', '?q=aster&stage=negotiating&due=1');
        $list('empty', workspace: $this->workspace($this->owner, 'Empty Studio'));
        $cursor = $list('first-page', workspace: $paged)->json('nextCursor');
        $list('last-page', '?cursor='.$cursor, $paged);
        // By brand, because random IDs would decide between leads without a next action.
        $list('sorted', '?sort=brand&direction=desc');
        $list('sorted-first-page', '?sort=brand', $paged);
        $list('validation-failed', '?stage=unknown&cursor=x&sort=unknown&direction=up');
        $list('not-found', '?entry='.$unknown);
        $list('not-found-foreign', '?entry='.$this->foreignLead);
        $list('cursor-not-found', '?cursor='.$unknown.'.MQ');
        $list('cursor-not-found-foreign', '?cursor='.$this->foreignLead.'.MQ');
        $this->as($this->viewer);
        $list('read-only');
        $this->workspaceRefusals('GET pipeline', '/pipeline');
    }

    private function readLead(): void
    {
        $read = fn (string $scenario, string $lead) => $this->record('GET pipeline/{entry}', $scenario, '/pipeline/'.$lead, workspace: $this->org);
        $this->as($this->owner);
        $read('success', $this->lead);
        $read('minimal', $this->lead($this->org, 4, ['brand_name' => 'Elm Paper']));
        $read('not-found', (string) Str::uuid());
        $read('not-found-foreign', $this->foreignLead);
        $this->as($this->viewer);
        $read('read-only', $this->lead);
        $this->workspaceRefusals('GET pipeline/{entry}', '/pipeline/'.$this->lead);
    }

    private function createLead(): void
    {
        $create = fn (string $scenario, array $body, ?string $workspace = null) => $this->record('POST pipeline', $scenario, '/pipeline', $body, $workspace ?? $this->org);
        $full = $this->workspace($this->owner, 'Full Studio');
        $this->plan($full, 1, ['pipeline_entries' => 0]);
        $member = $this->person('Mia Member');
        $this->join($this->org, $member, 'member');

        $this->as($this->owner);
        $create('success', self::NEW_LEAD);
        $create('registered', [...self::NEW_LEAD, 'register_with' => $this->partnership]);
        $create('validation-failed', ['brand_name' => '', 'value_minor' => 5, 'currency' => 'php', 'contact_email' => 'not-an-address', 'next_action_due' => 'soon']);
        $create('brand-unavailable', [...self::NEW_LEAD, 'register_with' => (string) Str::uuid()]);
        $create('quota-exceeded', self::NEW_LEAD, $full);
        $this->as($member);
        $create('registration-refused', [...self::NEW_LEAD, 'register_with' => $this->partnership]);
        [$professional, $workspace] = $this->professional();
        $this->as($professional);
        $create('plan-inactive', self::NEW_LEAD, $workspace);
        $this->as($this->viewer);
        $create('read-only', self::NEW_LEAD);
        $this->workspaceRefusals('POST pipeline', '/pipeline', self::NEW_LEAD);
    }

    private function updateLead(): void
    {
        $this->changeLead('PATCH pipeline/{entry}', '', [...self::NEW_LEAD, 'contact_name' => 'Dee Dune', 'contact_email' => 'dee@example.test', 'notes' => 'Updated.', 'next_action_due' => '2099-01-01T09:00:00Z'],
            ['brand_name' => '', 'value_minor' => 5, 'currency' => 'php']);
    }

    private function moveLead(): void
    {
        $this->changeLead('POST pipeline/{entry}/stage', '/stage', ['stage' => 'repeat-client'], ['stage' => 'unknown', 'version' => 0]);
    }

    /** Both changes of a lead take its version and are refused for the same reasons. */
    private function changeLead(string $endpoint, string $suffix, array $change, array $invalid): void
    {
        $lead = $this->lead($this->org, 5, ['brand_name' => 'Fir Supply']);
        $send = fn (string $scenario, string $lead, array $body) => $this->record($endpoint, $scenario, '/pipeline/'.$lead.$suffix, $body, $this->org);
        $current = [...$change, 'version' => 1];
        $this->as($this->owner);
        $send('success', $lead, $current);
        $send('version-conflict', $lead, $current);
        $send('validation-failed', $lead, $invalid);
        $send('version-missing', $lead, $change);
        $send('not-found', (string) Str::uuid(), $current);
        $send('not-found-foreign', $this->foreignLead, $current);
        $this->as($this->viewer);
        $send('read-only', $lead, [...$change, 'version' => 2]);
        $this->workspaceRefusals($endpoint, '/pipeline/'.$lead.$suffix, [...$change, 'version' => 2]);
    }

    /** The workspace is part of the body: a suspended one, one the account was removed from and one it never saw. */
    private function namedWorkspaces(string $endpoint, string $path, string $field): void
    {
        foreach (['workspace-suspended' => $this->suspended, 'membership-revoked' => $this->revoked, 'workspace-foreign' => $this->foreign, 'workspace-unknown' => (string) Str::uuid()] as $scenario => $workspace) {
            $this->record($endpoint, $scenario, $path, [$field => $workspace]);
        }
    }

    /** What every request about a workspace can be refused for, before its own rules apply. */
    private function workspaceRefusals(string $endpoint, string $path, array $body = []): void
    {
        $this->as($this->owner);
        $this->record($endpoint, 'workspace-required', $path, $body);
        foreach (['workspace-suspended' => $this->suspended, 'membership-revoked' => $this->revoked, 'workspace-foreign' => $this->foreign, 'workspace-unknown' => (string) Str::uuid()] as $scenario => $workspace) {
            $this->record($endpoint, $scenario, $path, $body, $workspace);
        }
        if (! str_starts_with($endpoint, 'GET ')) {
            $this->tokenMissing($endpoint, $path, $body, $this->org);
        }
        $this->refusals($endpoint, $path, $body, workspace: $this->org);
    }

    /** @param  list<string>  $scenarios */
    private function refusals(string $endpoint, string $path, array $body, array $scenarios = ['signed-out', 'email-unverified', 'owner-mfa-required', 'account-closing', 'account-suspended'], ?string $workspace = null): void
    {
        foreach ($scenarios as $scenario) {
            $enforced = config('security.owner_mfa');
            config(['security.owner_mfa' => $scenario === 'owner-mfa-required' || $enforced]);
            $this->as(match ($scenario) {
                'signed-out' => null,
                'owner-mfa-required' => $this->owner,
                default => $this->refused[$scenario],
            });
            $this->record($endpoint, $scenario, $path, $body, $workspace);
            config(['security.owner_mfa' => $enforced]);
        }
    }

    /** The check of the token is off in tests, except here. */
    private function tokenMissing(string $endpoint, string $path, array $body, ?string $workspace = null): void
    {
        $this->app->instance('env', 'local');
        $this->record($endpoint, 'csrf-expired', $path, $body, $workspace);
        $this->app->instance('env', 'testing');
    }

    /** Sends an invalid request until the limit of the route refuses it. */
    private function limited(string $endpoint, string $path, array $body): void
    {
        Cache::flush();
        $status = 0;
        for ($sent = 0; $sent < 50 && $status !== 429; $sent++) {
            $status = $this->json('POST', '/api/app'.$path, $body)->getStatusCode();
        }
        $this->record($endpoint, 'rate-limited', $path, $body, fresh: false);
    }

    private function repeat(callable $request, int $times): void
    {
        Cache::flush();
        for ($sent = 0; $sent < $times; $sent++) {
            $request();
        }
    }

    /** @param  bool  $fresh  Starts with unused limits
     * @param  array<string, mixed>|null  $shown  The body to write down, when the real one differs in every run */
    private function record(string $endpoint, string $scenario, string $path, array $body = [], ?string $workspace = null, bool $fresh = true, ?array $shown = null): TestResponse
    {
        if ($fresh) {
            Cache::flush();
        }
        $response = $this->json(explode(' ', $endpoint)[0], '/api/app'.$path, $body, $workspace === null ? [] : [ActiveWorkspace::HEADER => $workspace]);
        $this->recording->add($endpoint, $scenario, $path, $workspace, $shown ?? $body, $response, $this->user?->id);

        return $response;
    }

    /** A new session, signed in as this account or as nobody. */
    private function as(?User $user, array $session = []): void
    {
        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->user = $user;
        if ($user !== null) {
            $this->actingAs($user->refresh())->withSession($session);
        }
    }

    private function seedAccounts(): void
    {
        $this->owner = $this->person('Olive Owner');
        $this->viewer = $this->person('Vera Viewer');
        $this->several = $this->person('Sam Several');
        $stranger = $this->person('Stan Stranger');
        $this->org = $this->workspace($this->owner, 'Sample Studio');
        $this->join($this->org, $this->viewer, 'viewer');
        $this->workspace($this->several, 'First Studio');
        $this->workspace($this->several, 'Second Studio');
        $this->foreign = $this->workspace($stranger, 'Foreign Studio');
        $this->suspended = $this->workspace($stranger, 'Suspended Studio');
        $this->join($this->suspended, $this->owner, 'member');
        $this->revoked = $this->workspace($stranger, 'Former Studio');
        $this->join($this->revoked, $this->owner, 'member', revoked: true);
        $this->control->table('platform_suspensions')->insert(['subject' => 'workspace', 'org_id' => $this->suspended, 'reason' => 'Synthetic review', 'suspended_by' => $stranger->id]);

        foreach (['email-unverified', 'account-closing', 'account-suspended'] as $reason) {
            $this->refused[$reason] = $user = $this->person('Remy Refused', verified: $reason !== 'email-unverified');
            $this->join($this->org, $user, 'member');
        }
        $this->control->table('privacy_closure_requests')->insert(['id' => (string) Str::uuid(), 'scope' => 'account', 'user_id' => $this->refused['account-closing']->id, 'requested_by' => $this->refused['account-closing']->id,
            'subject_label' => 'Synthetic', 'reason' => 'Synthetic closure', 'manifest' => '{}', 'manifest_hash' => str_repeat('a', 64)]);
        $this->control->table('platform_suspensions')->insert(['subject' => 'account', 'user_id' => $this->refused['account-suspended']->id, 'reason' => 'Synthetic review', 'suspended_by' => $stranger->id]);
        $this->foreignLead = $this->lead($this->foreign, 1, ['brand_name' => 'Foreign lead']);
    }

    /** One lead with every nested part filled, because a schema cannot be checked against an empty list. */
    private function seedLeads(): void
    {
        $this->lead = $this->lead($this->org, 1, ['brand_name' => 'Aster Coffee', 'contact_name' => 'Ana Cruz', 'contact_email' => 'ana@example.test', 'notes' => 'Met at a fair.',
            'stage' => 'negotiating', 'value_minor' => '2500000', 'next_action_due' => '2026-02-01T09:00:00Z']);
        $this->lead($this->org, 2, ['brand_name' => 'Birch Travel', 'currency' => 'USD', 'value_minor' => '999999999999999999', 'stage' => 'pitched']);
        $this->lead($this->org, 3, ['brand_name' => 'Cedar Books', 'stage' => 'lost', 'value_minor' => '0']);
        foreach ([['created', 'Lead captured.'], ['note', 'Asked for rates.']] as $minute => [$kind, $body]) {
            $this->control->table('pipeline_activities')->insert(['id' => (string) Str::uuid(), 'org_id' => $this->org, 'pipeline_entry_id' => $this->lead, 'actor_id' => $this->owner->id,
                'kind' => $kind, 'body' => $body, 'occurred_at' => sprintf('2026-01-10T10:%02d:00Z', $minute)]);
        }
        $this->control->table('onboarding_requests')->insert(['id' => (string) Str::uuid(), 'org_id' => $this->org, 'pipeline_entry_id' => $this->lead, 'label' => 'Aster onboarding',
            'token_hash' => hash('sha256', Str::random()), 'expires_at' => '2026-01-19T08:00:00Z', 'created_at' => '2026-01-12T08:00:00Z']);

        $brandOwner = $this->person('Bo Brand');
        $brand = BrandFixture::create($brandOwner->id, 'Sample Brand', $this->control);
        $invitation = (string) Str::uuid();
        $this->partnership = (string) Str::uuid();
        $parties = ['brand_org_id' => $brand, 'creator_org_id' => $this->org];
        $this->control->table('partner_invitations')->insert(['id' => $invitation, 'brand_org_id' => $brand, 'recipient_email' => 'invited@example.test',
            'token_hash' => hash('sha256', Str::random()), 'status' => 'accepted', 'expires_at' => '2026-01-14T08:00:00Z', 'created_at' => '2026-01-07T08:00:00Z']);
        $this->control->table('partnerships')->insert([...$parties, 'id' => $this->partnership, 'brand_name' => 'Sample Brand', 'creator_name' => 'Sample Studio',
            'invitation_id' => $invitation, 'accepted_at' => '2026-01-08T08:00:00Z']);
        $campaign = (string) Str::uuid();
        $this->control->table('campaigns')->insert(['id' => $campaign, 'org_id' => $brand, 'title' => 'Spring launch', 'brief' => 'Synthetic brief', 'due_date' => '2026-01-20', 'partnership_id' => $this->partnership, 'shared_at' => '2026-01-08T09:00:00Z']);
        $this->control->table('lead_registrations')->insert([...$parties, 'id' => (string) Str::uuid(), 'partnership_id' => $this->partnership, 'pipeline_entry_id' => $this->lead, 'campaign_id' => $campaign, 'campaign_linked_at' => '2026-01-09T09:00:00Z',
            'display_name' => 'Aster Coffee', 'stage' => 'negotiating', 'registered_by' => $this->owner->id, 'registered_at' => '2026-01-09T08:00:00Z', 'shared_updated_at' => '2026-01-09T08:00:00Z']);

        // One delivered cash reward, one delivered other reward and one that is still to come.
        foreach ([['cash', 'fulfilled'], ['non_cash', 'fulfilled'], ['cash', 'approved']] as [$type, $state]) {
            $incentive = (string) Str::uuid();
            $cash = $type === 'cash';
            $this->control->table('incentives')->insert(['id' => $incentive, 'org_id' => $brand, 'title' => 'Referral reward', 'terms' => 'Synthetic terms', 'reward_type' => $type, 'amount_minor' => $cash ? 50000 : null,
                'currency' => $cash ? 'PHP' : null, 'reward_text' => $cash ? '' : 'Gift box', 'starts_on' => '2026-01-01', 'ends_on' => '2026-01-31', 'state' => 'shared', 'shared_at' => '2026-01-01T08:00:00Z', 'created_by' => $brandOwner->id]);
            $this->control->table('incentive_partners')->insert([...$parties, 'incentive_id' => $incentive, 'partnership_id' => $this->partnership]);
            $this->control->table('incentive_awards')->insert([...$parties, 'id' => (string) Str::uuid(), 'incentive_id' => $incentive, 'partnership_id' => $this->partnership, 'state' => $state, 'amount_minor' => $cash ? 50000 : null,
                'claimed_by' => $this->owner->id, 'decided_by' => $brandOwner->id, 'decided_at' => '2026-01-15T08:00:00Z', 'fulfilled_on' => $state === 'fulfilled' ? '2026-01-16' : null]);
        }
    }

    private function person(string $name, bool $verified = true): User
    {
        return User::factory()->create(['name' => $name, ...($verified ? [] : ['email_verified_at' => null])]);
    }

    /** @return array{User, string, string} The account, its current code and one recovery code */
    private function enrolled(): array
    {
        $user = $this->person('Ada Authenticator');
        $this->workspace($user, 'Guarded Studio');
        $service = app(Authenticator::class);
        $secret = $service->secret();
        $this->change($user, ['admin_totp_secret' => encrypt($secret), 'admin_totp_confirmed_at' => now()]);
        $codes = $service->recoveryCodes();
        app(TenantContext::class)->run($user->id, null, fn () => DB::select('SELECT app_account_set_recovery_codes(?::text[])', ['{'.implode(',', $codes).'}']));

        return [$user, $service->code($secret, intdiv(time(), 30)), $codes[0]];
    }

    /** @return array{User, string} */
    private function professional(): array
    {
        $user = $this->person('Pia Professional');

        return [$user, app(Workspaces::class)->create($user->id, 'Professional Studio', experience: 'professional')];
    }

    private function workspace(User $owner, string $name): string
    {
        return app(Workspaces::class)->create($owner->id, $name);
    }

    private function join(string $org, User $user, string $role, bool $revoked = false): void
    {
        $this->control->table('memberships')->insert(['org_id' => $org, 'user_id' => $user->id, 'role' => $role, 'revoked_at' => $revoked ? now() : null]);
    }

    private function change(User $user, array $values): void
    {
        $this->control->table('users')->where('id', $user->id)->update($values);
        $user->refresh();
    }

    private function plan(string $org, int $version, array $quotas): void
    {
        $plan = (string) Str::uuid();
        $this->control->table('pilot_plan_versions')->insert(['id' => $plan, 'name' => 'Plan '.$plan, 'version' => 1, 'quotas' => json_encode($quotas)]);
        $this->control->table('pilot_assignments')->insert(['id' => (string) Str::uuid(), 'org_id' => $org, 'plan_id' => $plan, 'version' => $version, 'starts_at' => '2026-01-01T00:00:00Z', 'ends_at' => '2099-01-01T00:00:00Z']);
    }

    private function lead(string $org, int $order, array $values): string
    {
        $id = (string) Str::uuid();
        $at = sprintf('2026-01-05T08:%02d:00Z', $order);
        $this->control->table('pipeline_entries')->insert(['id' => $id, 'org_id' => $org, 'currency' => 'PHP', 'created_at' => $at, 'updated_at' => $at, ...$values]);

        return $id;
    }
}
