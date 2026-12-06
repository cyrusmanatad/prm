<?php

namespace App\Http\Controllers;

use App\Services\KitEnquiries;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/**
 * The public enquiry form of a media kit (D50). Brands send their own details; the creator's contact details are
 * never shown. Unavailable kits answer 404, exactly like the kit page.
 */
class KitEnquiryController extends Controller
{
    /** A person needs at least this long to fill in the form; faster posts are treated as automated. */
    public const MIN_FILL_SECONDS = 3;

    /** A form older than this must be reloaded, so a captured form cannot be replayed for long. */
    public const MAX_FORM_SECONDS = 7200;

    public function show(string $record, KitEnquiries $enquiries): mixed
    {
        $kit = $enquiries->available($record);
        abort_unless($kit, 404);

        return Inertia::render('KitContact', [
            'kit' => ['id' => $record, 'title' => $kit['title'], 'professional' => $kit['professional']],
            'form' => Crypt::encryptString(json_encode(['kit' => $record, 'at' => now()->getTimestamp()], JSON_THROW_ON_ERROR)),
        ]);
    }

    public function store(Request $request, string $record, KitEnquiries $enquiries): mixed
    {
        $d = $request->validate(['form' => ['required', 'string', 'max:1000'], 'idempotency_key' => ['required', 'uuid'],
            'brand_name' => ['required', 'string', 'max:160'], 'contact_name' => ['required', 'string', 'max:120'], 'email' => ['required', 'email', 'max:255'],
            'message' => ['nullable', 'string', 'max:1000'], 'consent' => ['required', 'accepted'], 'company_site' => ['nullable', 'string', 'max:500']]);
        $kit = $enquiries->available($record);
        abort_unless($kit, 404);
        $destination = '/kits/'.$record.'/contact';

        $age = $this->formAge($d['form'], $record);
        if ($age === null || $age > self::MAX_FORM_SECONDS) {
            throw ValidationException::withMessages(['form' => 'This form has expired. Reload the page and send your details again.']);
        }
        // A filled hidden field or an instant post is almost certainly automated. Answer as if it worked, so the
        // sender learns nothing, and keep nothing.
        if (($d['company_site'] ?? '') !== '' || $age < self::MIN_FILL_SECONDS) {
            return $this->completed($request, ['message' => 'Enquiry sent'], $destination);
        }

        $enquiries->capture($record, $d['idempotency_key'], $kit['professional'], [
            'brand_name' => trim($d['brand_name']), 'contact_name' => trim($d['contact_name']), 'email' => trim($d['email']), 'message' => trim($d['message'] ?? ''),
        ]);

        return $this->completed($request, ['message' => 'Enquiry sent'], $destination);
    }

    /** Seconds since the form was shown, or null when the form value is not one this server issued for this kit. */
    private function formAge(string $form, string $record): ?int
    {
        try {
            $value = json_decode(Crypt::decryptString($form), true, 4, JSON_THROW_ON_ERROR);
        } catch (DecryptException|\JsonException) {
            return null;
        }

        return ($value['kit'] ?? null) === $record && is_int($value['at'] ?? null) ? now()->getTimestamp() - $value['at'] : null;
    }
}
