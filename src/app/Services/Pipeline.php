<?php

namespace App\Services;

use App\Enums\PipelineStage;
use App\Enums\WorkspaceRole;
use App\Exceptions\CodedValidationException;
use App\Http\ErrorCode;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** All methods require the route's locked, transaction-local workspace context. */
class Pipeline
{
    public function __construct(private Audit $audit) {}

    public function canWrite(int $actorId, string $orgId): bool
    {
        $role = DB::table('memberships')->where('org_id', $orgId)->where('user_id', $actorId)
            ->whereNull('revoked_at')->value('role');

        return $role !== null && WorkspaceRole::from($role) !== WorkspaceRole::Viewer;
    }

    private function entries(string $orgId): Builder
    {
        return DB::table('pipeline_entries')->where('org_id', $orgId);
    }

    public function listing(string $orgId, array $filters): array
    {
        $query = $this->entries($orgId);
        if (isset($filters['q']) && $filters['q'] !== '') {
            // Literal substring search; user '%'/'_' are not SQL wildcards.
            $query->whereRaw('strpos(lower(brand_name), lower(?)) > 0', [$filters['q']]);
        }
        if (! empty($filters['due'])) {
            $query->whereNotNull('next_action_due')->where('next_action_due', '<=', now());
        }
        // Stage choices count every stage under the other filters, so a count matches the list choosing it shows.
        $stageCounts = $this->counts($query);
        if (! empty($filters['stage'])) {
            $query->where('stage', $filters['stage']);
        }
        $counts = empty($filters['stage']) ? $stageCounts
            : $this->counts($query);
        $totals = (clone $query)->selectRaw('currency, sum(value_minor)::text AS amount_minor, count(*)::int AS count')
            ->where('stage', '!=', PipelineStage::Lost->value)->groupBy('currency')->orderBy('currency')->get()->all();
        if (! empty($filters['cursor'])) {
            // ID lookup is scoped before its ordering values are used.
            $cursor = (clone $query)->where('id', $filters['cursor'])->first(['id', 'created_at']);
            abort_unless($cursor, 404);
            $query->whereRaw('(created_at, id) < (?::timestamptz, ?::uuid)', [$cursor->created_at, $cursor->id]);
        }
        $rows = $query->orderByDesc('created_at')->orderByDesc('id')->limit(26)->get();
        $more = $rows->count() > 25;
        $entries = $rows->take(25)->map(fn ($row) => $this->project($row))->values()->all();

        return ['entries' => $entries, 'nextCursor' => $more ? end($entries)['id'] : null,
            'counts' => $counts, 'stageCounts' => $stageCounts, 'totals' => $totals];
    }

    /** Leads per stage, in the order of the stages. */
    private function counts(Builder $query): array
    {
        $order = array_flip(array_column(PipelineStage::cases(), 'value'));

        return (clone $query)->selectRaw('stage, count(*)::int AS count')->groupBy('stage')->get()->sortBy(fn ($row) => $order[$row->stage])->values()->all();
    }

    public function detail(string $orgId, string $id): array
    {
        $entry = $this->entries($orgId)->where('id', $id)->first();
        abort_unless($entry, 404);
        $activities = DB::table('pipeline_activities')->where('org_id', $orgId)->where('pipeline_entry_id', $id)
            ->orderByDesc('occurred_at')->orderByDesc('id')->limit(50)->get(['id', 'kind', 'body', 'occurred_at'])
            ->map(fn ($row) => [...(array) $row, 'occurred_at' => Carbon::parse($row->occurred_at)->toIso8601String()])->all();

        // The latest onboarding request and the Brands this lead is shared with, so the drawer shows real status.
        $onboarding = DB::table('onboarding_requests')->where('org_id', $orgId)->where('pipeline_entry_id', $id)
            ->orderByDesc('created_at')->orderByDesc('id')->first(['id', 'status', 'created_at']);
        $sharing = DB::table('lead_registrations AS r')->join('partnerships AS p', 'p.id', '=', 'r.partnership_id')
            ->where('r.creator_org_id', $orgId)->where('r.pipeline_entry_id', $id)->where('r.state', 'active')
            ->orderBy('r.registered_at')->orderBy('r.id')
            ->get(['p.brand_name', 'r.registered_at', DB::raw('app_partnership_paused(p.id) AS paused'), 'r.campaign_id',
                DB::raw('(SELECT c.title FROM campaigns c WHERE c.id = r.campaign_id) AS campaign_title')])
            // The source campaign is read-only here; it is changed on the registration (D43).
            ->map(fn ($row) => ['brand_name' => $row->brand_name, 'paused' => (bool) $row->paused,
                'registered_at' => Carbon::parse($row->registered_at)->toIso8601String(),
                'campaign' => $row->campaign_id ? ['id' => $row->campaign_id, 'title' => $row->campaign_title] : null])->all();

        return [...$this->project($entry), 'notes' => $entry->notes, 'activities' => $activities,
            'updated_at' => Carbon::parse($entry->updated_at)->toIso8601String(),
            'onboarding' => $onboarding ? ['id' => $onboarding->id, 'status' => $onboarding->status,
                'created_at' => Carbon::parse($onboarding->created_at)->toIso8601String()] : null,
            'sharing' => $sharing];
    }

