<?php

namespace App\Http\Controllers;

use App\Http\ApiPath;
use App\Http\Queries\PipelinePage;
use App\Services\LeadRegistrations;
use App\Services\NotificationOutbox;
use App\Services\Pipeline;
use App\Services\Workspaces;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;

class PortalController extends Controller
{
    public function enter(Request $request, Workspaces $workspaces)
    {
        $user = $request->user();
        if ($user->registration_workspace_id && $user->registration_workspace_kind === 'brand') {
            // A Brand workspace is created only by an approved request (D37). The registration intent stays on the
            // account until a request is submitted, so it survives sign-out, another browser and interrupted verification.
            if (! collect($workspaces->listing((int) $user->id))->contains('id', $user->registration_workspace_id)) {
                return redirect('/brand/requests');
            }
            // Provisioned before review existed and never cleared: the workspace is already theirs.
            $user->forceFill(['registration_workspace_id' => null, 'registration_workspace_kind' => null, 'registration_workspace_experience' => null])->save();
        }
        if ($user->registration_workspace_id) {
            $id = $workspaces->create((int) $user->id, $user->name, $user->registration_workspace_kind, $user->registration_workspace_id, $user->registration_workspace_experience ?? 'partner');
            $request->session()->put('active_org_id', $id);
            $user->forceFill(['registration_workspace_id' => null, 'registration_workspace_kind' => null, 'registration_workspace_experience' => null])->save();
        }
        if ($request->session()->has('partnership_join')) {
            return redirect('/join/select');
        }
        $listing = $workspaces->listing((int) $request->user()->id);
        $preference = $request->session()->has('partnership_token') ? null : $request->session()->get('portal');
        $selected = collect($listing)->first(fn ($row) => $row->id === $request->session()->get('active_org_id') && (! $preference || ($row->kind === ($preference === 'brand' ? 'brand' : 'creator') && ($preference === 'brand' || $row->experience === ($preference === 'professional' ? 'professional' : 'partner')))));
        if (! $selected) {
            $matching = collect($listing)->filter(fn ($row) => ! $preference || ($row->kind === ($preference === 'brand' ? 'brand' : 'creator') && ($preference === 'brand' || $row->experience === ($preference === 'professional' ? 'professional' : 'partner'))));
            $selected = $matching->count() === 1 ? $matching->first() : null;
        }
        if (! $selected) {
            // The Brand entrance with no Brand workspace leads to the request page, where review status is shown.
            return redirect($preference === 'brand' && ! collect($listing)->contains('kind', 'brand') ? '/brand/requests' : '/workspaces');
        }
        $request->session()->put('active_org_id', $selected->id);

        // Signing in lands on the workspace's Home (D47).
        return redirect($request->session()->has('partnership_token') && $selected->kind === 'creator' ? '/partnerships/accept' : ($selected->kind === 'brand' ? '/brand/home' : ($selected->experience === 'professional' ? '/professional/home' : '/partner/home')));
    }

    public function acceptancePage(Request $request)
    {
        $token = $request->session()->get('partnership_token');
        $valid = is_array($token) && $token['expires'] > time();
        if (! $valid) {
            $request->session()->forget('partnership_token');
        }

        return Inertia::render('AcceptPartnership', ['savedToken' => $valid ? decrypt($token['encrypted']) : '']);
    }

    public function prepare(Request $request)
    {
        $data = $request->validate(['token' => ['required', 'string', 'regex:/^[a-f0-9]{64}$/'], 'choose' => ['sometimes', 'boolean']]);
        $request->session()->forget('partnership_join');
        $request->session()->put('partnership_token', ['encrypted' => encrypt($data['token']), 'expires' => time() + 900]);
        $request->session()->put('portal', 'partner');

        return redirect($request->user() ? ($request->user()->hasVerifiedEmail() ? (! empty($data['choose']) ? '/workspaces' : '/portal/enter') : '/verify-email') : '/partner/login');
    }

