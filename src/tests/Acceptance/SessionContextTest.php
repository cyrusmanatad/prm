<?php

namespace Tests\Acceptance;

use App\Http\ApiRoutes;
use App\Http\Middleware\WorkspaceContext;
use App\Models\User;
use App\Services\Authenticator;
use App\Services\Workspaces;
use App\Tenancy\ActiveWorkspace;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Symfony\Component\Process\Process;
use Tests\Support\BrandFixture;

/** The React application learns from the API who is signed in, what comes next and which workspace it may open. */
class SessionContextTest extends AcceptanceCase
{
    private const PASSWORD = 'password';

    public function test_a_guest_is_told_to_sign_in(): void
    {
        $this->getJson('/api/app/session/context')->assertUnauthorized()->assertJsonPath('code', 'unauthenticated');
        $this->postJson('/api/app/workspace/enter')->assertUnauthorized()->assertJsonPath('code', 'unauthenticated');
    }

    public function test_the_context_of_a_settled_account(): void
    {
        [$user, $a, $b] = $this->member();
        $answer = $this->context($b)->assertOk()->assertHeader(ActiveWorkspace::HEADER, $b);

        $this->assertSame(['user', 'next', 'workspace', 'workspaceProblem', 'workspaces', 'features', 'platformAccess'], array_keys($answer->json()));
        $this->assertSame(['id' => $user->id, 'name' => $user->name, 'email' => $user->email, 'emailVerified' => true, 'appearance' => 'purple'], $answer->json('user'));
        $this->assertSame(['id' => $b, 'name' => 'Workspace B', 'kind' => 'creator', 'experience' => 'partner', 'role' => 'owner', 'plan' => null], $answer->json('workspace'));
        $this->assertSame([$a, $b], array_column($answer->json('workspaces'), 'id'));
        $this->assertSame(['id', 'name', 'kind', 'experience', 'role'], array_keys($answer->json('workspaces.0')));
        $this->assertSame(['google', 'uploads', 'unscannedUploads'], array_keys($answer->json('features')));
        $this->assertSame(['app', null, false], [$answer->json('next'), $answer->json('workspaceProblem'), $answer->json('platformAccess')]);
    }

    public function test_the_plan_is_named_for_a_professional_workspace(): void
    {
        [$user] = $this->member();
        $professional = app(Workspaces::class)->create($user->id, 'Professional', experience: 'professional');
        $this->context($professional)->assertOk()->assertJsonPath('workspace.plan.state', 'pending activation');
    }

    public function test_without_a_workspace_the_next_step_is_to_choose_one(): void
    {
        $this->member();
        $this->context()->assertOk()->assertJsonPath('workspace', null)->assertJsonPath('next', 'choose_workspace')->assertJsonCount(2, 'workspaces')->assertHeaderMissing(ActiveWorkspace::HEADER);
        $this->context('broken')->assertUnprocessable()->assertJsonPath('code', 'workspace_required');
    }

    public function test_a_lost_or_suspended_workspace_is_named_and_the_others_are_listed(): void
    {
        [$user, $a, $b] = $this->member();
        $this->control->table('memberships')->where('org_id', $a)->update(['revoked_at' => now()]);
        $answer = $this->context($a)->assertOk()->assertJsonPath('workspace', null)->assertJsonPath('workspaceProblem', 'membership_revoked')->assertJsonPath('next', 'choose_workspace');
        $this->assertSame([$b], array_column($answer->json('workspaces'), 'id'));

        $this->context((string) Str::uuid())->assertOk()->assertJsonPath('workspaceProblem', 'membership_revoked');
        $this->control->table('platform_suspensions')->insert(['subject' => 'workspace', 'org_id' => $b, 'reason' => 'Synthetic review', 'suspended_by' => $user->id]);
        $this->context($b)->assertOk()->assertJsonPath('workspace', null)->assertJsonPath('workspaceProblem', 'workspace_suspended');
        $this->enter($b)->assertForbidden()->assertJsonPath('code', 'workspace_suspended');
    }

