<?php

namespace Tests\Feature;

use App\Http\ApiPath;
use Illuminate\Http\Request;
use Illuminate\Routing\Route;
use Tests\TestCase;

class ApiPathTest extends TestCase
{
    public function test_a_route_of_the_api_surface_is_read_without_its_prefix(): void
    {
        $request = $this->request('/api/app/professional/leads', true);

        $this->assertTrue(ApiPath::matched($request));
        $this->assertSame('professional/leads', ApiPath::of($request));
        $this->assertTrue(ApiPath::is($request, 'crm', 'professional/*'));
        $this->assertFalse(ApiPath::is($request, 'api/*'));
        $this->assertSame('professional', ApiPath::segment($request, 1));
        $this->assertNull(ApiPath::segment($request, 3));
    }

    /** The route decides the surface. Text in the address, or no route at all, never does. */
    public function test_an_address_cannot_claim_the_surface(): void
    {
        $withoutRoute = Request::create('/api/app/professional/leads');
        foreach ([$this->request('/api/app/professional/leads', false), $withoutRoute] as $request) {
            $this->assertFalse(ApiPath::matched($request));
            $this->assertSame('api/app/professional/leads', ApiPath::of($request));
            $this->assertFalse(ApiPath::is($request, 'professional/*'));
            $this->assertSame('api', ApiPath::segment($request, 1));
        }
    }

    public function test_only_the_prefix_itself_is_removed(): void
    {
        $this->assertSame('/', ApiPath::of($this->request('/api/app', true)));
        $this->assertSame('api/apple', ApiPath::of($this->request('/api/apple', true)));
        $this->assertSame('api/app/crm', ApiPath::of($this->request('/api/app/api/app/crm', true)));
    }

    /** On the web surface the helper answers exactly as the request does, also for encoded text. */
    public function test_the_web_surface_reads_the_same_as_the_request(): void
    {
        foreach (['/', '/crm', '/professional/leads/', '/partner-invitations/a%20b', '/onboarding%2Fform/x', '/a//b'] as $path) {
            $request = $this->request($path, false);
            $this->assertSame($request->path(), ApiPath::of($request));
            $this->assertSame($request->segment(1), ApiPath::segment($request, 1));
            foreach (['/', 'crm', 'professional/*', 'partner-invitations/a b', 'onboarding/*', 'a/*'] as $pattern) {
                $this->assertSame($request->is($pattern), ApiPath::is($request, $pattern), "$path $pattern");
            }
        }
    }

    private function request(string $path, bool $api): Request
    {
        $request = Request::create($path);
        $request->setRouteResolver(fn () => new Route('GET', '{any}', $api ? ['api_surface' => true] : []));

        return $request;
    }
}
