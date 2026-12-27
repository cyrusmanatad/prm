<?php

namespace App\Http\Queries;

use App\Enums\PipelineStage;
use App\Http\ApiPath;
use App\Services\Incentives;
use App\Services\LeadRegistrations;
use App\Services\Pipeline;
use App\Tenancy\ActiveWorkspace;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Shared projection for the partner page and legacy JSON clients; requires WorkspaceContext. */
class PipelinePage
{
    public function data(Request $request, Pipeline $pipeline): array
    {
        // The React list chooses its order, most recently active first by default. The Vue list keeps its own.
        $sorted = ApiPath::matched($request);
        $sort = in_array($request->input('sort'), array_keys(Pipeline::SORTS), true) ? $request->input('sort') : 'activity';
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:160'], 'stage' => ['nullable', Rule::enum(PipelineStage::class)],
            'due' => ['nullable', 'boolean'], 'entry' => ['nullable', 'uuid'],
            ...($sorted ? [
                'sort' => ['nullable', Rule::in(array_keys(Pipeline::SORTS))], 'direction' => ['nullable', Rule::in(['asc', 'desc'])],
                'cursor' => ['bail', 'nullable', 'string', fn (string $name, string $value, Closure $fail) => Pipeline::cursor($value, $sort) === null ? $fail('This page is not available. Start again from the first page.') : null],
            ] : ['cursor' => ['nullable', 'uuid']]),
        ]);
        if ($sorted) {
            $filters['sort'] = $sort;
        }
        $orgId = ActiveWorkspace::id($request);
        $payload = [...$pipeline->listing($orgId, $filters),
            'workspace' => ['id' => $orgId, 'name' => DB::table('organizations')->where('id', $orgId)->value('name')],
            'canWrite' => $pipeline->canWrite((int) $request->user()->id, $orgId),
            'stages' => PipelineStage::options(),
            'filters' => ['q' => $filters['q'] ?? '', 'stage' => $filters['stage'] ?? '', 'due' => (bool) ($filters['due'] ?? false)],
            'selected' => empty($filters['entry']) ? null : $pipeline->detail($orgId, $filters['entry']),
            // Connected Brands a new lead can optionally be registered with (D38). Owners and admins only.
            'registration' => ['canRegister' => ($leads = app(LeadRegistrations::class))->canManage($orgId), 'brands' => $leads->brands($orgId)],
            // Incentive rewards the Brands have delivered or approved (D44), for the summary row.
            'rewards' => app(Incentives::class)->partnerRewards($orgId),
        ];

        return $payload;
    }
}
