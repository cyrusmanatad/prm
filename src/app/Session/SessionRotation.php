<?php

namespace App\Session;

use Illuminate\Auth\AuthenticationException;
use Illuminate\Contracts\Session\Session;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

/** Replaces the session ID after an identity or trust check, so that sign-out and revocation still find the session. */
class SessionRotation
{
    /** Seconds during which a sign-out that still carries a replaced ID ends the session that replaced it. */
    private const SUCCESSOR_SECONDS = 300;

    /** Call after the check's transaction commits. */
    public static function rotate(Request $request): void
    {
        $session = $request->session();
        $handler = $session->getHandler();
        if (! $request->user() || ! $handler instanceof RevocableSessionHandler) {
            $session->regenerate(destroy: true);

            return;
        }
        $from = $session->getId();
        $to = Str::random(40);
        $remember = function () use ($from, $to): void {
            if (! self::records()->put(self::key($from), Crypt::encryptString($to), self::SUCCESSOR_SECONDS)) {
                throw new RuntimeException('The session replacement could not be recorded.');
            }
        };
        if (! $handler->rename($from, $to, $remember)) {
            Auth::guard('web')->logout();
            $session->invalidate();
            $session->regenerateToken();
            throw new AuthenticationException;
        }
        $session->setId($to);
        $session->regenerateToken();
    }

    /** Ends every session that replaced this ID, following later replacements. */
    public static function endSuccessors(Session $session, string $id): void
    {
        try {
            while ($next = self::records()->get(self::key($id))) {
                $replaced = $id;
                $id = Crypt::decryptString($next);
                $session->getHandler()->destroy($id);
                self::records()->forget(self::key($replaced));
            }
        } catch (Throwable $error) {
            // Sign-out itself needs only the database and has already happened.
            report($error);
        }
    }

    /**
     * Where replacements are recorded. With Redis, a connection with short timeouts: the record is written while the
     * session row is locked, and a stalled Redis must not hold up sign-out and revocation of that account.
     */
    private static function records(): mixed
    {
        return config('cache.default') === 'redis' ? Cache::store('session-successors') : Cache::getFacadeRoot();
    }

    private static function key(string $id): string
    {
        return 'session-successor:'.hash('sha256', $id);
    }
}
