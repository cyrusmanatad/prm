<?php

namespace App\Services;

use Carbon\Carbon;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Partner setup (D45, Part A): the Partner's profile and payout methods, what it shares per relationship, and the
 * contract a Brand provides and the Partner signs. Reads go through row security; writes through guarded functions.
 */
class PartnerSetup
{
    public const PROFILE_FIELDS = ['business_name', 'contact_name', 'phone', 'email', 'street', 'city', 'region', 'postal_code', 'country'];

    public function __construct(private PayoutVault $vault, private UploadScanner $scanner) {}

    // ----- Partner side ----------------------------------------------------------------------

    public function profile(string $org): ?array
    {
        $row = DB::table('partner_setup_profiles')->where('org_id', $org)->first();

        return $row ? [...array_intersect_key((array) $row, array_flip(self::PROFILE_FIELDS)), 'version' => $row->version,
            'updated_at' => Carbon::parse($row->updated_at)->toIso8601String()] : null;
    }

    /** Payout methods without their secret. */
    public function methods(string $org): array
    {
        return DB::table('partner_payout_methods')->where('org_id', $org)->orderByDesc('preferred')->orderBy('created_at')->orderBy('id')
            ->get(['id', 'kind', 'bank_name', 'branch', 'holder_name', 'masked', 'preferred', 'version'])
            ->map(fn ($row) => (array) $row)->all();
    }

    /** One entry per active Brand relationship: what is shared, the contract status and the template to sign. */
    public function brands(string $org): array
    {
        $rows = DB::table('partnerships as p')->where('p.creator_org_id', $org)->where('p.status', 'active')
            ->whereRaw('app_partnership_sharing(p.id)')
            ->leftJoin('partner_setup_shares as s', 's.partnership_id', '=', 'p.id')
            ->leftJoin('partner_payout_shares as ps', 'ps.partnership_id', '=', 'p.id')
            ->orderBy('p.brand_name')->orderBy('p.id')
            ->get(['p.id', 'p.brand_name', 'p.accepted_at', 's.shared_at as profile_shared_at', 'ps.method_id', 'ps.snapshot as payout',
                DB::raw('app_contract_template_for(p.id) AS template_id')]);
        $latest = $this->latestSubmissions($rows->pluck('id')->all());
        $templates = DB::table('partner_contract_templates')->whereIn('id', $rows->pluck('template_id')->filter()->all())
            ->get(['id', 'name', 'version', 'scan_state', 'created_at'])->keyBy('id');

        return $rows->map(function ($row) use ($latest, $templates) {
            $submission = $latest[$row->id] ?? null;
            $template = $row->template_id ? $templates[$row->template_id] ?? null : null;

            return ['partnership_id' => $row->id, 'brand_name' => $row->brand_name,
                'connected_at' => $row->accepted_at ? Carbon::parse($row->accepted_at)->toIso8601String() : null,
                'profile_shared_at' => $row->profile_shared_at ? Carbon::parse($row->profile_shared_at)->toIso8601String() : null,
                'payout' => $row->payout ? [...json_decode($row->payout, true), 'method_id' => $row->method_id] : null,
                'contract' => $this->contractStatus($submission), 'submission' => $submission ? $this->submissionRow($submission) : null,
                'template' => $template ? $this->templateRow($template) : null];
        })->all();
    }

    /** The contract page for one Brand: the template, and every copy the Partner sent. */
    public function partnerContract(string $org, string $partnership): ?array
    {
        $brand = collect($this->brands($org))->firstWhere('partnership_id', $partnership);
        if (! $brand) {
            return null;
        }
        $history = DB::table('partner_contract_submissions')->where('partnership_id', $partnership)->where('creator_org_id', $org)
            ->orderByDesc('created_at')->get()->map(fn ($row) => $this->submissionRow($row))->all();

        return [...$brand, 'history' => $history];
    }

    public function partnerFigures(array $brands): array
    {
        $done = fn ($b) => $this->completed($b);

        return ['brands' => count($brands), 'complete' => count(array_filter($brands, $done)),
            'action' => count(array_filter($brands, fn ($b) => ! $done($b) && $b['contract'] !== 'submitted'))];
    }

