<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\PartnershipInvitation;
use GuzzleHttp\Exception\GuzzleException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\InvalidStateException;

class GoogleController extends Controller
{
    public static function enabled(): bool
    {
        return filled(config('services.google.client_id')) && filled(config('services.google.client_secret')) && filled(config('services.google.redirect'));
    }

    public function start(Request $request): RedirectResponse
    {
        abort_unless(self::enabled(), 404);
        $portal = $request->validate(['portal' => 'nullable|in:brand,partner,professional'])['portal'] ?? null;
        $request->session()->forget('google_pending');
        $request->session()->put('google_start', ['user' => Auth::id(), 'portal' => $portal, 'until' => now()->addMinutes(10)->timestamp]);

        return Socialite::driver('google')->with(['prompt' => 'select_account'])->redirect();
    }

    public function callback(Request $request, SessionController $sessions): RedirectResponse|JsonResponse
    {
        abort_unless(self::enabled(), 404);
        $start = $request->session()->pull('google_start');
        $failure = fn () => redirect(Auth::check() ? '/account/google' : '/login')->withErrors(['google' => 'Google sign-in did not finish. Please try again.']);
        if (! $start || $start['user'] !== Auth::id() || $start['until'] < time() || ! is_string($request->query('code')) || ! is_string($request->query('state'))) {
            return $failure();
        }
        try {
            $google = Socialite::driver('google')->user();
        } catch (InvalidStateException|GuzzleException $exception) {
            return $failure();
        }
        $subject = $google->getId();
        $email = Str::lower((string) $google->getEmail());
        if (! is_string($subject) || $subject === '' || strlen($subject) > 255 || ($google->getRaw()['email_verified'] ?? false) !== true
            || Validator::make(['email' => $email], ['email' => 'required|email|max:255'])->fails()) {
            return $failure();
        }

        $owner = DB::table('auth_identities')->where(['provider' => 'google', 'subject' => $subject])->value('user_id');
        if ($owner && ! Auth::check()) {
            Auth::login(User::findOrFail($owner));

            return $sessions->signedIn($request, $start['portal']);
        }
        if ($owner) {
            return redirect('/account/google')->withErrors(['google' => 'This Google account is already connected.']);
        }
        $userId = Auth::id() ?? User::whereRaw('lower(email) = ?', [$email])->value('id');
        $request->session()->put('google_pending', ['subject' => $subject, 'email' => $email, 'user' => $userId === null ? null : (int) $userId,
            'portal' => $start['portal'], 'until' => now()->addMinutes(10)->timestamp]);
        if (Auth::check()) {
            return redirect('/account/google');
        }
        if ($userId) {
            return redirect(($start['portal'] ? '/'.$start['portal'] : '').'/login')->with('status', 'Sign in to your existing WeavDash account to connect Google.');
        }

        return redirect('/auth/google/register');
    }

    public static function pendingFor(Request $request, ?int $userId): ?array
    {
        $pending = $request->session()->get('google_pending');

        return self::enabled() && $pending && $pending['user'] === $userId && $pending['until'] >= time() ? $pending : null;
    }

    public function registration(Request $request): Response|RedirectResponse
    {
        $pending = self::pendingFor($request, null);
        if (! $pending) {
            return redirect('/login');
        }

        return Inertia::render('Auth', ['mode' => 'register', 'googleRegistration' => true, 'email' => $pending['email'],
            'portal' => $pending['portal'], 'joining' => PartnershipInvitation::join($request)['brand'] ?? null]);
    }

    public function settings(Request $request): Response
    {
        abort_unless(self::enabled(), 404);

        return Inertia::render('AccountGoogle', [
            'connected' => DB::table('auth_identities')->where(['user_id' => Auth::id(), 'provider' => 'google'])->exists(),
            'selected' => self::pendingFor($request, (int) Auth::id())['email'] ?? null,
        ]);
    }

    public function connect(Request $request): RedirectResponse
    {
        abort_unless(self::enabled(), 404);
        $request->validate(['current_password' => 'required|string|current_password:web']);
        $pending = self::pendingFor($request, (int) Auth::id());
        if (! $pending) {
            return redirect('/account/google')->withErrors(['google' => 'Choose your Google account again.']);
        }
        self::attach((int) Auth::id(), $pending['subject']);
        $request->session()->forget('google_pending');

        return redirect('/account/google')->with('status', 'Google sign-in connected.');
    }

    public static function attach(int $userId, string $subject): void
    {
        try {
            DB::table('auth_identities')->insert(['user_id' => $userId, 'provider' => 'google', 'subject' => $subject]);
            DB::afterCommit(fn () => Log::info('auth.google.connected', ['user_id' => $userId]));
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['google' => 'A Google account is already connected. Sign in again.']);
        }
    }
}
