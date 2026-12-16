<?php

namespace Tests\Acceptance;

use App\Models\User;
use App\Services\Authenticator;
use App\Services\Workspaces;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

/** Sequential requests from one browser leave one stored session (runtime database driver, real session cookies). */
class SessionLifecycleTest extends AcceptanceCase
{
    private const PASSWORD = 'SyntheticPassword123!';

    /** @var list<string> Every session ID this browser was given while signed in. */
    private array $issued = [];

    private ?string $current = null;

    protected function setUp(): void
    {
        parent::setUp();
        config(['session.driver' => 'database']);
    }

    /** Sends one request as a separate PHP request would: nothing is kept in memory from the previous one. */
    private function visit(string $method, string $uri, array $data = [], ?string $session = null): TestResponse
    {
        $this->app['auth']->forgetGuards();
        $this->app['session']->forgetDrivers();
        $this->app->forgetInstance('session.store');
        $this->app->forgetInstance('auth.driver');
        $this->defaultCookies = [];
        if ($session !== null) {
            $this->withCookie(config('session.cookie'), $session);
        }

        return $this->withCredentials()->json($method, $uri, $data);
    }

    private function browse(string $method, string $uri, array $data = []): TestResponse
    {
        $response = $this->visit($method, $uri, $data, $this->current);
        $this->current = $response->getCookie(config('session.cookie'))->getValue();

        return $response;
    }

    private function signIn(User $user): void
    {
        $this->browse('POST', '/login', ['email' => $user->email, 'password' => self::PASSWORD])->assertOk();
        $this->issued = [$this->current];
        $this->assertOneSession($user);
    }

    /** The current session works, it is the only stored one, and every replaced session is refused. */
    private function assertOneSession(User $user): void
    {
        $this->issued = array_values(array_unique([...$this->issued, $this->current]));
        $this->assertSame([$this->current], $this->control->table('sessions')->where('user_id', $user->id)->pluck('id')->all());
        foreach ($this->issued as $id) {
            $this->visit('GET', '/account', session: $id)->assertStatus($id === $this->current ? 200 : 401);
        }
    }

    private function assertRotated(User $user, string $before): void
    {
        $this->assertNotSame($before, $this->current);
        $this->assertOneSession($user);
    }

    private function assertSignedOutEverywhere(User $user): void
    {
        $this->assertSame(0, $this->control->table('sessions')->where('user_id', $user->id)->count());
        foreach ($this->issued as $id) {
            $this->visit('GET', '/account', session: $id)->assertUnauthorized();
        }
    }

    private function account(): User
    {
        return User::factory()->create(['password' => Hash::make(self::PASSWORD)]);
    }

    private function code(string $secret): string
    {
        return app(Authenticator::class)->code($secret, intdiv(time(), 30));
    }

    public function test_choosing_workspaces_never_leaves_a_session_that_outlives_sign_out(): void
    {
        $user = $this->account();
        $first = app(Workspaces::class)->create($user->id, 'Session first '.Str::uuid());
        $this->signIn($user);
        $second = $this->browse('POST', '/workspaces', ['name' => 'Session second'])->assertCreated()->json('id');
        $this->assertOneSession($user);
        foreach ([$first, $second, $first] as $org) {
            $this->browse('POST', '/workspace/select', ['org_id' => $org])->assertOk();
            $this->assertOneSession($user);
            $this->browse('GET', '/pipeline')->assertOk()->assertJsonPath('workspace.id', $org);
        }
        $this->browse('GET', '/portal/enter')->assertRedirect('/partner/home');
        $this->assertOneSession($user);

        $this->browse('POST', '/logout')->assertOk();
        $this->assertSignedOutEverywhere($user);
    }

    public function test_each_identity_check_replaces_the_session_and_removes_the_previous_one(): void
    {
        $user = $this->account();
        $org = app(Workspaces::class)->create($user->id, 'Session checks '.Str::uuid());
        $this->signIn($user);

        config(['security.owner_mfa' => true]);
        $open = [];
        DB::listen(function ($query) use (&$open): void {
            if (str_starts_with(strtolower($query->sql), 'delete from "sessions"')) {
                $open[] = DB::transactionLevel();
            }
        });
        $before = $this->current;
        $secret = $this->browse('POST', '/account/authenticator/enroll', ['password' => self::PASSWORD])->assertOk()->json('secret');
        $recovery = $this->browse('POST', '/account/authenticator/verify', ['code' => $this->code($secret)])->assertOk()->json('recoveryCodes');
        $this->assertRotated($user, $before);

        // Setup ends every other session by itself, so later sign-ins must show that the check alone replaces the session.
        foreach (['recover' => ['recovery_code' => $recovery[0]], 'verify' => []] as $action => $data) {
            $this->browse('POST', '/logout')->assertOk();
            $this->browse('POST', '/login', ['email' => $user->email, 'password' => self::PASSWORD])->assertOk();
            $this->control->table('users')->where('id', $user->id)->update(['admin_totp_counter' => null]);
            $before = $this->current;
            $this->issued[] = $before;
            $this->browse('POST', '/account/authenticator/'.$action, $data ?: ['code' => $this->code($secret)])->assertOk();
            $this->assertRotated($user, $before);
        }

        $this->control->table('users')->where('id', $user->id)->update(['admin_totp_counter' => null]);
        $before = $this->current;
        $this->browse('POST', '/account/exports/verify', ['password' => self::PASSWORD, 'code' => $this->code($secret)])->assertOk();
        $this->assertRotated($user, $before);

        $this->control->table('users')->where('id', $user->id)->update(['admin_totp_counter' => null]);
        $this->control->table('platform_grants')->insert(['user_id' => $user->id, 'permissions' => '{directory.read}']);
        $before = $this->current;
        $this->browse('POST', '/admin/security/verify', ['password' => self::PASSWORD, 'code' => $this->code($secret)])->assertRedirect();
        $this->assertRotated($user, $before);

        // Opening an onboarding link adds access to a form, also in a browser that is already signed in.
        $this->browse('POST', '/workspace/select', ['org_id' => $org])->assertOk();
        $lead = $this->browse('POST', '/pipeline', ['brand_name' => 'Session brand', 'value_minor' => '100', 'currency' => 'PHP'])->assertCreated()->json('id');
        $url = $this->browse('POST', '/onboarding-requests', ['pipeline_entry_id' => $lead, 'label' => 'Session form'])->assertCreated()->json('url');
        $before = $this->current;
        $this->browse('POST', '/onboarding/session', ['token' => explode('#token=', $url)[1]])->assertOk();
        $this->assertRotated($user, $before);

        $this->browse('POST', '/logout')->assertOk();
        $this->assertSignedOutEverywhere($user);
        // A session deleted inside a transaction would come back on rollback.
        $this->assertNotEmpty($open);
        $this->assertSame([0], array_values(array_unique($open)));
    }

    /** Covers a request that keeps its session ID. */
    public function test_a_request_still_running_at_sign_out_cannot_save_its_session_back(): void
    {
        $user = $this->account();
        $this->signIn($user);
        $this->app['session']->forgetDrivers();
        $slow = $this->app['session']->driver();
        $slow->setId($this->current);
        $slow->start();
        $this->assertNotEmpty($slow->all());

        $this->browse('POST', '/logout')->assertOk();
        $slow->save();
        $this->assertFalse($this->control->table('sessions')->where('id', $slow->getId())->exists());
        $this->assertSignedOutEverywhere($user);
    }
}