    // ----- Brand side ------------------------------------------------------------------------

    /** Every active relationship with the status of details, contract and payout method. */
    public function brandPartners(string $org): array
    {
        $rows = DB::table('partnerships as p')->where('p.brand_org_id', $org)->where('p.status', 'active')
            ->leftJoin('partner_setup_shares as s', 's.partnership_id', '=', 'p.id')
            ->leftJoin('partner_payout_shares as ps', 'ps.partnership_id', '=', 'p.id')
            ->orderBy('p.creator_name')->orderBy('p.id')
            ->get(['p.id', 'p.creator_name', 's.shared_at as profile_shared_at', 's.updated_at as share_updated_at', 'ps.snapshot as payout',
                'ps.changed_at', 'ps.acknowledged_at', 'ps.shared_at as payout_shared_at']);
        // Ended relationships are no longer readable, but the Brand keeps their last shared profile and contracts (D45).
        $ended = DB::table('partner_setup_shares')->where('brand_org_id', $org)->whereNotNull('profile')->whereNotIn('partnership_id', $rows->pluck('id'))
            ->get(['partnership_id as id', 'partner_name as creator_name', 'shared_at as profile_shared_at', 'updated_at as share_updated_at'])
            ->concat(DB::table('partner_contract_submissions')->where('brand_org_id', $org)->whereNotIn('partnership_id', $rows->pluck('id'))
                ->select(['partnership_id as id', 'partner_name as creator_name'])->distinct()->get())
            ->unique('id')->map(fn ($row) => (object) ['id' => $row->id, 'creator_name' => $row->creator_name, 'profile_shared_at' => $row->profile_shared_at ?? null,
                'share_updated_at' => $row->share_updated_at ?? null, 'payout' => null, 'changed_at' => null, 'acknowledged_at' => null,
                'payout_shared_at' => null, 'ended' => true]);
        $latest = $this->latestSubmissions($rows->pluck('id')->concat($ended->pluck('id'))->all());

        return $rows->concat($ended)->map(function ($row) use ($latest) {
            $submission = $latest[$row->id] ?? null;
            $updated = collect([$row->share_updated_at, $row->payout_shared_at, $row->changed_at, $submission?->created_at, $submission?->decided_at])
                ->filter()->map(fn ($t) => Carbon::parse($t))->max();

            return ['partnership_id' => $row->id, 'partner_name' => $row->creator_name, 'active' => ! ($row->ended ?? false),
                'profile_shared' => $row->profile_shared_at !== null, 'contract' => $this->contractStatus($submission),
                'payout' => $row->payout ? json_decode($row->payout, true) : null,
                'payout_changed' => $row->changed_at !== null && $row->acknowledged_at === null,
                'updated_at' => $updated?->toIso8601String()];
        })->all();
    }

    public function brandFigures(array $rows): array
    {
        $rows = array_values(array_filter($rows, fn ($r) => $r['active']));

        return ['partners' => count($rows), 'complete' => count(array_filter($rows, fn ($r) => $this->completed($r))),
            'contracts' => count(array_filter($rows, fn ($r) => $r['contract'] === 'submitted')),
            'changes' => count(array_filter($rows, fn ($r) => $r['payout_changed'])),
            'not_started' => count(array_filter($rows, fn ($r) => ! $r['profile_shared'] && $r['contract'] === 'awaiting' && ! $r['payout']))];
    }

