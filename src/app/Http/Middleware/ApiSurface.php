<?php

namespace App\Http\Middleware;

use App\Http\ApiRoutes;
use App\Http\ErrorCode;
use App\Tenancy\ActiveWorkspace;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * First route middleware of the API surface. It refuses routes that are not open before a session starts, and lets
 * only JSON or a file out: never a page or a redirect, and no error without a code.
 */
class ApiSurface
{
    public function __construct(private ApiRoutes $routes) {}

    public function handle(Request $request, Closure $next): Response
    {
        if (! $this->routes->allows($request->route())) {
            return self::notFound();
        }
        $request->headers->set('Accept', 'application/json');
        // The session remembers the address of the last page. This is not a page, so it is never remembered.
        $request->headers->set('X-Requested-With', 'XMLHttpRequest');
        foreach ($request->headers->keys() as $name) {
            if (str_starts_with($name, 'x-inertia')) {
                $request->headers->remove($name);
            }
        }

        return self::guard($next($request));
    }

    public static function notFound(): Response
    {
        return self::guard(new JsonResponse(['message' => 'This address is not available here.', 'code' => ErrorCode::NotFound->value], 404));
    }

    /** Safe to apply twice: RefuseApiPrefixVariants uses it for errors raised outside a route. */
    public static function guard(Response $response): Response
    {
        $status = $response->getStatusCode();
        $type = strtolower((string) $response->headers->get('Content-Type'));
        $page = str_contains($type, 'html') || ($type === '' && (string) $response->getContent() !== '');
        if ($response->isRedirection()) {
            $response = self::replace($response, ErrorCode::Conflict, 'This action has no answer here.', 409);
        } elseif ($status >= 400 && ! $response instanceof JsonResponse) {
            $response = self::replace($response, ErrorCode::ofStatus($status), 'The request failed.', $status);
        } elseif ($status >= 400) {
            $response = ErrorCode::ofStatus($status)->attach($response);
        } elseif ($page) {
            $response = self::replace($response, ErrorCode::NotFound, 'This address is not available here.', 404);
        }
        $response->headers->set('Cache-Control', 'no-store, private');
        $response->headers->set('Referrer-Policy', 'no-referrer');

        return $response;
    }

    /** Cookies of the original answer still apply, for example after a sign-in. */
    private static function replace(Response $original, ErrorCode $code, string $message, int $status): Response
    {
        $response = new JsonResponse(['message' => $message, 'code' => $code->value], $status);
        foreach ($original->headers->getCookies() as $cookie) {
            $response->headers->setCookie($cookie);
        }
        foreach (['Retry-After', ActiveWorkspace::HEADER] as $name) {
            if ($original->headers->has($name)) {
                $response->headers->set($name, $original->headers->get($name));
            }
        }

        return $response;
    }
}
