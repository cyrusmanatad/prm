<?php

namespace App\Http\Middleware;

use App\Exceptions\CodedHttpException;
use App\Http\ApiPath;
use App\Http\ErrorCode;
use Closure;
use Illuminate\Auth\Middleware\EnsureEmailIsVerified;

/** The framework's check, with a code on the API surface. */
class EnsureVerified extends EnsureEmailIsVerified
{
    public function handle($request, Closure $next, $redirectToRoute = null)
    {
        if (ApiPath::matched($request) && ! $request->user()?->hasVerifiedEmail()) {
            throw new CodedHttpException(403, ErrorCode::EmailUnverified, 'Your email address is not verified.');
        }

        return parent::handle($request, $next, $redirectToRoute);
    }
}