    /** The review panel for one Partner. Payout details stay masked; revealing is a separate, audited request. */
    public function brandPanel(string $org, string $partnership): ?array
    {
        $p = DB::table('partnerships')->where('id', $partnership)->where('brand_org_id', $org)->first(['id', 'creator_name', 'status']);
        $share = DB::table('partner_setup_shares')->where('partnership_id', $partnership)->where('brand_org_id', $org)->first();
        if (! $p) {
            // An ended relationship: the Brand keeps the profile as last shared and its contracts.
            $name = $share?->partner_name ?? DB::table('partner_contract_submissions')->where('partnership_id', $partnership)->where('brand_org_id', $org)->value('partner_name');
            if ($name === null) {
                return null;
            }
            $p = (object) ['id' => $partnership, 'creator_name' => $name, 'status' => 'ended'];
        }
        $payout = DB::table('partner_payout_shares')->where('partnership_id', $partnership)->first();
        $submissions = DB::table('partner_contract_submissions')->where('partnership_id', $partnership)->orderByDesc('created_at')->get();
        $templateId = DB::selectOne('SELECT app_contract_template_for(?::uuid) AS id', [$partnership])->id;
        $template = $templateId ? DB::table('partner_contract_templates')->where('id', $templateId)->first() : null;
        $history = collect();
        if ($share?->shared_at) {
            $history->push(['at' => $share->shared_at, 'text' => 'Details shared']);
            if ($share->updated_at > $share->shared_at) {
                $history->push(['at' => $share->updated_at, 'text' => 'Details updated']);
            }
        }
        if ($payout) {
            $history->push(['at' => $payout->shared_at, 'text' => 'Payout method shared']);
            if ($payout->changed_at) {
                $history->push(['at' => $payout->changed_at, 'text' => 'Payout method changed']);
            }
        }
        foreach ($submissions as $row) {
            $history->push(['at' => $row->created_at, 'text' => 'Signed copy uploaded']);
            if ($row->decided_at) {
                $history->push(['at' => $row->decided_at, 'text' => $row->state === 'accepted' ? 'Contract accepted' : 'New copy requested']);
            }
        }

        return ['partnership_id' => $p->id, 'partner_name' => $p->creator_name, 'active' => $p->status === 'active',
            'profile' => $share?->profile ? json_decode($share->profile, true) : null,
            'profile_shared_at' => $share?->shared_at ? Carbon::parse($share->shared_at)->toIso8601String() : null,
            'payout' => $payout ? [...json_decode($payout->snapshot, true), 'changed_at' => $payout->changed_at ? Carbon::parse($payout->changed_at)->toIso8601String() : null,
                'previous_masked' => $payout->previous_masked, 'acknowledged' => $payout->changed_at === null || $payout->acknowledged_at !== null] : null,
            'template' => $template ? $this->templateRow($template) : null,
            'contract' => $this->contractStatus($submissions->first(fn ($s) => $s->state !== 'superseded')),
            'submissions' => $submissions->map(fn ($row) => $this->submissionRow($row))->all(),
            'history' => $history->sortByDesc('at')->values()->map(fn ($h) => ['at' => Carbon::parse($h['at'])->toIso8601String(), 'text' => $h['text']])->all()];
    }

    /** The default template versions and relationship templates. */
    public function templates(string $org): array
    {
        $rows = DB::table('partner_contract_templates as t')->where('t.brand_org_id', $org)
            ->leftJoin('partnerships as p', 'p.id', '=', 't.partnership_id')
            ->orderByDesc('t.version')->orderByDesc('t.created_at')
            ->get(['t.*', 'p.creator_name', DB::raw('(SELECT count(*) FROM partner_contract_submissions s WHERE s.template_id = t.id)::int AS signed')]);

        return ['default' => $rows->whereNull('partnership_id')->map(fn ($r) => [...$this->templateRow($r), 'signed' => $r->signed])->values()->all(),
            'partners' => $rows->whereNotNull('partnership_id')->groupBy('partnership_id')
                ->map(fn ($group) => [...$this->templateRow($group->first()), 'partnership_id' => $group->first()->partnership_id,
                    'partner_name' => $group->first()->creator_name, 'versions' => $group->count()])->values()->all()];
    }

    // ----- Commands --------------------------------------------------------------------------

    public function saveProfile(int $version, array $data): void
    {
        $this->settle(DB::selectOne('SELECT app_save_setup_profile(?::integer, ?::jsonb) AS status', [$version, json_encode($data)])->status, 'profile');
    }

