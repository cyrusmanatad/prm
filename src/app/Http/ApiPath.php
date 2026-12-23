<?php

namespace App\Http;

use Illuminate\Http\Request;
use Illuminate\Routing\Route;
use Illuminate\Support\Str;

/**
 * The request path as written in routes/web.php, on either surface. The matched route decides whether the request is
 * on the API surface; the text of the address never does.
 */
final class ApiPath
{
    public const PREFIX = 'api/app';

    /** Route action that marks a registration on the API surface. */
    public const ACTION = 'api_surface';

    public static function matched(Request $request): bool
    {
        $route = $request->route();

        return $route instanceof Route && $route->getAction(self::ACTION) === true;
    }

    public static function of(Request $request): string
    {
        return self::strip($request, $request->path());
    }

    public static function is(Request $request, string ...$patterns): bool
    {
        return Str::is($patterns, self::strip($request, $request->decodedPath()));
    }

    /** Counts from 1, as Request::segment does. */
    public static function segment(Request $request, int $index): ?string
    {
        $segments = array_values(array_filter(explode('/', self::strip($request, $request->decodedPath())), fn (string $part) => $part !== ''));

        return $segments[$index - 1] ?? null;
    }

    private static function strip(Request $request, string $path): string
    {
        if (! self::matched($request)) {
            return $path;
        }

        return $path === self::PREFIX ? '/' : (str_starts_with($path, self::PREFIX.'/') ? substr($path, strlen(self::PREFIX) + 1) : $path);
    }
}
