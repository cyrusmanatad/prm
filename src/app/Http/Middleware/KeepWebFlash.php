<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Values flashed for the next Vue page live for one more request of the session. A request on the API surface must not
 * be that request, or a one-time link would be gone before its page shows it.
 */
class KeepWebFlash
{
    public function handle(Request $request, Closure $next): Response
    {
        $request->session()->reflash();

        return $next($request);
    }
}