    public function index(Request $request, Pipeline $pipeline, LeadRegistrations $leads)
    {
        $org = $request->session()->get('active_org_id');
        $workspace = DB::table('organizations')->where('id', $org)->first(['id', 'name', 'kind', 'experience']);
        $portal = ApiPath::is($request, 'brand') ? 'brand' : 'partner';
        if ($workspace?->experience === 'professional' && ! ApiPath::is($request, 'professional*') && (! $request->expectsJson() || $request->header('X-Inertia'))) {
            return redirect('/professional/leads'.($request->getQueryString() ? '?'.$request->getQueryString() : ''));
        }
        if (! $workspace || $workspace->kind !== ($portal === 'brand' ? 'brand' : 'creator')) {
            return redirect('/workspaces');
        }
        if (ApiPath::is($request, 'partner') && (! $request->expectsJson() || $request->header('X-Inertia'))) {
            return redirect('/partner/leads'.($request->getQueryString() ? '?'.$request->getQueryString() : ''));
        }
        // `paused` tells a participant only that the other party's workspace is suspended; the relationship itself is unchanged.
        if ($portal === 'brand') {
            // The Brand roster is paged in PostgreSQL; `metrics` are full-result figures independent of the page and search.
            $roster = $request->validate(['q' => ['nullable', 'string', 'max:120'], 'page' => ['nullable', 'integer', 'min:1', 'max:100000'],
                'sort' => ['nullable', 'string', 'in:'.implode(',', array_keys(LeadRegistrations::ROSTER_SORTS))]]);
            $page = $leads->roster($org, $roster['q'] ?? '', (int) ($roster['page'] ?? 1), $leads->clock(), $roster['sort'] ?? 'since');
            // `relationships` keeps its earlier shape for existing consumers and now holds the current roster page only.
            $relationships = array_map(fn ($row) => (object) ['id' => $row['id'], 'brand_name' => $row['brand_name'], 'creator_name' => $row['creator_name'],
                'status' => $row['status'], 'accepted_at' => $row['accepted_at'], 'paused' => $row['paused']], $page['rows']);
        } else {
            $relationships = DB::table('partnerships')->orderBy('accepted_at')->orderBy('id')->get(['id', 'brand_name', 'creator_name', 'status', 'accepted_at', DB::raw('app_partnership_paused(id) AS paused')])->all();
        }
        $data = ['portal' => $portal, 'workspace' => $workspace, 'relationships' => $relationships,
            'canManage' => (bool) DB::selectOne("SELECT app_has_membership(?::uuid, ARRAY['owner','admin']) AS allowed", [$org])->allowed,
            'invitations' => DB::table('partner_invitations as i')->leftJoin('notification_outbox as n', 'n.subject_id', '=', 'i.id')
                ->orderByDesc('i.created_at')->limit(100)->get(['i.id', 'i.recipient_email', 'i.created_at', 'i.expires_at', 'n.state as email_state',
                    // A pending invitation past its expiry can no longer be accepted; it is stored as expired only on the next invitation.
                    DB::raw("CASE WHEN i.status = 'pending' AND i.expires_at <= now() THEN 'expired' ELSE i.status END AS status")])->all(),
            'pipeline' => $portal === 'partner' ? app(PipelinePage::class)->data($request, $pipeline) : null];
        if ($portal === 'brand') {
            $link = DB::table('partner_join_links')->whereNull('revoked_at')->first();
            $data['joinLink'] = $link ? ['id' => $link->id, ...PartnerJoinController::share(decrypt($link->sealed_code))] : null;
            $data['partners'] = $page['rows'];
            $data['partnerPagination'] = ['page' => $page['page'], 'perPage' => $page['perPage'], 'total' => $page['total']];
            $data['partnerFilters'] = ['q' => $roster['q'] ?? '', 'sort' => $roster['sort'] ?? 'since'];
            $data['metrics'] = $leads->metrics($org);
        }
        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json($data);
        }

        return Inertia::render('Portal', [...$data, 'inviteUrl' => $request->session()->has('partner_invite_url') ? decrypt($request->session()->pull('partner_invite_url')) : null]);
    }

    public function invite(Request $request, NotificationOutbox $outbox)
    {
        $data = $request->validate(['email' => ['required', 'email:rfc', 'max:255'], 'send_email' => ['sometimes', 'boolean']]);
        $token = bin2hex(random_bytes(32));
        $id = (string) Str::uuid();
        $ok = DB::selectOne('SELECT app_invite_partner(?::uuid,?::text,?::text) AS allowed', [$id, $data['email'], hash('sha256', $token)])->allowed;
        abort_unless($ok, 409, 'Invitation unavailable. Check your role and outstanding invitations.');
        $url = rtrim(config('app.url'), '/').'/partnerships/accept#'.$token;
        if (! empty($data['send_email'])) {
            $outbox->invitation((int) $request->user()->id, $request->session()->get('active_org_id'), $id, $url);
        }
        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['id' => $id, 'url' => $url], 201);
        }

        // Encrypted at rest in the session; consumed on the next browser portal render.
        $message = ! empty($data['send_email']) ? 'Invitation email queued for '.$data['email'] : 'Invitation link created';

        return redirect('/brand')->with('partner_invite_url', encrypt($url))->with('status', $message);
    }

    public function accept(Request $request)
    {
        $data = $request->validate(['token' => ['required', 'string', 'regex:/^[a-f0-9]{64}$/'], 'consent' => ['accepted']]);
        $ok = DB::selectOne('SELECT app_accept_partner(?::text,?::uuid) AS allowed', [hash('sha256', $data['token']), (string) Str::uuid()])->allowed;
        abort_unless($ok, 404, 'Invitation unavailable. Check your recipient account, creator workspace and invitation expiry.');

        $request->session()->forget('partnership_token');

        return $this->completed($request, ['message' => 'Partnership accepted'], '/partner/leads');
    }

    public function revoke(Request $request, string $record)
    {
        $ok = DB::selectOne('SELECT app_revoke_partner(?::uuid,?::uuid,?::boolean) AS allowed', [$record, (string) Str::uuid(), ApiPath::is($request, 'partner-invitations/*') ? 'true' : 'false'])->allowed;
        abort_unless($ok, 404);

        // Stays on the page the action was taken from; only sign-in lands on Home (D47).
        $org = DB::table('organizations')->where('id', $request->session()->get('active_org_id'))->first(['kind', 'experience']);
        $back = ! $org ? '/portal/enter' : ($org->kind === 'brand' ? '/brand' : ($org->experience === 'professional' ? '/professional' : '/partner/leads'));

        return $this->completed($request, ['message' => ApiPath::is($request, 'partner-invitations/*') ? 'Invitation revoked' : 'Partnership ended'], $back);
    }
}
