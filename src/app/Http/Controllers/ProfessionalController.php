<?php

namespace App\Http\Controllers;

use App\Services\InvoiceDrafts;
use App\Services\PilotEntitlements;
use App\Services\Pipeline;
use App\Services\ProfessionalHub;
use App\Support\CsvDownload;
use App\Tenancy\ActiveWorkspace;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class ProfessionalController extends Controller
{
    public function index(Request $request, PilotEntitlements $entitlements, ProfessionalHub $hub, Pipeline $pipeline): mixed
    {
        $workspace = DB::table('organizations')->where('id', ActiveWorkspace::id($request))->first(['id', 'name', 'kind', 'experience']);
        abort_unless($workspace?->experience === 'professional', 404);
        $actor = (int) $request->user()->id;
        $owner = (bool) DB::selectOne("SELECT app_has_membership(?::uuid, ARRAY['owner']) AS allowed", [$workspace->id])->allowed;
        $subscription = $entitlements->state($workspace->id);
        $payload = ['workspace' => $workspace, 'subscription' => $subscription, 'isOwner' => $owner,
            'canWrite' => $subscription['state'] === 'active' && $pipeline->canWrite($actor, $workspace->id),
            'summary' => $hub->summary($workspace->id, $actor, $owner), 'upNext' => $hub->upNext($workspace->id)];

        return $request->expectsJson() && ! $request->header('X-Inertia') ? response()->json($payload) : Inertia::render('Professional', $payload);
    }

    public function export(Request $request, string $resource, InvoiceDrafts $finance): mixed
    {
        $org = ActiveWorkspace::id($request);
        abort_unless(DB::table('organizations')->where('id', $org)->value('experience') === 'professional', 404);
        $columns = match ($resource) {
            'leads' => ['pipeline_entries', ['id', 'brand_name', 'contact_name', 'contact_email', 'stage', 'currency', 'value_minor', 'next_action_due', 'notes']],
            'contacts' => ['brand_contacts', ['id', 'name', 'email', 'company', 'notes']],
            'reminders' => ['reminders', ['id', 'title', 'due_at', 'completed_at']],
            'invoices' => ['invoice_drafts', ['id', 'recipient_name', 'currency', 'status', 'total_minor', 'due_date', 'lines']],
            'payments' => ['manual_payments', ['id', 'currency', 'amount_minor', 'received_on', 'evidence_reference', 'status', 'correction_of', 'allocations', 'reversals']],
            default => abort(404),
        };
        if (in_array($resource, ['invoices', 'payments'], true)) {
            $finance->authorize((int) $request->user()->id, $org);
        }
        // Materialize within the tenant transaction, never stream deferred RLS queries.
        $rows = [];
        foreach (DB::table($columns[0])->where('org_id', $org)->orderBy('id')->cursor() as $row) {
            if ($resource === 'invoices') {
                $row->lines = json_encode(DB::table('invoice_draft_lines')->where('org_id', $org)->where('invoice_id', $row->id)->orderBy('position')
                    ->get(['position', 'description', 'quantity', DB::raw('unit_price_minor::text AS unit_price_minor'), DB::raw('total_minor::text AS total_minor')])->all(), JSON_THROW_ON_ERROR);
            }
            if ($resource === 'payments') {
                $allocations = DB::table('payment_allocations')->where('org_id', $org)->where('payment_id', $row->id)->orderBy('id')
                    ->get(['id', 'invoice_id', DB::raw('amount_minor::text AS amount_minor'), 'created_at']);
                $row->allocations = json_encode($allocations->all(), JSON_THROW_ON_ERROR);
                $row->reversals = json_encode(DB::table('payment_allocation_reversals')->where('org_id', $org)->whereIn('allocation_id', $allocations->pluck('id'))->orderBy('id')
                    ->get(['id', 'allocation_id', 'reason', 'created_at'])->all(), JSON_THROW_ON_ERROR);
            }
            $rows[] = array_map(fn ($column) => $row->{$column} ?? '', $columns[1]);
        }

        return CsvDownload::make('professional-'.$resource.'.csv', array_map(fn ($column) => $column === 'brand_name' ? 'client_name' : $column, $columns[1]), $rows);
    }
}
