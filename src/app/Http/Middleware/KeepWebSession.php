<?php

namespace App\Http\Middleware;

use App\Session\RevocableSessionHandler;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Open Vue tabs share the session with the API surface. An API request that changed nothing in it does not save its
 * contents: a slow read would otherwise bring back a workspace, a one-time link or a sign-in marker that another
 * request has replaced or used up in the meantime. Values flashed for the next Vue page never expire here either.
 */
class KeepWebSession
{
    public function handle(Request $request, Closure $next): Response
    {
        $session = $request->session();
        $before = [$session->getId(), $session->all()];
        $response = $next($request);
        $handler = $session->getHandler();
        if ($handler instanceof RevocableSessionHandler && $before === [$session->getId(), $session->all()]) {
            $handler->keepContents();
        }
        $session->reflash();

        return $response;
    }
}