    private function project(object $row): array
    {
        return ['id' => $row->id, 'brand_name' => $row->brand_name, 'contact_name' => $row->contact_name,
            'contact_email' => $row->contact_email, 'stage' => $row->stage, 'value_minor' => (string) $row->value_minor,
            'currency' => $row->currency, 'version' => $row->version,
            'next_action_due' => $row->next_action_due ? Carbon::parse($row->next_action_due)->toIso8601String() : null];
    }

    public function create(int $actorId, string $orgId, array $data): string
    {
        abort_unless($this->canWrite($actorId, $orgId), 403);
        $id = (string) Str::uuid();
        DB::table('pipeline_entries')->insert([
            ...$data, 'id' => $id, 'org_id' => $orgId, 'stage' => PipelineStage::Lead->value,
        ]);
        $this->activity($actorId, $orgId, $id, 'created', 'Lead captured.');

        return $id;
    }

    public function change(int $actorId, string $orgId, string $id, int $version, string $kind, array $changes): void
    {
        abort_unless($this->canWrite($actorId, $orgId), 403);
        DB::select('SELECT pg_advisory_xact_lock(hashtextextended(?,0))', ['pilot:'.$orgId]);
        $entry = $this->entries($orgId)->where('id', $id)->lockForUpdate()->first();
        abort_unless($entry, 404);
        $this->checkVersion($entry->version, $version);
        $body = match ($kind) {
            'stage' => 'Stage changed from '.$entry->stage.' to '.$changes['stage'].'.',
            'snoozed' => 'Next action moved to '.Carbon::parse($changes['next_action_due'])->toIso8601String().'.',
            default => 'Lead details updated.',
        };
        $this->entries($orgId)->where('id', $id)->update([...$changes, 'version' => $version + 1, 'updated_at' => now()]);
        $this->activity($actorId, $orgId, $id, $kind, $body);
    }

    public function addActivity(int $actorId, string $orgId, string $id, int $version, string $kind, string $body): void
    {
        abort_unless($this->canWrite($actorId, $orgId), 403);
        DB::select('SELECT pg_advisory_xact_lock(hashtextextended(?,0))', ['pilot:'.$orgId]);
        $entry = $this->entries($orgId)->where('id', $id)->lockForUpdate()->first();
        abort_unless($entry, 404);
        $this->checkVersion($entry->version, $version);
        $this->entries($orgId)->where('id', $id)->update(['version' => $version + 1, 'updated_at' => now()]);
        $this->activity($actorId, $orgId, $id, $kind, $body);
    }

    private function checkVersion(int $actual, int $expected): void
    {
        if ($actual !== $expected) {
            throw CodedValidationException::conflict('version', 'This lead changed in another session. Reload the latest lead before saving again.');
        }
    }

    public function delete(int $actorId, string $orgId, string $id, int $version): void
    {
        abort_unless($this->canWrite($actorId, $orgId), 403);
        DB::select('SELECT pg_advisory_xact_lock(hashtextextended(?,0))', ['pilot:'.$orgId]);
        $entry = $this->entries($orgId)->where('id', $id)->lockForUpdate()->first();
        abort_unless($entry, 404);
        $this->checkVersion($entry->version, $version);
        if (DB::table('onboarding_requests')->where('org_id', $orgId)->where('pipeline_entry_id', $id)->exists()) {
            throw CodedValidationException::conflict('entry', 'This lead has onboarding history. Retain the lead and revoke invitation access from Onboarding requests.', ErrorCode::Conflict);
        }
        $this->entries($orgId)->where('id', $id)->delete();
        $this->audit->record($actorId, $orgId, 'pipeline.deleted', $id);
    }

    private function activity(int $actorId, string $orgId, string $id, string $kind, string $body): void
    {
        DB::table('pipeline_activities')->insert([
            'id' => (string) Str::uuid(), 'org_id' => $orgId, 'actor_id' => $actorId,
            'pipeline_entry_id' => $id, 'kind' => $kind, 'body' => $body,
        ]);
        $this->audit->record($actorId, $orgId, 'pipeline.'.$kind, $id);
    }
}
