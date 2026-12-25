<?php

namespace App\Http\Controllers;

use App\Enums\Appearance;
use App\Exceptions\CodedHttpException;
use App\Http\Controllers\Auth\GoogleController;
use App\Http\ErrorCode;
use App\Http\Middleware\WorkspaceContext;
use App\Services\PilotEntitlements;
use App\Services\SessionSteps;
use App\Services\UploadSafety;
use App\Services\Workspaces;
use App\Tenancy\ActiveWorkspace;
use App\Tenancy\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** API surface only: who is signed in, what comes next, and entering a workspace. */
class SessionContextController extends Controller
{
    public function __construct(private SessionSteps $steps, private Workspaces $workspaces, private TenantContext $context) {}

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        $id = (int) $user->id;
        $workspace = $problem = null;
        $settled = ! $this->steps->next($request)->blocksWorkspaces();
        if ($settled && $request->headers->has(ActiveWorkspace::HEADER)) {
            try {
                $workspace = $this->workspace($request, ActiveWorkspace::resolve($request, $this->context));
            } catch (CodedHttpException $refused) {
                throw_if($refused->errorCode === ErrorCode::WorkspaceRequired, $refused);
                ActiveWorkspace::leave($request);
                $problem = $refused->errorCode->value;
            }
        }

        return $this->answer($workspace, [
            'user' => ['id' => $id, 'name' => $user->name, 'email' => $user->email, 'emailVerified' => $user->hasVerifiedEmail(), 'appearance' => Appearance::for($request)->value],
            'next' => $this->steps->next($request)->value,
            'workspace' => $workspace,
            'workspaceProblem' => $problem,
            'workspaces' => $settled ? $this->workspaces->listing($id) : [],
            'features' => ['google' => GoogleController::enabled(), 'uploads' => (bool) config('uploads.enabled'), 'unscannedUploads' => UploadSafety::unscannedAllowed()],
            // Presentation only, as on the web surface: administration authorizes every request itself.
            'platformAccess' => $settled && $this->context->run($id, null, fn () => DB::table('platform_grants')
                ->where('user_id', $id)->whereNull('revoked_at')->whereRaw('cardinality(permissions) > 0')->exists()),
        ]);
    }

    /** Opens a workspace in this browser tab. The workspace of open Vue tabs stays as it is. */
    public function enter(Request $request): JsonResponse
    {
        $named = $request->validate(['workspace_id' => ['sometimes', 'nullable', 'uuid']])['workspace_id'] ?? null;
        $created = $this->workspaces->createRegistered($request->user());
        // Owning the new workspace can make the authenticator necessary. Nothing is opened or credited before that step.
        $step = $this->steps->next($request);
        if ($step->blocksWorkspaces()) {
            return $this->answer(null, ['workspace' => null, 'next' => $step->value]);
        }
        $listing = $this->workspaces->listing((int) $request->user()->id);
        $id = $named ?? $created ?? (count($listing) === 1 ? $listing[0]->id : null);
        $workspace = null;
        if ($id !== null) {
            ActiveWorkspace::choose($request, $id, $this->context);
            $workspace = $this->workspace($request, $id, credit: true);
            $request->session()->forget(WorkspaceContext::SIGN_IN);
        }

        return $this->answer($workspace, ['workspace' => $workspace, 'next' => $this->steps->next($request)->value]);
    }

    /** @return array{id: string, name: string, kind: string, experience: string, role: string, plan: array|null} */
    private function workspace(Request $request, string $id, bool $credit = false): array
    {
        WorkspaceContext::refuseSuspended($id);
        $user = (int) $request->user()->id;

        return $this->context->run($user, $id, function () use ($request, $user, $id, $credit): array {
            if ($credit) {
                WorkspaceContext::creditSignIn($request);
            }
            $row = DB::table('organizations')->join('memberships', 'memberships.org_id', '=', 'organizations.id')
                ->where('memberships.user_id', $user)->whereNull('memberships.revoked_at')->where('organizations.id', $id)
                ->first(['organizations.id', 'organizations.name', 'organizations.kind', 'organizations.experience', 'memberships.role']);
            throw_unless($row, new CodedHttpException(403, ErrorCode::MembershipRevoked, 'Workspace access is no longer available.'));

            return [...(array) $row, 'plan' => $row->experience === 'professional' ? app(PilotEntitlements::class)->state($id) : null];
        });
    }

    private function answer(?array $workspace, array $answer): JsonResponse
    {
        return response()->json($answer)->withHeaders($workspace ? [ActiveWorkspace::HEADER => $workspace['id']] : []);
    }
}
