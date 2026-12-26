<?php

namespace App\Http;

use Illuminate\Routing\Route;

/**
 * The routes that answer on the API surface. Every route is registered there, and all others are refused until the
 * wave that needs them opens them here together with their tests.
 */
final readonly class ApiRoutes
{
    /** Method and address as written in routes/web.php and routes/api-app.php. */
    public const OPEN = [
        'POST login',
        'POST logout',
        'POST account/authenticator/verify',
        'POST account/authenticator/recover',
        'GET session/context',
        'POST workspace/enter',
        'POST workspace/select',
        'GET pipeline',
        'GET pipeline/{entry}',
        'POST pipeline',
        'PATCH pipeline/{entry}',
        'POST pipeline/{entry}/stage',
    ];

    /** @param  list<string>|null  $open  Tests pass null to open every route. */
    public function __construct(private ?array $open = self::OPEN) {}

    public function allows(Route $route): bool
    {
        if ($this->open === null) {
            return true;
        }
        $uri = substr($route->uri(), strlen(ApiPath::PREFIX) + 1);
        foreach ($route->methods() as $method) {
            if (in_array($method.' '.$uri, $this->open, true)) {
                return true;
            }
        }

        return false;
    }
}
