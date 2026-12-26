<?php

namespace App\Services;

use App\Enums\NextStep;
use App\Http\ApiPath;
use App\Http\Controllers\Auth\GoogleController;
use App\Tenancy\ActiveWorkspace;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Tells the React application which step comes next, in the order the middleware enforces: the authenticator comes
 * before account closure, because a closing owner cannot open the closure page without it. It never grants access.
 */
class SessionSteps
{
    public function __construct(private Authenticator $authenticator, private Workspaces $workspaces) {}

    public function next(Request $request): NextStep
    {
        $user = $request->user();
        if (! $user) {
            return NextStep::SignIn;
        }
        $id = (int) $user->id;
        if (! $user->hasVerifiedEmail()) {
            return NextStep::VerifyEmail;
        }
        if ($this->authenticator->enforced() && $this->authenticator->required($id)) {
            if ($user->admin_totp_confirmed_at === null) {
                return NextStep::AuthenticatorSetup;
            }
            if (! $this->authenticator->proven($request)) {
                return NextStep::AuthenticatorCheck;
            }
        }
        if (DB::getDriverName() === 'pgsql' && DB::selectOne('SELECT app_account_closing(?) AS closing', [$id])->closing) {
            return NextStep::AccountClosure;
        }

        return match (true) {
            GoogleController::pendingFor($request, $id) !== null => NextStep::GoogleLink,
            $user->registration_workspace_id && $user->registration_workspace_kind === 'brand'
                && ! collect($this->workspaces->listing($id))->contains('id', $user->registration_workspace_id) => NextStep::BrandRequest,
            $this->invited($request) => NextStep::Invitation,
            ActiveWorkspace::id($request) === null => NextStep::ChooseWorkspace,
            default => NextStep::App,
        };
    }

    /**
     * Added to the answers of sign-in, sign-out and the authenticator check on the API surface.
     *
     * @return array{next?: string}
     */
    public static function answer(Request $request): array
    {
        return ApiPath::matched($request) ? ['next' => app(self::class)->next($request)->value] : [];
    }

    private function invited(Request $request): bool
    {
        foreach (['partnership_join', 'partnership_token'] as $key) {
            $pending = $request->session()->get($key);
            if (is_array($pending) && ($pending['expires'] ?? 0) > time()) {
                return true;
            }
        }

        return false;
    }
}
