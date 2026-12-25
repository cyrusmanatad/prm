<?php

namespace App\Http\Controllers;

use App\Services\LeadRegistrations;
use App\Services\PartnerSetup;
use App\Services\PayoutVault;
use App\Tenancy\ActiveWorkspace;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\HeaderUtils;

/** Partner setup (D45, Part A): the Brand's review of each Partner and the Partner's profile, payout and contracts. */
class EnablementController extends Controller
{
    public function __construct(private PartnerSetup $setup) {}

    public function index(Request $request, string $experience, ?string $partnership = null): mixed
    {
        $workspace = $this->workspace($request, $experience);
        $canManage = app(LeadRegistrations::class)->canManage($workspace->id);
        $data = ['workspace' => $workspace, 'experience' => $experience, 'canManage' => $canManage, 'payoutAvailable' => app(PayoutVault::class)->available()];
        if ($experience === 'partner') {
            $query = $request->validate(['tab' => ['sometimes', Rule::in(['setup', 'profile'])]]);
            $brands = $this->setup->brands($workspace->id);
            $data += ['tab' => $partnership ? 'setup' : ($query['tab'] ?? 'setup'), 'brands' => $brands, 'figures' => $this->setup->partnerFigures($brands),
                'profile' => $this->setup->profile($workspace->id), 'methods' => $this->setup->methods($workspace->id), 'contract' => null];
            if ($partnership !== null) {
                abort_unless($data['contract'] = $this->setup->partnerContract($workspace->id, $partnership), 404);
            }
        } else {
            $query = $request->validate(['tab' => ['sometimes', Rule::in(['setup', 'templates'])], 'partner' => ['sometimes', 'uuid'],
                'show' => ['sometimes', Rule::in(['all', 'review', 'progress', 'complete', 'not_started', 'ended'])]]);
            $rows = $this->setup->brandPartners($workspace->id);
            $data += ['tab' => $query['tab'] ?? 'setup', 'show' => $query['show'] ?? 'all', 'partners' => $rows,
                'figures' => $this->setup->brandFigures($rows), 'templates' => $this->setup->templates($workspace->id), 'panel' => null];
            if (isset($query['partner'])) {
                abort_unless($data['panel'] = $this->setup->brandPanel($workspace->id, $query['partner']), 404);
            }
        }

        return $request->expectsJson() && ! $request->header('X-Inertia') ? response()->json($data) : Inertia::render('Enablement', $data);
    }

    // ----- Partner ---------------------------------------------------------------------------

    /** The contract page for one Brand: the Partner view with that relationship's contract. */
    public function partnerContract(Request $request, string $partnership): mixed
    {
        return $this->index($request, 'partner', $partnership);
    }

