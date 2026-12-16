<?php

namespace App\Http\Controllers\Auth;

use App\Exceptions\MailBudgetExceeded;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\RegisterRequest;
use App\Models\User;
use Illuminate\Auth\Events\Registered;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class RegisteredUserController extends Controller
{
    public function __invoke(RegisterRequest $request): JsonResponse|RedirectResponse
    {
        $pending = null;
        if ($request->boolean('google_registration')) {
            $pending = GoogleController::pendingFor($request, null);
            if (! $pending || $pending['email'] !== $request->validated('email') || $pending['portal'] !== $request->route('portal')) {
                throw ValidationException::withMessages(['google' => 'Choose your Google account again to continue registration.']);
            }
        }
        $user = DB::transaction(function () use ($request, $pending) {
            try {
                $user = User::create($request->validated());
            } catch (UniqueConstraintViolationException) {
                throw ValidationException::withMessages(['email' => 'This email is already registered. Sign in to your existing account.']);
            }
            if ($pending) {
                GoogleController::attach((int) $user->id, $pending['subject']);
            }

            if (in_array($request->route('portal'), ['brand', 'partner', 'professional'], true)) {
                $portal = $request->route('portal');
                $request->session()->put('portal', $portal);
                $user->forceFill(['registration_workspace_id' => (string) Str::uuid(), 'registration_workspace_kind' => $portal === 'brand' ? 'brand' : 'creator', 'registration_workspace_experience' => $portal === 'professional' ? 'professional' : 'partner'])->save();
            }

            return $user;
        });
        $request->session()->forget('google_pending');
        $emailPaused = false;
        try {
            event(new Registered($user));
        } catch (MailBudgetExceeded) {
            // The account already exists. Let its owner sign in and request verification after the pause.
            $emailPaused = true;
        }
        Auth::login($user);
        $request->session()->regenerate(destroy: true);

        return $this->completed($request, ['message' => $emailPaused
            ? 'Your account was created. Verification email is temporarily paused; request a link later.'
            : 'Check your email to verify your account', 'verification_email_paused' => $emailPaused], '/verify-email', 201);
    }
}
