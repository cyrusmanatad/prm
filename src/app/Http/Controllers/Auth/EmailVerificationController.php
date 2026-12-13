<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Tenancy\TenantContext;
use Illuminate\Foundation\Auth\EmailVerificationRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class EmailVerificationController extends Controller
{
    public function verify(EmailVerificationRequest $request, TenantContext $context): JsonResponse|RedirectResponse
    {
        // The database verifies only the signed-in account's current address (M6-05 S1-01).
        $context->run((int) $request->user()->id, null, fn () => $request->fulfill());

        return $this->completed($request, ['message' => 'Email verified'], ($request->session()->has('portal') || $request->user()->registration_workspace_id || ($request->session()->has('partnership_token') || $request->session()->has('partnership_join'))) ? '/portal/enter' : '/workspaces');
    }

    public function send(Request $request): JsonResponse|RedirectResponse
    {
        if (! $request->user()->hasVerifiedEmail()) {
            $request->user()->sendEmailVerificationNotification();
        }

        return $this->completed($request, ['message' => 'Verification link requested'], '/verify-email');
    }
}