    /** Every step at once, settled one after the other. */
    public function test_pending_steps_come_in_the_order_the_server_enforces(): void
    {
        config(['security.owner_mfa' => true, 'services.google' => ['client_id' => 'x', 'client_secret' => 'x', 'redirect' => 'https://example.test/callback']]);
        [$user, $a] = $this->member();
        $this->change($user, ['email_verified_at' => null, 'registration_workspace_id' => (string) Str::uuid(), 'registration_workspace_kind' => 'brand']);
        $this->closing($user, true);
        $this->withSession([
            'google_pending' => ['subject' => 'synthetic', 'email' => $user->email, 'user' => $user->id, 'portal' => null, 'until' => time() + 600],
            'partnership_token' => ['encrypted' => encrypt(str_repeat('a', 64)), 'expires' => time() + 900],
        ]);

        $this->step('verify_email', $a, settled: false);
        $this->change($user, ['email_verified_at' => now()]);
        $this->step('authenticator_setup', $a, settled: false);
        $secret = app(Authenticator::class)->secret();
        $this->change($user, ['admin_totp_secret' => encrypt($secret), 'admin_totp_confirmed_at' => now()]);
        $this->step('authenticator_check', $a, settled: false);
        $this->postJson('/api/app/account/authenticator/verify', ['code' => app(Authenticator::class)->code($secret, intdiv(time(), 30))])->assertOk()->assertJsonPath('next', 'account_closure');
        $this->step('account_closure', $a, settled: false);
        $this->closing($user, false);
        $this->step('google_link', $a);
        session()->forget('google_pending');
        $this->step('brand_request', $a);
        $this->change($user, ['registration_workspace_id' => null, 'registration_workspace_kind' => null]);
        $this->step('invitation', $a);
        session()->forget('partnership_token');
        $this->step('app', $a);
    }

    public function test_an_expired_invitation_and_a_finished_brand_request_hold_nobody_up(): void
    {
        [$user, $a] = $this->member();
        $brand = BrandFixture::create($user->id, 'Approved '.Str::random(5), $this->control);
        $user->forceFill(['registration_workspace_id' => $brand, 'registration_workspace_kind' => 'brand'])->save();
        $this->withSession(['partnership_token' => ['encrypted' => encrypt(str_repeat('a', 64)), 'expires' => time() - 1]]);
        $this->context($a)->assertOk()->assertJsonPath('next', 'app');
    }

    public function test_entering_leaves_the_workspace_of_open_vue_tabs(): void
    {
        [, $a, $b] = $this->member();
        $this->enter($b)->assertOk()->assertJsonPath('workspace.id', $b)->assertJsonPath('next', 'app')->assertHeader(ActiveWorkspace::HEADER, $b);
        $this->assertSame($a, session('active_org_id'));
        $this->context()->assertJsonPath('workspace', null);
    }

    public function test_entering_takes_the_only_workspace_and_never_guesses_between_several(): void
    {
        [$user, $a, $b] = $this->member();
        $this->enter()->assertOk()->assertExactJson(['workspace' => null, 'next' => 'choose_workspace']);
        $this->control->table('memberships')->where('org_id', $b)->update(['revoked_at' => now()]);
        $this->enter()->assertOk()->assertJsonPath('workspace.id', $a);
        foreach ([$b, (string) Str::uuid(), app(Workspaces::class)->create(User::factory()->create()->id, 'Foreign')] as $refused) {
            $this->enter($refused)->assertForbidden()->assertJsonPath('code', 'membership_revoked');
        }
        $this->enter('broken')->assertUnprocessable();
    }

    public function test_a_sign_in_is_credited_once_to_the_workspace_entered_first(): void
    {
        [$user, $a, $b] = $this->member();
        $this->withSession([WorkspaceContext::SIGN_IN => ['user' => $user->id, 'at' => time()]]);
        $this->context($a)->assertOk();
        $this->getJson('/api/app/pipeline', [ActiveWorkspace::HEADER => $a])->assertOk();
        $this->enter()->assertOk();
        $this->assertSame([], $this->credited($a, $b));
        $this->enter($b)->assertOk();
        $this->enter($a)->assertOk();
        $this->getJson('/pipeline')->assertOk();
        $this->assertSame([$b], $this->credited($a, $b));
    }