    public function saveMethod(string $id, int $version, array $data, ?string $secret): void
    {
        abort_unless($this->vault->available(), 503, 'Payout details are unavailable until PARTNER_SETUP_KEY is configured.');
        $sealed = $secret === null ? ['secret' => null, 'fingerprint' => null, 'masked' => null] : $this->vault->seal($data['kind'], $secret);
        $status = DB::selectOne('SELECT app_save_payout_method(?::uuid, ?::integer, ?::jsonb, ?, ?, ?) AS status',
            [$id, $version, json_encode($data), $sealed['secret'], $sealed['fingerprint'], $sealed['masked']])->status;
        $this->settle($status, 'payout method');
    }

    public function removeMethod(string $id, int $version): void
    {
        $this->settle(DB::selectOne('SELECT app_remove_payout_method(?::uuid, ?::integer) AS status', [$id, $version])->status, 'payout method');
    }

    public function share(string $partnership, bool $profile, ?string $method): void
    {
        $this->settle(DB::selectOne('SELECT app_set_setup_share(?::uuid, ?::boolean, ?::uuid) AS status', [$partnership, $profile, $method])->status, 'share');
    }

    /** The full payout details for a Brand owner or admin. The database records the reveal. */
    public function reveal(string $partnership): array
    {
        abort_unless($this->vault->available(), 503, 'Payout details are unavailable until PARTNER_SETUP_KEY is configured.');
        $row = DB::selectOne('SELECT * FROM app_reveal_payout(?::uuid)', [$partnership]);
        abort_unless($row, 404);

        return ['kind' => $row->kind, 'bank_name' => $row->bank_name, 'branch' => $row->branch, 'holder_name' => $row->holder_name,
            'value' => $this->vault->open($row->secret)];
    }

    public function acknowledge(string $partnership): void
    {
        $this->settle(DB::selectOne('SELECT app_acknowledge_payout_change(?::uuid) AS status', [$partnership])->status, 'payout method');
    }

    public function uploadTemplate(string $org, ?string $partnership, UploadedFile $file): string
    {
        return $this->store($org, $file, fn ($id, $name, $key, $digest, $size, $state) => DB::selectOne(
            'SELECT app_record_contract_template(?::uuid, ?::uuid, ?, ?, ?, ?::integer, ?) AS status', [$id, $partnership, $name, $key, $digest, $size, $state])->status, 'template');
    }

    public function uploadSubmission(string $org, string $partnership, string $template, UploadedFile $file): string
    {
        return $this->store($org, $file, fn ($id, $name, $key, $digest, $size, $state) => DB::selectOne(
            'SELECT app_record_contract_submission(?::uuid, ?::uuid, ?::uuid, ?, ?, ?, ?::integer, ?) AS status', [$id, $partnership, $template, $name, $key, $digest, $size, $state])->status, 'submission');
    }

    public function decide(string $submission, int $version, bool $accept, ?string $reason): void
    {
        $this->settle(DB::selectOne('SELECT app_decide_contract(?::uuid, ?::integer, ?::boolean, ?) AS status', [$submission, $version, $accept, $reason])->status, 'contract');
    }

    /** @return array{0: string, 1: string} bytes and file name, for a file this workspace can see and that is safe to serve. */
    public function download(string $kind, string $id): array
    {
        $table = $kind === 'template' ? 'partner_contract_templates' : 'partner_contract_submissions';
        $row = DB::table($table)->where('id', $id)->first(['id', 'name', 'object_key', 'checksum', 'scan_state']);
        abort_unless($row, 404);
        if ($row->scan_state === 'pending') {
            $row->scan_state = $this->scan($kind, $row);
        }
        abort_unless(UploadSafety::permits($row->scan_state), 403, 'This file is waiting for a security scan.');
        $bytes = Storage::disk('onboarding')->get($row->object_key);
        abort_unless(is_string($bytes) && hash_equals($row->checksum, hash('sha256', $bytes)), 403);

        return [$bytes, $row->name];
    }

    // ----- Helpers ---------------------------------------------------------------------------

