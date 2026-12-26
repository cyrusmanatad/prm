<?php

namespace App\Http\Middleware;

use App\Http\ApiPath;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * First global middleware. Laravel matches routes on the decoded path, so another spelling of the prefix would also
 * reach the API surface. Only the literal prefix is accepted. After it, dot segments and encoded slashes, backslashes
 * and percent signs are refused: no route parameter needs them. Nothing is rewritten.
 */
class RefuseApiPrefixVariants
{
    public function handle(Request $request, Closure $next): Response
    {
        $raw = $request->getPathInfo();
        $path = self::normalize($raw);
        if ($path !== '/api' && ! str_starts_with($path, '/api/')) {
            return $next($request);
        }
        $prefix = '/'.ApiPath::PREFIX;
        // `/index.php/api/app` arrives here without its first part, which is then the base address.
        if ($request->getBaseUrl() !== '' || ($raw !== $prefix && ! str_starts_with($raw, $prefix.'/'))) {
            return ApiSurface::notFound();
        }
        $rest = substr($raw, strlen($prefix));
        $nested = self::normalize($rest);
        if (preg_match('#//|\\\\|%(?:2f|5c|25)#i', $rest) || preg_match('#/\.{1,2}(?:/|$)#', $nested) || $nested === '/api' || str_starts_with($nested, '/api/')) {
            return ApiSurface::notFound();
        }

        return ApiSurface::guard($next($request));
    }

    /** Fully decoded, lower case, single slashes. */
    private static function normalize(string $path): string
    {
        for ($round = 0; $round < 5 && ($decoded = rawurldecode($path)) !== $path; $round++) {
            $path = $decoded;
        }

        return strtolower((string) preg_replace('#[/\\\\]+#', '/', $path));
    }
}