    public function test_the_first_entry_creates_the_workspace_promised_at_registration(): void
    {
        $user = $this->registered();
        $id = $user->registration_workspace_id;
        $this->actingAs($user);
        $this->context()->assertOk()->assertJsonPath('next', 'choose_workspace')->assertJsonPath('workspaces', []);
        $this->enter()->assertOk()->assertJsonPath('workspace.id', $id)->assertJsonPath('workspace.role', 'owner')->assertJsonPath('next', 'app');
        $this->assertNull($user->refresh()->registration_workspace_id);
    }

    /** The first workspace makes its creator an owner, and owners need an authenticator before they see one. */
    public function test_a_first_entry_opens_and_credits_nothing_before_the_authenticator(): void
    {
        config(['security.owner_mfa' => true]);
        $user = $this->registered();
        $id = $user->registration_workspace_id;
        $other = app(Workspaces::class)->create(User::factory()->create()->id, 'Invited');
        $this->control->table('memberships')->insert(['org_id' => $other, 'user_id' => $user->id, 'role' => 'member']);
        $marker = ['user' => $user->id, 'at' => time()];
        $this->actingAs($user)->withSession([WorkspaceContext::SIGN_IN => $marker]);

        $this->enter($other)->assertOk()->assertExactJson(['workspace' => null, 'next' => 'authenticator_setup'])->assertHeaderMissing(ActiveWorkspace::HEADER);
        $this->assertSame('owner', $this->control->table('memberships')->where('org_id', $id)->where('user_id', $user->id)->value('role'));
        $this->assertSame([], $this->credited($id, $other));
        $this->assertSame($marker, session(WorkspaceContext::SIGN_IN));
    }

    public function test_two_first_entries_at_once_create_one_workspace(): void
    {
        $user = $this->registered();
        $id = $user->registration_workspace_id;
        $this->control->beginTransaction();
        $this->control->select('SELECT pg_advisory_xact_lock(hashtextextended(?,0))', [$id]);
        $probes = [];
        try {
            foreach ([1, 2] as $_) {
                $probes[] = $probe = new Process([PHP_BINARY, 'tests/Fixtures/enter-workspace.php', (string) $user->id], base_path(), ['APP_ENV' => 'testing', 'OWNER_MFA_ENFORCED' => 'false', 'TEST_MIGRATION_DB_PASSWORD' => false]);
                $probe->setTimeout(20);
                $probe->start();
                $this->eventually(fn () => str_contains($probe->getOutput(), "\n"), 'Probe failed to connect: '.$probe->getErrorOutput());
                $this->assertBlocked($probe);
            }
            $this->control->commit();
            foreach ($probes as $probe) {
                $result = $this->probeResult($probe);
                $this->assertSame([200, $id, 'app'], [$result['status'], $result['body']['workspace']['id'] ?? null, $result['body']['next'] ?? null], json_encode($result));
            }
        } finally {
            foreach ($probes as $probe) {
                $probe->stop(0);
            }
        }
        $this->assertSame([$id], $this->control->table('memberships')->where('user_id', $user->id)->pluck('org_id')->all());
    }

    public function test_signing_in_and_out_names_the_next_step_on_the_api_only(): void
    {
        $user = User::factory()->create();
        app(Workspaces::class)->create($user->id, 'Only one');
        $login = ['email' => $user->email, 'password' => self::PASSWORD];
        $this->postJson('/api/app/login', $login)->assertOk()->assertJsonPath('verified', true)->assertJsonPath('next', 'choose_workspace');
        $this->postJson('/api/app/logout')->assertOk()->assertJsonPath('next', 'sign_in');
        $this->app['auth']->forgetGuards();
        $this->postJson('/login', $login)->assertOk()->assertExactJson(['verified' => true]);
        $this->assertArrayNotHasKey('next', $this->postJson('/logout')->assertOk()->json());
    }

