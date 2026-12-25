<?php

namespace App\Http\Middleware;

use App\Http\ApiPath;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class UploadRestrictions
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! config('uploads.enabled') && $request->isMethod('post') && ApiPath::is($request, 'onboarding/form/*/documents')) {
            throw ValidationException::withMessages(['file' => 'Attachments are disabled in this staging. Continue without files.']);
        }

        return $next($request);
    }
}