    private function store(string $org, UploadedFile $file, callable $record, string $kind): string
    {
        abort_unless(config('uploads.enabled'), 403, 'Attachments are disabled.');
        $id = (string) Str::uuid();
        $key = 'partner-setup/'.$org.'/'.$id;
        $bytes = $file->get();
        $name = mb_substr(preg_replace('/[\x00-\x1f\x7f\\\\\/]/u', '_', $file->getClientOriginalName()), 0, 120) ?: 'contract.pdf';
        abort_unless(Storage::disk('onboarding')->put($key, $bytes), 503);
        try {
            $status = $record($id, $name, $key, hash('sha256', $bytes), strlen($bytes), UploadSafety::unscannedAllowed() ? 'unscanned' : 'pending');
            $this->settle($status, 'contract');
        } catch (Throwable $error) {
            Storage::disk('onboarding')->delete($key);
            throw $error;
        }
        if (! UploadSafety::unscannedAllowed()) {
            $this->scan($kind, (object) ['id' => $id, 'object_key' => $key, 'checksum' => hash('sha256', $bytes)]);
        }

        return $id;
    }

    private function scan(string $kind, object $row): string
    {
        $bytes = Storage::disk('onboarding')->get($row->object_key);
        $state = is_string($bytes) && hash_equals($row->checksum, hash('sha256', $bytes)) ? $this->scanner->scan($bytes) : 'rejected';
        if ($state !== 'pending') {
            DB::selectOne('SELECT app_set_partner_file_scan(?, ?::uuid, ?) AS status', [$kind, $row->id, $state]);
        }

        return $state;
    }

    private function latestSubmissions(array $partnerships): array
    {
        if (! $partnerships) {
            return [];
        }

        return DB::table('partner_contract_submissions')->whereIn('partnership_id', $partnerships)->where('state', '<>', 'superseded')
            ->orderBy('partnership_id')->orderByDesc('created_at')->get()->unique('partnership_id')->keyBy('partnership_id')->all();
    }

    private function contractStatus(?object $submission): string
    {
        return match ($submission?->state) {
            'submitted' => 'submitted', 'changes_requested' => 'changes_requested', 'accepted' => 'accepted', default => 'awaiting',
        };
    }

    private function completed(array $row): bool
    {
        return ($row['profile_shared'] ?? ($row['profile_shared_at'] ?? null) !== null) && $row['contract'] === 'accepted' && $row['payout'] !== null;
    }

    private function submissionRow(object $row): array
    {
        return ['id' => $row->id, 'name' => $row->name, 'size' => (int) $row->size, 'scan_state' => $row->scan_state, 'state' => $row->state,
            'reason' => $row->reason, 'template_id' => $row->template_id, 'version' => (int) $row->version,
            'created_at' => Carbon::parse($row->created_at)->toIso8601String(),
            'decided_at' => $row->decided_at ? Carbon::parse($row->decided_at)->toIso8601String() : null];
    }

    private function templateRow(object $row): array
    {
        return ['id' => $row->id, 'name' => $row->name, 'version' => (int) $row->version, 'scan_state' => $row->scan_state,
            'size' => (int) ($row->size ?? 0), 'created_at' => Carbon::parse($row->created_at)->toIso8601String()];
    }

    private function settle(string $status, string $subject): void
    {
        abort_if($status === 'denied', 403);
        abort_if($status === 'missing', 404);
        $messages = [
            'stale' => ['version', 'This '.$subject.' changed in another session. Reload the page before trying again.'],
            'invalid' => ['kind', 'Check the payout method details.'],
            'limit' => ['kind', 'Up to 10 payout methods. Remove one you no longer use first.'],
            'profile' => ['profile', 'Save your details before sharing them.'],
            'unavailable' => ['partnership', 'This relationship is no longer active.'],
            'template' => ['file', 'This Brand has not provided a contract yet.'],
            'open' => ['file', 'Your signed copy is waiting for the Brand. Upload a new one only if they ask.'],
            'accepted' => ['file', 'This contract is already accepted.'],
            'reason' => ['reason', 'Give a reason. It is shown to the Partner.'],
            'scan' => ['decision', 'This file has not passed the security scan yet.'],
        ];
        if (isset($messages[$status])) {
            throw ValidationException::withMessages([$messages[$status][0] => $messages[$status][1]])->status($status === 'stale' ? 409 : 422);
        }
        abort_unless($status === 'ok', 500);
    }
}
