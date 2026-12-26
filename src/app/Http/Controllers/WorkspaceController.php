<?php

namespace App\Http\Controllers;

use App\Http\ApiPath;
use App\Http\Middleware\WorkspaceContext;
use App\Services\Workspaces;
use App\Tenancy\ActiveWorkspace;
use App\Tenancy\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class WorkspaceController extends Controller
{
    public function index(Request $request, Workspaces $workspaces, TenantContext $context): JsonResponse|Response
    {
        $listing = $workspaces->listing((int) $request->user()->id);
        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['workspaces' => $listing]);
        }
        $selected = ActiveWorkspace::id($request);
        $revoked = $selected !== null && ! in_array($selected, array_column($listing, 'id'), true);
        if ($revoked) {
            $request->session()->forget('active_org_id');
        }

        $id = (int) $request->user()->id;
        // Authenticator status only (no secrets or recovery counts); owners and enrolled accounts must use it.
        $mfa = $context->run($id, null, fn () => json_decode(DB::selectOne('SELECT app_account_mfa_state() AS data')->data, true, flags: JSON_THROW_ON_ERROR));

        // Materialized allowlisted data only; no lazy tenant queries after context closes.
        return Inertia::render('Workspaces', [
            'workspaces' => $listing, 'activeOrgId' => $revoked ? null : $selected,
            'accessRevoked' => $revoked,
            'security' => ['enrolled' => (bool) $mfa['enrolled'], 'required' => $mfa['owner'] || $mfa['enrolled']],
        ]);
    }

    public function store(Request $request, Workspaces $workspaces): JsonResponse|RedirectResponse
    {
        // Brand workspaces are created only by an approved request (D37); this endpoint cannot bypass review.
        $data = $request->validate(['name' => ['required', 'string', 'max:120'], 'kind' => ['sometimes', 'in:creator'], 'experience' => ['sometimes', 'in:partner,professional']],
            ['kind.in' => 'Brand workspaces are created after review. Submit a Brand workspace request instead.']);
        $orgId = $workspaces->create((int) $request->user()->id, $data['name'], 'creator', experience: $data['experience'] ?? 'partner');
        $request->session()->put('active_org_id', $orgId);

        return $this->completed($request, ['id' => $orgId, 'message' => 'Workspace created'], $request->session()->has('partnership_join') ? '/join/select' : '/workspaces', 201);
    }

    public function select(Request $request, Workspaces $workspaces, TenantContext $context): JsonResponse|RedirectResponse
    {
        $data = $request->validate(['org_id' => ['required', 'uuid']]);
        if (ApiPath::matched($request)) {
            ActiveWorkspace::choose($request, $data['org_id'], $context);
            ActiveWorkspace::leave($request);
            WorkspaceContext::refuseSuspended($data['org_id']);
        }
        $workspaces->select((int) $request->user()->id, $data['org_id']);
        $request->session()->forget('portal');
        // The session is kept: choosing a workspace proves nothing new, and access is checked on every request.
        $request->session()->put('active_org_id', $data['org_id']);

        return $this->completed($request, ['message' => 'Workspace selected'], $request->session()->has('partnership_join') ? '/join/select' : ($request->session()->has('partnership_token') ? '/partnerships/accept' : '/workspaces'));
    }

    public function update(Request $request, Workspaces $workspaces): JsonResponse|RedirectResponse
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:120']]);
        $workspaces->rename((int) $request->user()->id, ActiveWorkspace::id($request), $data['name']);

        return $this->completed($request, ['message' => 'Workspace updated'], '/workspaces');
    }
}
