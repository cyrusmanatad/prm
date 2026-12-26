<?php

namespace Tests\Acceptance;

use App\Http\ApiPath;
use App\Http\ApiRoutes;
use App\Http\Middleware\ApiSurface;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\KeepWebSession;
use App\Models\User;
use App\Services\Workspaces;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Routing\Route;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route as Routes;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Illuminate\View\Middleware\ShareErrorsFromSession;

/** Both surfaces share one set of route definitions. This compares them all and calls every API address. */
class ApiRouteSweepTest extends AcceptanceCase
{
    private const OPEN = [
        'POST login', 'POST logout', 'POST account/authenticator/verify', 'POST account/authenticator/recover', 'POST workspace/select',
        'GET session/context', 'POST workspace/enter', 'GET pipeline', 'GET pipeline/{entry}', 'POST pipeline', 'PATCH pipeline/{entry}', 'POST pipeline/{entry}/stage',
    ];

    /** State-changing routes without a limit of their own, as on the web surface. Logout is exempt on purpose (D52). */
    private const UNLIMITED = ['POST logout', 'POST workspace/select', 'POST pipeline', 'PATCH pipeline/{entry}', 'POST pipeline/{entry}/stage'];

    /** Defined for the API surface only, in routes/api-app.php. */
    private const API_ONLY = ['GET session/context', 'POST workspace/enter', 'GET pipeline/{entry}'];

    public function test_exactly_the_approved_routes_are_open(): void
    {
        $this->assertEqualsCanonicalizing(self::OPEN, ApiRoutes::OPEN);
        $existing = array_merge(...array_map(self::keys(...), $this->apiRoutes()));
        $this->assertSame([], array_values(array_diff(ApiRoutes::OPEN, $existing)), 'An open entry matches no route.');
    }

    public function test_both_registrations_are_the_same_route(): void
    {
        $describe = fn (Route $route) => [$route->getActionName() === 'Closure' ? 'Closure' : $route->getActionName(), $route->wheres,
            array_values(array_filter($route->gatherMiddleware(), fn ($name) => ! in_array($name, ['web', 'app-api', ApiSurface::class], true)))];
        $web = $api = [];
        foreach (Routes::getRoutes() as $route) {
            if (in_array('web', $route->gatherMiddleware(), true) && ! str_starts_with($route->uri(), 'storage/')) {
                foreach (self::keys($route) as $key) {
                    $web[$key] = $describe($route);
                }
            }
        }
        foreach ($this->apiRoutes() as $route) {
            $this->assertSame([ApiSurface::class, 'app-api'], array_slice($route->gatherMiddleware(), 0, 2), $route->uri());
            foreach (self::keys($route) as $key) {
                $api[$key] = $describe($route);
            }
        }
        $this->assertGreaterThan(200, count($web));
        $this->assertSame($web, array_diff_key($api, array_flip(self::API_ONLY)));

        $groups = $this->app->make(Kernel::class)->getMiddlewareGroups();
        $this->assertSame(array_values(array_diff($groups['web'], [HandleInertiaRequests::class, ShareErrorsFromSession::class])), array_values(array_diff($groups['app-api'], [KeepWebSession::class])));
        $this->assertSame(KeepWebSession::class, $groups['app-api'][array_search(StartSession::class, $groups['app-api'], true) + 1]);
    }

    public function test_open_routes_that_change_something_keep_their_limits(): void
    {
        $unlimited = [];
        foreach ($this->apiRoutes() as $route) {
            foreach (array_intersect(self::keys($route), ApiRoutes::OPEN) as $key) {
                if (! str_starts_with($key, 'GET ') && ! collect($route->gatherMiddleware())->contains(fn ($name) => str_starts_with($name, 'throttle:'))) {
                    $unlimited[] = $key;
                }
            }
        }
        $this->assertEqualsCanonicalizing(self::UNLIMITED, $unlimited);
    }

