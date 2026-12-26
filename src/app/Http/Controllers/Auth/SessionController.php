<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Middleware\WorkspaceContext;
use App\Http\Requests\Auth\LoginRequest;
use App\Services\SessionSteps;
use App\Session\SessionRotation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class SessionController extends Controller
{
    public function store(LoginRequest $request): JsonResponse|RedirectResponse
    {
        $request->authenticate();

        return $this->signedIn($request, $request->route('portal'));
    }

    public function signedIn(Request $request, ?string $portal): JsonResponse|RedirectResponse
    {
        // Suspended identities cannot sign in. The message is the same whatever the reason for the suspension.
        if (DB::getDriverName() === 'pgsql' && DB::selectOne('SELECT app_account_suspended(?) AS suspended', [Auth::id()])->suspended) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
            throw ValidationException::withMessages(['email' => 'This account\'s access is suspended. Contact support.'])
                ->redirectTo(($portal ? '/'.$portal : '').'/login');
        }
        $request->session()->forget('url.intended');
        if (in_array($portal, ['brand', 'partner', 'professional'], true)) {
            $request->session()->put('portal', $portal);
        } else {
            $request->session()->forget('portal');
        }
        $request->session()->regenerate(destroy: true);
        // Credited once, to the creator workspace this sign-in enters, after suspension, verification and MFA checks (D38).
        $request->session()->put(WorkspaceContext::SIGN_IN, ['user' => (int) $request->user()->id, 'at' => time()]);

        if (DB::getDriverName() === 'pgsql' && DB::selectOne('SELECT app_account_closing(?) AS closing', [$request->user()->id])->closing) {
            return $this->completed($request, ['verified' => true, ...SessionSteps::answer($request)], '/account/closure');
        }

        if ($request->user()->hasVerifiedEmail() && GoogleController::pendingFor($request, (int) $request->user()->id)) {
            return $this->completed($request, ['verified' => true, ...SessionSteps::answer($request)], '/account/google');
        }

        return $this->completed($request, ['verified' => $request->user()->hasVerifiedEmail(), ...SessionSteps::answer($request)],
            $request->user()->hasVerifiedEmail() ? (($portal || $request->user()->registration_workspace_id || ($request->session()->has('partnership_token') || $request->session()->has('partnership_join'))) ? '/portal/enter' : '/workspaces') : '/verify-email');
    }

    public function destroy(Request $request): JsonResponse|RedirectResponse
    {
        $id = $request->session()->getId();
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        SessionRotation::endSuccessors($request->session(), $id);
        $request->session()->regenerateToken();

        Inertia::clearHistory();

        return $this->completed($request, ['message' => 'Signed out', ...SessionSteps::answer($request)], '/login');
    }
}
