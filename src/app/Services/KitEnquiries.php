<?php

namespace App\Services;

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** Media kit enquiries (D50): availability, capture and the creator's counts. */
class KitEnquiries
{
    /** Accepted enquiries per kit in any 24 hours; enforced by app_capture_kit_enquiry. */
    public const DAILY_LIMIT = 20;

    public const LIMIT_MESSAGE = "This creator isn't taking new enquiries right now. Try again tomorrow.";

    /** The kit's public title and kind while it takes enquiries, or null (missing, unpublished, off, suspended or closing). */
    public function available(string $kit): ?array
    {
        if (DB::selectOne("SELECT app_public_link_suspended('kit',?) AS suspended", [$kit])->suspended) {
            return null;
        }
        $title = DB::selectOne('SELECT app_public_kit_contact(?::uuid) AS title', [$kit])->title;
        if ($title === null) {
            return null;
        }

        return ['title' => $title, 'professional' => DB::selectOne('SELECT app_public_profile_experience(?::uuid) AS experience', [$kit])->experience === 'professional'];
    }

    public function capture(string $kit, string $key, bool $professional, array $data): void
    {
        // The lead's private notes say where it came from, followed by the brand's message.
        $note = 'Sent from the enquiry form on your '.($professional ? 'portfolio' : 'media kit').'.'.($data['message'] !== '' ? "\n\n".$data['message'] : '');
        try {
            $result = DB::selectOne('SELECT app_capture_kit_enquiry(?::uuid,?::uuid,?,?,?,?,?,?::uuid) AS result', [$kit, $key,
                hash('sha256', json_encode($data, JSON_THROW_ON_ERROR)), $data['brand_name'], $data['contact_name'], $data['email'], $note, (string) Str::uuid()])->result;
        } catch (QueryException $e) {
            match ($e->errorInfo[0] ?? '') {
                '22000' => abort(409),
                // The creator's pilot lead quota is full: to the brand this is the same as the daily limit.
                'P0004' => throw ValidationException::withMessages(['limit' => self::LIMIT_MESSAGE]),
                default => throw $e,
            };
        }
        if ($result === 'limit') {
            throw ValidationException::withMessages(['limit' => self::LIMIT_MESSAGE]);
        }
        abort_unless($result === 'sent', 404);
    }

    /** For the creator's editor: all enquiries received and whether the daily limit is currently reached. */
    public function summary(string $org): array
    {
        $kit = DB::table('media_kits')->where('org_id', $org)->value('id');
        $recent = $kit ? DB::table('kit_enquiry_receipts')->where('kit_id', $kit)->where('created_at', '>', now()->subDay())->count() : 0;

        return ['received' => DB::table('kit_enquiry_receipts')->where('org_id', $org)->count(), 'limitReached' => $recent >= self::DAILY_LIMIT];
    }
}