    public function test_closed_routes_are_refused_for_everyone(): void
    {
        [$user, $org] = $this->member();
        foreach ([false, true] as $signedIn) {
            if ($signedIn) {
                $this->actingAs($user)->withSession(['active_org_id' => $org]);
            }
            foreach ($this->apiRoutes() as $route) {
                foreach (array_diff(self::keys($route), ApiRoutes::OPEN) as $key) {
                    $this->assertApi($this->visit($key, $route), $key)->assertNotFound()->assertJsonPath('code', 'not_found');
                }
            }
        }
    }

    /** Opens every route, so that a later wave cannot open one that answers with a page or a redirect. */
    public function test_no_route_answers_with_a_page_a_redirect_or_an_error_without_a_code(): void
    {
        $this->app->instance(ApiRoutes::class, new ApiRoutes(null));
        [$user, $org] = $this->member();
        $broken = $answered = [];
        foreach ([false, true] as $signedIn) {
            foreach ($this->apiRoutes() as $route) {
                foreach (self::keys($route) as $key) {
                    $this->app['auth']->forgetGuards();
                    $this->flushSession();
                    if ($signedIn) {
                        $this->actingAs($user->refresh())->withSession(['active_org_id' => $org]);
                    }
                    $response = $this->assertApi($this->visit($key, $route, $signedIn ? $org : null), $key);
                    if ($response->getStatusCode() === 500) {
                        $broken[] = $key;
                    } elseif ($signedIn && $response->isOk()) {
                        $answered[] = $key;
                    }
                }
            }
        }
        $this->assertSame([], array_values(array_unique($broken)), 'These routes failed on the API surface.');
        // Proof that the signed-in round got past sign-in and the workspace check.
        $this->assertContains('GET pipeline', $answered);
        $this->assertGreaterThan(15, count($answered));
    }

    /** @return list<Route> */
    private function apiRoutes(): array
    {
        return array_values(array_filter(iterator_to_array(Routes::getRoutes(), false), fn (Route $route) => $route->getAction(ApiPath::ACTION) === true && ! $route->isFallback));
    }

    /** @return list<string> */
    private static function keys(Route $route): array
    {
        $uri = Str::after($route->uri(), ApiPath::PREFIX.'/');

        return array_map(fn (string $method) => $method.' '.($uri === ApiPath::PREFIX ? '/' : $uri), array_values(array_diff($route->methods(), ['HEAD'])));
    }

    private function visit(string $key, Route $route, ?string $workspace = null): TestResponse
    {
        [$method, $path] = explode(' ', $key, 2);
        $path = preg_replace_callback('/\{(\w+)\??\}/', function (array $match) use ($route) {
            $pattern = $route->wheres[$match[1]] ?? '';

            return match (true) {
                (bool) preg_match('/^[\w-]+(\|[\w-]+)*$/', $pattern) => explode('|', $pattern)[0],
                str_contains($pattern, '[') => preg_match('/^'.$pattern.'$/D', '1') ? '1' : (string) Str::uuid(),
                default => '1',
            };
        }, $path);

        return $this->call($method, '/'.ApiPath::PREFIX.'/'.ltrim($path, '/'), server: ['HTTP_ACCEPT' => 'text/html', ...($workspace ? ['HTTP_X_WORKSPACE_ID' => $workspace] : [])]);
    }

    private function assertApi(TestResponse $response, string $key): TestResponse
    {
        $type = (string) $response->headers->get('Content-Type');
        $this->assertFalse($response->isRedirection(), "$key redirects");
        $this->assertStringNotContainsString('html', $type, "$key answers with a page");
        $this->assertStringContainsString('no-store', (string) $response->headers->get('Cache-Control'), $key);
        $this->assertSame('no-referrer', $response->headers->get('Referrer-Policy'), $key);
        if ($response->getStatusCode() >= 400) {
            $this->assertIsString($response->json('code'), "$key has no code");
        }

        return $response;
    }

    /** @return array{User, string} */
    private function member(): array
    {
        $user = User::factory()->create();

        return [$user, app(Workspaces::class)->create($user->id, 'Sweep workspace')];
    }
}