    public function saveProfile(Request $request): mixed
    {
        $this->manager($request, 'partner');
        $data = $request->validate([
            'version' => ['required', 'integer', 'min:0'],
            'business_name' => ['required', 'string', 'max:160'], 'contact_name' => ['nullable', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:40'], 'email' => ['nullable', 'email:rfc', 'max:254'], 'street' => ['nullable', 'string', 'max:200'],
            'city' => ['nullable', 'string', 'max:120'], 'region' => ['nullable', 'string', 'max:120'], 'postal_code' => ['nullable', 'string', 'max:20'],
            'country' => ['nullable', 'string', 'max:80'],
        ], ['business_name.required' => 'Enter your legal or business name.']);
        $this->setup->saveProfile((int) $data['version'], array_map(fn ($v) => $v ?? '', array_intersect_key($data, array_flip(PartnerSetup::PROFILE_FIELDS))));

        return $this->done($request, 'Details saved.');
    }

    public function saveMethod(Request $request, ?string $method = null): mixed
    {
        $this->manager($request, 'partner');
        $data = $this->methodRules($request, $method === null);
        $this->password($request);
        $id = $method ?? (string) Str::uuid();
        $value = trim((string) ($data['value'] ?? ''));
        $this->setup->saveMethod($id, $method === null ? 0 : (int) $data['version'], [
            'kind' => $data['kind'], 'bank_name' => trim($data['bank_name'] ?? ''), 'branch' => trim($data['branch'] ?? ''),
            'holder_name' => trim($data['holder_name']), 'preferred' => (bool) ($data['preferred'] ?? false),
        ], $value === '' ? null : $value);

        return $this->done($request, $method === null ? 'Payout method added.' : 'Payout method saved.', $method === null ? 201 : 200, ['id' => $id]);
    }

    public function removeMethod(Request $request, string $method): mixed
    {
        $this->manager($request, 'partner');
        $data = $request->validate(['version' => ['required', 'integer', 'min:1']]);
        $this->password($request);
        $this->setup->removeMethod($method, (int) $data['version']);

        return $this->done($request, 'Payout method removed.');
    }

    public function share(Request $request, string $partnership): mixed
    {
        $this->manager($request, 'partner');
        $data = $request->validate(['profile' => ['required', 'boolean'], 'method' => ['nullable', 'uuid']]);
        $this->setup->share($partnership, (bool) $data['profile'], $data['method'] ?? null);

        return $this->done($request, 'Sharing updated.');
    }

    public function uploadSubmission(Request $request, string $partnership): mixed
    {
        $workspace = $this->manager($request, 'partner');
        $data = $request->validate(['template' => ['required', 'uuid'], 'file' => $this->fileRules()], $this->fileMessages());
        $id = $this->setup->uploadSubmission($workspace->id, $partnership, $data['template'], $request->file('file'));

        return $this->done($request, 'Signed copy sent for review.', 201, ['id' => $id]);
    }

    // ----- Brand -----------------------------------------------------------------------------

    public function uploadTemplate(Request $request): mixed
    {
        $workspace = $this->manager($request, 'brand');
        $data = $request->validate(['partnership' => ['nullable', 'uuid'], 'file' => $this->fileRules()], $this->fileMessages());
        $id = $this->setup->uploadTemplate($workspace->id, $data['partnership'] ?? null, $request->file('file'));

        return $this->done($request, 'Contract template uploaded.', 201, ['id' => $id]);
    }

    public function decide(Request $request, string $submission, string $action): mixed
    {
        $this->manager($request, 'brand');
        $data = $request->validate(['version' => ['required', 'integer', 'min:1'], 'reason' => [$action === 'changes' ? 'required' : 'nullable', 'string', 'max:500']],
            ['reason.required' => 'Give a reason. It is shown to the Partner.']);
        $this->setup->decide($submission, (int) $data['version'], $action === 'accept', isset($data['reason']) ? trim($data['reason']) : null);

        return $this->done($request, $action === 'accept' ? 'Contract accepted.' : 'New copy requested.');
    }

    /** JSON only: the full payout details go to this owner or admin and nowhere else. */
    public function reveal(Request $request, string $partnership): mixed
    {
        $this->manager($request, 'brand');
        $this->password($request);

        return response()->json($this->setup->reveal($partnership))->header('Cache-Control', 'no-store, private');
    }

    public function acknowledge(Request $request, string $partnership): mixed
    {
        $this->manager($request, 'brand');
        $this->setup->acknowledge($partnership);

        return $this->done($request, 'Change confirmed.');
    }

    public function download(Request $request, string $kind, string $file): mixed
    {
        $workspace = DB::table('organizations')->where('id', ActiveWorkspace::id($request))->first(['id']);
        abort_unless($workspace, 404);
        [$bytes, $name] = $this->setup->download($kind, $file);

        return response($bytes)->header('Content-Type', 'application/pdf')
            ->header('Content-Disposition', HeaderUtils::makeDisposition('attachment', $name, Str::ascii($name) ?: 'contract.pdf'))
            ->header('X-Content-Type-Options', 'nosniff')->header('Content-Security-Policy', "sandbox; default-src 'none'")
            ->header('Cache-Control', 'no-store, private');
    }

    // ----- Helpers ---------------------------------------------------------------------------

    private function methodRules(Request $request, bool $creating): array
    {
        $kind = $request->input('kind');
        $value = match ($kind) {
            'bank' => ['regex:/^[0-9\s-]{6,34}$/'],
            'gcash', 'maya' => ['regex:/^(\+?63|0)9[0-9\s-]{9,12}$/'],
            'paypal' => ['email:rfc', 'max:254'],
            default => [],
        };

        return $request->validate([
            'version' => [$creating ? 'nullable' : 'required', 'integer', $creating ? 'min:0' : 'min:1'],
            'kind' => ['required', Rule::in(['bank', 'gcash', 'maya', 'paypal'])],
            'bank_name' => [$kind === 'bank' ? 'required' : 'nullable', 'string', 'max:120'],
            'branch' => ['nullable', 'string', 'max:120'],
            'holder_name' => ['required', 'string', 'max:160'],
            'value' => [$creating ? 'required' : 'nullable', 'string', ...$value],
            'preferred' => ['sometimes', 'boolean'],
            'password' => ['required', 'string'],
        ], [
            'bank_name.required' => 'Enter the bank name.',
            'holder_name.required' => $kind === 'bank' || $kind === 'paypal' ? 'Enter the account name.' : 'Enter the registered name.',
            'value.required' => match ($kind) {
                'bank' => 'Enter the account number.', 'paypal' => 'Enter the PayPal email.', default => 'Enter the mobile number.'
            },
            'value.regex' => $kind === 'bank' ? 'Enter the account number using digits only.' : 'Enter a Philippine mobile number, for example 0917 555 0142.',
            'value.email' => 'Enter a valid PayPal email.',
            'password.required' => 'Enter your password to confirm.',
        ]);
    }

    /** Payout reveals and changes need the current password on every request; there is no remembered window. */
    private function password(Request $request): void
    {
        $request->validate(['password' => ['required', 'string']], ['password.required' => 'Enter your password to confirm.']);
        if (! Hash::check((string) $request->input('password'), (string) $request->user()->password)) {
            throw ValidationException::withMessages(['password' => 'That password is not correct.']);
        }
    }

    private function fileRules(): array
    {
        return ['required', 'file', 'max:'.config('partner_setup.max_kilobytes'), 'mimetypes:application/pdf'];
    }

    private function fileMessages(): array
    {
        return ['file.required' => 'Choose a PDF to upload.', 'file.max' => 'Choose a PDF up to 10 MB.', 'file.mimetypes' => 'Choose a PDF file.'];
    }

    private function done(Request $request, string $message, int $status = 200, array $extra = []): mixed
    {
        return $request->expectsJson() && ! $request->header('X-Inertia') ? response()->json(['message' => $message, ...$extra], $status)
            : back()->with('status', $message);
    }

    private function manager(Request $request, string $experience): object
    {
        $workspace = $this->workspace($request, $experience);
        abort_unless(app(LeadRegistrations::class)->canManage($workspace->id), 403);

        return $workspace;
    }

    private function workspace(Request $request, string $experience): object
    {
        $workspace = DB::table('organizations')->where('id', ActiveWorkspace::id($request))->first(['id', 'name', 'kind', 'experience']);
        abort_unless($workspace && ($experience === 'brand' ? $workspace->kind === 'brand'
            : $workspace->kind === 'creator' && $workspace->experience === 'partner'), 404);

        return $workspace;
    }
}