    /** Setting up an authenticator stays on the Vue page: its codes are shown once and must not go astray. */
    public function test_the_api_checks_an_authenticator_and_never_sets_one_up(): void
    {
        config(['security.owner_mfa' => true]);
        [$user] = $this->member();
        $service = app(Authenticator::class);
        $secret = $service->secret();
        $pending = ['secret' => encrypt($secret), 'until' => time() + 600];
        $this->withSession(['account_enrollment' => $pending]);
        $code = $service->code($secret, intdiv(time(), 30));

        $answer = $this->postJson('/api/app/account/authenticator/verify', ['code' => $code])->assertUnprocessable();
        $this->assertArrayNotHasKey('recoveryCodes', $answer->json());
        $this->assertNull($this->control->table('users')->where('id', $user->id)->value('admin_totp_confirmed_at'));
        $this->assertSame($pending, session('account_enrollment'));
        $codes = $this->postJson('/account/authenticator/verify', ['code' => $code])->assertOk()->json('recoveryCodes');
        $this->assertCount(10, $codes);

        // A recovery code opens the session on the API too.
        session()->forget('account_mfa');
        $this->actingAs($user->refresh());
        $this->context()->assertJsonPath('next', 'authenticator_check');
        $this->postJson('/api/app/account/authenticator/recover', ['recovery_code' => $codes[0]])->assertOk()->assertJsonPath('next', 'choose_workspace');
    }

    /** The Vue page returns to the remembered address after the check, so it must never be an API address. */
    public function test_a_blocked_api_request_is_not_remembered_as_the_page_to_return_to(): void
    {
        config(['security.owner_mfa' => true]);
        $this->app->instance(ApiRoutes::class, new ApiRoutes(null));
        [, $a] = $this->member();
        $this->withSession(['account_mfa_intended' => '/partner/leads']);
        foreach ([[], ['X-Inertia' => 'true'], ['Accept' => 'text/html'], ['Accept' => 'text/html', 'X-Inertia' => 'true']] as $headers) {
            foreach (['/api/app/pipeline', '/api/app/partner/leads', '/api/app/workspaces'] as $address) {
                $this->get($address, [ActiveWorkspace::HEADER => $a, ...$headers])->assertForbidden()->assertJsonPath('code', 'owner_mfa_required');
            }
        }
        $this->assertSame('/partner/leads', session('account_mfa_intended'));
    }

    private function step(string $next, string $workspace, bool $settled = true): void
    {
        $answer = $this->context($workspace)->assertOk()->assertJsonPath('next', $next);
        $this->assertSame($settled ? $workspace : null, $answer->json('workspace.id'), $next);
        $this->assertCount($settled ? 2 : 0, $answer->json('workspaces'), $next);
        $settled ? $this->enter($workspace)->assertOk() : $this->enter($workspace)->assertForbidden();
    }

    /** @return array{User, string, string} */
    private function member(): array
    {
        $user = User::factory()->create();
        $a = app(Workspaces::class)->create($user->id, 'Workspace A');
        $b = app(Workspaces::class)->create($user->id, 'Workspace B');
        $this->actingAs($user)->withSession(['active_org_id' => $a]);

        return [$user, $a, $b];
    }

    private function registered(): User
    {
        $user = User::factory()->create();
        $user->forceFill(['registration_workspace_id' => (string) Str::uuid(), 'registration_workspace_kind' => 'creator', 'registration_workspace_experience' => 'partner'])->save();

        return $user;
    }

    private function change(User $user, array $values): void
    {
        $this->control->table('users')->where('id', $user->id)->update($values);
        $this->actingAs($user->refresh());
    }

    private function closing(User $user, bool $closing): void
    {
        if ($closing) {
            $this->control->table('privacy_closure_requests')->insert(['id' => (string) Str::uuid(), 'scope' => 'account', 'user_id' => $user->id, 'requested_by' => $user->id,
                'subject_label' => 'Synthetic', 'reason' => 'Synthetic closure', 'manifest' => '{}', 'manifest_hash' => str_repeat('a', 64)]);
        } else {
            $this->control->table('privacy_closure_requests')->where('user_id', $user->id)->delete();
        }
    }

    private function context(?string $workspace = null): TestResponse
    {
        return $this->getJson('/api/app/session/context', $workspace === null ? [] : [ActiveWorkspace::HEADER => $workspace]);
    }

    private function enter(?string $workspace = null): TestResponse
    {
        return $this->postJson('/api/app/workspace/enter', $workspace === null ? [] : ['workspace_id' => $workspace]);
    }

    /** @return list<string> */
    private function credited(string ...$workspaces): array
    {
        return $this->control->table('workspace_sign_ins')->whereIn('org_id', $workspaces)->pluck('org_id')->all();
    }
}
