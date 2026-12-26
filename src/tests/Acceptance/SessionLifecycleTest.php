<?php

namespace Tests\Acceptance;

use App\Http\ApiPath;
use App\Models\User;
use App\Services\Authenticator;
use App\Services\Workspaces;
use App\Session\SessionRotation;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Auth\Events\Login;
use Illuminate\Database\Events\TransactionCommitted;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;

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

    /** A slow API read must not bring back what another request replaced or used up in the meantime. */
    public function test_an_api_request_saves_the_session_only_when_it_changed_it(): void
    {
        $user = $this->account();
        $this->signIn($user);
        $row = fn () => $this->control->table('sessions')->where('id', $this->current)->first();
        $meanwhile = fn () => $this->control->table('sessions')->where('id', $this->current)->update(['payload' => 'newer', 'last_activity' => time() - 60]);
        $signedIn = $row()->payload;
        Route::group(['prefix' => ApiPath::PREFIX, ApiPath::ACTION => true, 'middleware' => ['app-api', 'auth']], function () use ($meanwhile): void {
            Route::get('/probe-read', fn () => ['rows' => $meanwhile()]);
            Route::get('/probe-change', function (Request $request) use ($meanwhile) {
                $request->session()->put('status', 'changed');

                return ['rows' => $meanwhile()];
            });
        });

        $this->browse('GET', '/api/app/probe-read')->assertOk()->assertExactJson(['rows' => 1]);
        $this->assertSame('newer', $row()->payload);
        $this->assertGreaterThan(time() - 30, $row()->last_activity);

        $this->control->table('sessions')->where('id', $this->current)->update(['payload' => $signedIn]);
        $this->browse('GET', '/api/app/probe-change')->assertOk()->assertExactJson(['rows' => 1]);
        $this->assertNotSame('newer', $row()->payload);
        $this->browse('GET', '/account')->assertOk();
    }

    /** Without contents of its own to keep, a request saves the token it hands out. */
    public function test_an_api_request_without_a_usable_session_saves_its_own(): void
    {
        $values = ['user_id' => null, 'ip_address' => null, 'user_agent' => null, 'payload' => 'other', 'last_activity' => time()];
        Route::group(['prefix' => ApiPath::PREFIX, ApiPath::ACTION => true, 'middleware' => ['app-api']],
            fn () => Route::get('/probe-insert', fn (Request $request) => ['saved' => $this->control->table('sessions')->insert([...$values, 'id' => $request->session()->getId()])]));

        // Another request stores the row between the start and the end of this one.
        $this->visit('GET', '/api/app/probe-insert', session: $id = Str::random(40))->assertOk();
        $this->assertNotSame('other', $this->control->table('sessions')->where('id', $id)->value('payload'));

        $expired = Str::random(40);
        $this->control->table('sessions')->insert([...$values, 'id' => $expired, 'last_activity' => time() - 86400 * 30]);
        $this->visit('GET', '/api/app/session/context', session: $expired)->assertUnauthorized();
        $this->assertNotSame('other', $this->control->table('sessions')->where('id', $expired)->value('payload'));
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
            if (preg_match('/^(?:delete from|update) "sessions"/i', $query->sql)) {
                $open[str_contains($query->sql, 'set "id"') ? 'rename' : 'other'][] = DB::transactionLevel();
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
        // A session changed inside a transaction would come back on rollback.
        $this->assertSame([0], array_values(array_unique($open['other'])));
        // Renaming uses its own short transaction, never one that the check opened.
        $this->assertSame([1], array_values(array_unique($open['rename'])));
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

    /** Runs once, on another connection, while the next request is between its last transaction and its response. */
    private function during(string $event, \Closure $action): void
    {
        $ran = false;
        Event::listen($event, function ($fired) use (&$ran, $action): void {
            if (! $ran && (! $fired instanceof TransactionCommitted || $fired->connectionName === config('database.default'))) {
                $ran = true;
                $action();
            }
        });
        $this->beforeApplicationDestroyed(function () use (&$ran): void {
            $this->assertTrue($ran, 'The overlapping action never ran.');
        });
    }

    private function resetPassword(User $user): void
    {
        $this->control->transaction(function () use ($user): void {
            $this->control->table('users')->where('id', $user->id)->update(['password' => Hash::make('ReplacedPassword456!')]);
            $this->control->table('sessions')->where('user_id', $user->id)->delete();
        });
    }

    public static function overlappingChecks(): array
    {
        return [
            'export check, signed out' => ['export', 'session'],
            'export check, all sessions revoked' => ['export', 'account'],
            'export check, password reset' => ['export', 'reset'],
            'authenticator code, signed out' => ['code', 'session'],
            'recovery code, all sessions revoked' => ['recovery', 'account'],
            'operator step-up, all sessions revoked' => ['operator', 'account'],
            'onboarding link, signed out' => ['onboarding', 'session'],
        ];
    }

    #[DataProvider('overlappingChecks')]
    public function test_a_check_overtaken_by_revocation_leaves_no_session(string $check, string $revocation): void
    {
        $user = $this->account();
        $org = app(Workspaces::class)->create($user->id, 'Session overlap '.Str::uuid());
        $this->signIn($user);
        [$uri, $data] = $this->prepare($check, $user, $org);
        $before = $this->current;
        $this->during(TransactionCommitted::class, fn () => match ($revocation) {
            'session' => $this->control->table('sessions')->where('id', $before)->delete(),
            'account' => $this->control->table('sessions')->where('user_id', $user->id)->delete(),
            'reset' => $this->resetPassword($user),
        });

        $this->browse('POST', $uri, $data)->assertUnauthorized();
        $this->issued = [...$this->issued, $before, $this->current];
        $this->assertSignedOutEverywhere($user);
    }

    /** @return array{string, array<string, string>} */
    private function prepare(string $check, User $user, string $org): array
    {
        if ($check === 'export') {
            return ['/account/exports/verify', ['password' => self::PASSWORD]];
        }
        if ($check === 'onboarding') {
            $this->browse('POST', '/workspace/select', ['org_id' => $org])->assertOk();
            $lead = $this->browse('POST', '/pipeline', ['brand_name' => 'Session brand', 'value_minor' => '100', 'currency' => 'PHP'])->assertCreated()->json('id');
            $url = $this->browse('POST', '/onboarding-requests', ['pipeline_entry_id' => $lead, 'label' => 'Session form'])->assertCreated()->json('url');

            return ['/onboarding/session', ['token' => explode('#token=', $url)[1]]];
        }
        $secret = $this->browse('POST', '/account/authenticator/enroll', ['password' => self::PASSWORD])->assertOk()->json('secret');
        $recovery = $this->browse('POST', '/account/authenticator/verify', ['code' => $this->code($secret)])->assertOk()->json('recoveryCodes');
        $this->control->table('users')->where('id', $user->id)->update(['admin_totp_counter' => null]);
        if ($check === 'operator') {
            $this->control->table('platform_grants')->insert(['user_id' => $user->id, 'permissions' => '{directory.read}']);

            return ['/admin/security/verify', ['password' => self::PASSWORD, 'code' => $this->code($secret)]];
        }

        return $check === 'code'
            ? ['/account/authenticator/verify', ['code' => $this->code($secret)]]
            : ['/account/authenticator/recover', ['recovery_code' => $recovery[0]]];
    }

    public function test_a_sign_in_with_a_password_replaced_meanwhile_gives_no_access(): void
    {
        $user = $this->account();
        $this->during(Login::class, fn () => $this->resetPassword($user));
        $this->browse('POST', '/login', ['email' => $user->email, 'password' => self::PASSWORD]);
        $this->issued = [$this->current];
        $this->assertSignedOutEverywhere($user);

        $this->browse('POST', '/login', ['email' => $user->email, 'password' => 'ReplacedPassword456!'])->assertOk();
        $this->browse('GET', '/account')->assertOk();
    }

    public function test_a_signed_out_session_id_reused_by_a_guest_cannot_be_signed_in_again(): void
    {
        $user = $this->account();
        $this->signIn($user);
        $id = $this->current;
        $this->app['session']->forgetDrivers();
        $slow = $this->app['session']->driver();
        $slow->setId($id);
        $slow->start();

        $this->browse('POST', '/logout')->assertOk();
        $this->visit('GET', '/login', session: $id)->assertOk();
        $this->assertTrue($this->control->table('sessions')->where('id', $id)->exists());
        $this->app['auth']->forgetGuards();
        $this->app->forgetInstance('auth.driver');
        Auth::setUser($user);
        $slow->save();
        $this->assertSignedOutEverywhere($user);
    }

    public function test_sign_out_with_an_id_replaced_moments_ago_ends_the_current_session(): void
    {
        $user = $this->account();
        $this->signIn($user);
        $old = $this->current;
        foreach (range(1, 8) as $ignored) {
            $this->browse('POST', '/account/exports/verify', ['password' => self::PASSWORD])->assertOk();
            $this->assertOneSession($user);
        }
        $latest = $this->current;
        $this->current = null;
        $this->signIn($user2 = $this->account());
        $this->visit('POST', '/logout', session: $old)->assertOk();
        $this->assertOneSession($user2);
        $this->issued = [$old, $latest];
        $this->assertSignedOutEverywhere($user);
    }

    public function test_signing_out_one_device_keeps_another_signed_in(): void
    {
        $user = $this->account();
        $this->signIn($user);
        $first = $this->current;
        $this->current = null;
        $this->browse('POST', '/login', ['email' => $user->email, 'password' => self::PASSWORD])->assertOk();
        $this->visit('POST', '/logout', session: $first)->assertOk();
        $this->visit('POST', '/logout', session: $first)->assertOk();
        $this->issued = [$first];
        $this->assertOneSession($user);
    }

    public function test_an_idle_expired_session_can_sign_in_with_its_first_request(): void
    {
        $user = $this->account();
        $this->signIn($user);
        $this->control->table('sessions')->where('id', $this->current)->update(['last_activity' => time() - (config('session.lifetime') + 1) * 60]);
        $this->browse('POST', '/login', ['email' => $user->email, 'password' => self::PASSWORD])->assertOk();
        $this->assertOneSession($user);
    }

    public function test_a_signed_in_request_cannot_store_a_second_signed_in_session(): void
    {
        $user = $this->account();
        $this->signIn($user);
        $this->app['session']->forgetDrivers();
        $this->app['auth']->forgetGuards();
        $this->app->forgetInstance('auth.driver');
        $session = $this->app['session']->driver();
        $session->setId($this->current);
        $session->start();
        Auth::setUser($user);
        $session->regenerate(destroy: true);
        $session->save();
        $this->assertFalse($this->control->table('sessions')->where('id', $session->getId())->exists());
        $this->assertSignedOutEverywhere($user);
    }

    /** A request that has loaded this session, as one still running in another worker would have. */
    private function loaded(?User $user, string $id): Request
    {
        $this->app['session']->forgetDrivers();
        $session = $this->app['session']->driver();
        $session->setId($id);
        $session->start();
        $request = Request::create('/');
        $request->setLaravelSession($session);
        $request->setUserResolver(fn () => $user);

        return $request;
    }

    public function test_sign_out_finds_the_session_when_two_checks_overlapped(): void
    {
        $user = $this->account();
        $this->signIn($user);
        $old = $this->current;
        $winner = $this->loaded($user, $old);
        $loser = $this->loaded($user, $old);
        SessionRotation::rotate($winner);
        try {
            SessionRotation::rotate($loser);
            $this->fail('The second replacement of one session must be refused.');
        } catch (AuthenticationException) {
        }
        $this->assertSame([$winner->session()->getId()], $this->control->table('sessions')->where('user_id', $user->id)->pluck('id')->all());

        $this->visit('POST', '/logout', session: $old)->assertOk();
        $this->issued = [$old, $winner->session()->getId(), $loser->session()->getId()];
        $this->assertSignedOutEverywhere($user);
    }

    public function test_a_replacement_waits_for_a_revocation_that_is_not_committed_yet(): void
    {
        $user = $this->account();
        $this->signIn($user);
        $request = $this->loaded($user, $this->current);
        Cache::shouldReceive('put')->never();
        $this->control->beginTransaction();
        try {
            $this->control->table('sessions')->where('user_id', $user->id)->delete();
            DB::statement("SET lock_timeout = '300ms'");
            SessionRotation::rotate($request);
            $this->fail('The session was replaced without waiting for the revocation.');
        } catch (QueryException $error) {
            $this->assertSame('55P03', $error->getCode());
        } finally {
            DB::statement('RESET lock_timeout');
            $this->control->rollBack();
        }
    }

    public function test_sign_in_waits_for_a_password_reset_that_is_not_committed_yet(): void
    {
        $user = $this->account();
        $this->visit('GET', '/login')->assertOk();
        $request = $this->loaded(null, Str::random(40));
        $this->app['auth']->forgetGuards();
        $this->app->forgetInstance('auth.driver');
        Auth::setUser($user);
        $this->control->beginTransaction();
        try {
            $this->control->table('users')->where('id', $user->id)->update(['password' => Hash::make('ReplacedPassword456!')]);
            DB::statement("SET lock_timeout = '300ms'");
            $request->session()->save();
            $this->fail('The sign-in was stored without waiting for the reset.');
        } catch (QueryException $error) {
            $this->assertSame('55P03', $error->getCode());
        } finally {
            DB::statement('RESET lock_timeout');
            $this->control->rollBack();
        }
        $this->assertSame(0, $this->control->table('sessions')->where('user_id', $user->id)->count());
    }

    public function test_sign_out_works_while_the_cache_is_unavailable(): void
    {
        $user = $this->account();
        $this->signIn($user);
        // A rate limiter would need the cache before sign-out could run.
        $this->assertStringNotContainsString('throttle', implode(' ', Route::getRoutes()->getByName('logout')->gatherMiddleware()));
        Cache::shouldReceive('get')->once()->andThrow(new RuntimeException('Synthetic cache outage'));
        $this->browse('POST', '/logout')->assertOk();
        $this->assertSignedOutEverywhere($user);
    }

    public function test_a_replacement_that_cannot_be_recorded_changes_nothing(): void
    {
        $user = $this->account();
        $this->signIn($user);
        $request = $this->loaded($user, $this->current);
        Cache::shouldReceive('put')->once()->andReturn(false);
        try {
            SessionRotation::rotate($request);
            $this->fail('The replacement must be refused.');
        } catch (RuntimeException) {
        }
        Cache::clearResolvedInstances();
        $this->app->forgetInstance('cache');
        $this->assertOneSession($user);
    }

    public function test_a_replacement_interrupted_by_a_cache_failure_changes_nothing_and_reports_it(): void
    {
        $user = $this->account();
        $this->signIn($user);
        $request = $this->loaded($user, $this->current);
        $failure = new RuntimeException('Synthetic read timeout');
        Cache::shouldReceive('put')->once()->andThrow($failure);
        try {
            SessionRotation::rotate($request);
            $this->fail('The replacement must be refused.');
        } catch (RuntimeException $error) {
            $this->assertSame($failure, $error);
        }
        Cache::clearResolvedInstances();
        $this->app->forgetInstance('cache');
        $this->assertOneSession($user);
    }

    public function test_with_redis_as_the_cache_replacements_are_recorded_on_the_bounded_connection(): void
    {
        $user = $this->account();
        $this->signIn($user);
        $old = $this->current;
        $request = $this->loaded($user, $old);
        $records = Cache::store('array');
        config(['cache.default' => 'redis']);
        Cache::shouldReceive('store')->with('session-successors')->andReturn($records);
        try {
            SessionRotation::rotate($request);
            $this->assertNotSame($old, $request->session()->getId());
            SessionRotation::endSuccessors($request->session(), $old);
        } finally {
            config(['cache.default' => 'array']);
            Cache::clearResolvedInstances();
            $this->app->forgetInstance('cache');
        }
        $this->assertSame(0, $this->control->table('sessions')->where('user_id', $user->id)->count());
    }
}
