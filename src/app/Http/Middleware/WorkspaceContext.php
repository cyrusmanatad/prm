<?php

namespace App\Http\Middleware;

use App\Exceptions\CodedHttpException;
use App\Exceptions\RefusedResponse;
use App\Http\ApiPath;
use App\Http\ErrorCode;
use App\Services\PilotEntitlements;
use App\Tenancy\ActiveWorkspace;
use App\Tenancy\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class WorkspaceContext
{
    public const SUSPENDED = 'This workspace\'s access is suspended. Its records are kept. Contact support.';

    /** Session marker left by a completed password sign-in until its first workspace is entered. */
    public const SIGN_IN = 'workspace_sign_in';

    /** A sign-in that enters no workspace within this many seconds is not credited to one. */
    private const SIGN_IN_WINDOW = 3600;

    public function __construct(private TenantContext $context) {}

    public function handle(Request $request, Closure $next): Response
    {
        $api = ApiPath::matched($request);
        $orgId = $api ? ActiveWorkspace::resolve($request, $this->context) : ActiveWorkspace::id($request);
        throw_unless(is_string($orgId), new CodedHttpException(409, ErrorCode::WorkspaceRequired, 'Select a workspace first.'));
        if (preg_match('/^[0-9a-f-]{36}$/', $orgId)) {
            self::refuseSuspended($orgId);
        }

        if (! $api) {
            return $this->run($request, $orgId, $next);
        }
        try {
            $response = $this->run($request, $orgId, $next);
        } catch (RefusedResponse $refused) {
            $response = $refused->response;
        }
        $response->headers->set(ActiveWorkspace::HEADER, $orgId);

        return $response;
    }

    public static function refuseSuspended(string $orgId): void
    {
        throw_if(DB::selectOne('SELECT app_workspace_suspended(?::uuid) AS suspended', [$orgId])->suspended, new CodedHttpException(403, ErrorCode::WorkspaceSuspended, self::SUSPENDED));
    }

    /** Credits a recent sign-in to the workspace of the open tenant context. The caller forgets the marker afterwards. */
    public static function creditSignIn(Request $request): void
    {
        $signIn = $request->session()->get(self::SIGN_IN);
        if (is_array($signIn) && (int) ($signIn['user'] ?? 0) === (int) $request->user()->id && time() - (int) ($signIn['at'] ?? 0) <= self::SIGN_IN_WINDOW) {
            DB::selectOne('SELECT app_record_workspace_sign_in() AS recorded');
        }
    }

    private function run(Request $request, string $orgId, Closure $next): Response
    {
        return $this->context->run((int) $request->user()->id, $orgId, function () use ($request, $next) {

            $professional = DB::table('organizations')->where('id', ActiveWorkspace::id($request))->value('experience') === 'professional';
            Inertia::share('workspaceExperience', $professional ? 'professional' : 'partner');
            Inertia::share('professionalSubscription', $professional ? app(PilotEntitlements::class)->state(ActiveWorkspace::id($request)) : null);
            if (ApiPath::is($request, 'professional/*') && ! $professional) {
                abort(404);
            }
            if (ApiPath::matched($request)) {
                $response = $next($request);
                abort_if($response instanceof StreamedResponse, 500);
                // Laravel turns an error of the action into a response here, inside the transaction. Without this, what
                // the action wrote before it failed would be saved. A redirect counts too, because ApiSurface answers it
                // with an error. Sign-ins are credited by the enter step instead.
                throw_if(($response->exception ?? null) !== null || $response->getStatusCode() >= 300, new RefusedResponse($response));

                return $response;
            }
            // This middleware runs after the account-suspension, verification and owner-MFA checks, so only a
            // completed sign-in reaches it. The database records nothing for Brand workspaces.
            self::creditSignIn($request);
            // Materialize responses before leaving the transaction; no streamed
            // or deferred tenant queries may run after this middleware returns.
            $response = $next($request);
            abort_if($response instanceof StreamedResponse, 500);
            // One workspace per sign-in: the marker is consumed by the first workspace request that returns a response.
            $request->session()->forget(self::SIGN_IN);

            if ($professional && $response->isRedirection()) {
                $location = $response->headers->get('Location');
                $response->headers->set('Location', str_replace(['/partner/media-kit', '/partner/'], ['/professional/profile', '/professional/'], $location));
            }

            return $response;
        });
    }
}
