<?php

namespace Tests\Feature;

use App\Http\ApiRoutes;
use App\Http\Middleware\ApiSurface;
use App\Models\User;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Middleware\ValidatePostSize;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\Route;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ApiSurfaceTest extends TestCase
{
    /** @return array<string, array{string}> */
    public static function variants(): array
    {
        $paths = ['/api%2Fapp/pipeline', '/%61pi/app/pipeline', '/api/%61pp/pipeline', '/api%252Fapp/pipeline', '/API/app/pipeline', '/api/App/pipeline',
            '//api/app/pipeline', '/api//app/pipeline', '/api/app//pipeline', '/api/app/api/app/pipeline', '/api/app/%61pi/app/pipeline',
            '/api/app/../pipeline', '/api/app/./pipeline', '/api/app/%2e%2e/pipeline', '/api/app/pipeline/..', '/api/app/pipeline%2Fx', '/api/app/pipeline%5Cx', '/api/app/pipeline%25x',
            '/api/app/pipeline\\x', '/api', '/api/', '/api/other'];

        return array_combine($paths, array_map(fn (string $path) => [$path], $paths));
    }

    public function test_other_origins_are_not_let_in(): void
    {
        $origin = ['Origin' => 'https://other.example', 'Access-Control-Request-Method' => 'POST'];
        $this->getJson('/api/app/session/context', $origin)->assertHeaderMissing('Access-Control-Allow-Origin');
        $this->json('OPTIONS', '/api/app/login', [], $origin)->assertHeaderMissing('Access-Control-Allow-Origin');
    }

    #[DataProvider('variants')]
    public function test_only_the_literal_prefix_is_accepted(string $path): void
    {
        $this->assertRefused($this->send('GET', $path));
    }

    public function test_the_prefix_behind_the_front_controller_is_refused(): void
    {
        $request = Request::create('http://localhost', server: ['SCRIPT_NAME' => '/index.php', 'SCRIPT_FILENAME' => '/index.php']);
        $request->server->set('REQUEST_URI', '/index.php/api/app/pipeline');
        $this->assertSame('/api/app/pipeline', $request->getPathInfo());
        $this->assertRefused(TestResponse::fromBaseResponse($this->app->make(Kernel::class)->handle($request), $request));
    }

    public function test_an_unknown_address_and_a_wrong_method_are_not_found(): void
    {
        $this->assertRefused($this->send('GET', '/api/app/nothing-here'));
        $this->assertRefused($this->send('GET', '/api/app'));
        $this->assertRefused($this->send('DELETE', '/api/app/login'));
        $this->assertRefused($this->send('GET', '/api/app/login'));
    }

    /** A closed route is refused before a session starts, so it sets no cookie and touches no data. */
    public function test_a_closed_route_is_refused_before_the_session(): void
    {
        $response = $this->send('GET', '/api/app/campaigns');
        $this->assertRefused($response);
        $response = $this->send('GET', '/api/app/partner/onboarding');
        $this->assertRefused($response);
        $this->assertSame([], $response->headers->getCookies());
    }

    public function test_a_redirect_becomes_a_conflict_and_keeps_its_cookies(): void
    {
        $user = new User(['name' => 'A', 'email' => 'a@example.test']);
        $user->id = 1;
        $user->email_verified_at = now();
        $response = $this->actingAs($user)->send('POST', '/api/app/login', ['email' => 'a@example.test', 'password' => 'x']);

        $this->assertApi($response->assertStatus(409)->assertJsonPath('code', 'conflict')->assertHeaderMissing('Location'));
        $this->assertNotEmpty($response->headers->getCookies());
    }

    public function test_pages_never_leave_the_surface(): void
    {
        $this->app->instance(ApiRoutes::class, new ApiRoutes(null));
        Route::group(['prefix' => 'api/app', 'api_surface' => true, 'middleware' => [ApiSurface::class, 'app-api']], function (): void {
            Route::get('/probe-page', fn () => response('<p>page</p>')->withCookie(Cookie::make('kept', 'yes')));
            Route::get('/probe-headers', fn (Request $request) => ['accept' => $request->header('Accept'), 'inertia' => $request->headers->has('X-Inertia') || $request->headers->has('X-Inertia-Version')]);
            Route::get('/probe-failure', fn () => response('<p>broken</p>', 503)->header('Retry-After', '60'));
        });

        $page = $this->send('GET', '/api/app/probe-page');
        $this->assertRefused($page);
        $this->assertNotNull($page->getCookie('kept'));
        $this->assertApi($this->call('GET', '/api/app/probe-headers', server: ['HTTP_ACCEPT' => 'text/html', 'HTTP_X_INERTIA' => 'true', 'HTTP_X_INERTIA_VERSION' => 'x']))
            ->assertOk()->assertExactJson(['accept' => 'application/json', 'inertia' => false]);
        $this->assertApi($this->send('GET', '/api/app/probe-failure'))->assertStatus(503)->assertJsonPath('code', 'unavailable')->assertHeader('Retry-After', '60');
    }

    /** Errors raised before a route is matched pass the same guard. */
    public function test_an_error_outside_a_route_carries_a_code(): void
    {
        $this->app->bind(ValidatePostSize::class, fn () => new class
        {
            public function handle(): never
            {
                abort(413, 'Too large.');
            }
        });
        $this->assertApi($this->send('POST', '/api/app/login'))->assertStatus(413)->assertJsonPath('code', 'validation_failed');
    }

    /** The test client tidies some of these addresses, so the raw one is set on the request itself. */
    private function send(string $method, string $path, array $data = []): TestResponse
    {
        $request = Request::create('http://localhost', $method, $data, server: ['HTTP_ACCEPT' => 'text/html']);
        $request->server->set('REQUEST_URI', $path);
        $this->assertSame($path, $request->getRequestUri());

        return TestResponse::fromBaseResponse($this->app->make(Kernel::class)->handle($request), $request);
    }

    private function assertRefused(TestResponse $response): void
    {
        $this->assertApi($response->assertNotFound()->assertJsonPath('code', 'not_found'));
    }

    private function assertApi(TestResponse $response): TestResponse
    {
        $this->assertStringContainsString('application/json', (string) $response->headers->get('Content-Type'));
        $this->assertStringContainsString('no-store', (string) $response->headers->get('Cache-Control'));
        $this->assertStringContainsString('private', (string) $response->headers->get('Cache-Control'));
        $response->assertHeader('Referrer-Policy', 'no-referrer');

        return $response;
    }
}
