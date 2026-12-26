<?php

namespace App\Session;

use Closure;
use Illuminate\Contracts\Auth\Guard;
use Illuminate\Session\DatabaseSessionHandler;

/**
 * The stored row decides whether a signed-in session exists. Only a sign-in creates one; any other request may only
 * update or rename the row it started with, so a deleted session stays deleted whatever is still running.
 */
class RevocableSessionHandler extends DatabaseSessionHandler
{
    /** Account that owned the stored row when this request last read or wrote it. */
    private ?int $owner = null;

    /** True when this request began with a signed-in session. */
    private bool $startedSignedIn = false;

    /** True when the stored contents were read, so that they can stay as they are. */
    private bool $contentsRead = false;

    private bool $keepContents = false;

    /** The next save records the activity only. Contents that another request stored in the meantime stay. */
    public function keepContents(): void
    {
        $this->keepContents = true;
    }

    public function read($sessionId): string|false
    {
        // A save reads again when the request began without a row. Whatever it finds then was not this request's copy.
        $this->contentsRead = $this->keepContents = false;
        $row = $this->getQuery()->find($sessionId);
        $this->owner = isset($row->user_id) ? (int) $row->user_id : null;
        if ($row === null) {
            return '';
        }
        $this->exists = true;
        if ($this->expired($row)) {
            // An idle-expired session reads as empty: this request is a guest and may sign in again.
            return '';
        }
        $this->startedSignedIn = $this->startedSignedIn || $this->owner !== null;
        $this->contentsRead = true;

        return (string) base64_decode($row->payload);
    }

    /**
     * Gives the signed-in row a new ID. False when the session was revoked or already replaced. The callback runs while
     * the row is locked: a sign-out waits for it, and a second replacement of the same row never reaches it.
     */
    public function rename(string $from, string $to, Closure $whileLocked): bool
    {
        return $this->owner !== null && $this->connection->transaction(function () use ($from, $to, $whileLocked): bool {
            $row = $this->getQuery()->where('id', $from)->where('user_id', $this->owner);
            if (! (clone $row)->lockForUpdate()->exists()) {
                return false;
            }
            $whileLocked();

            return $row->update(['id' => $to]) === 1;
        });
    }

    protected function performInsert($sessionId, $payload)
    {
        $this->owner = isset($payload['user_id']) ? (int) $payload['user_id'] : null;
        if ($this->owner === null) {
            return parent::performInsert($sessionId, $payload);
        }
        if ($this->startedSignedIn) {
            return false;
        }

        // A password reset updates the account and then deletes its sessions. Holding the account row here means that
        // either the reset sees this session, or this sign-in sees the new password and is not stored.
        return $this->connection->transaction(function () use ($sessionId, $payload): bool {
            $current = $this->connection->table('users')->where('id', $this->owner)->sharedLock()->value('password');
            $verified = $this->container->make(Guard::class)->user()?->getAuthPassword();

            return is_string($current) && is_string($verified) && hash_equals($current, $verified)
                && $this->getQuery()->insert([...$payload, 'id' => $sessionId]);
        });
    }

    protected function performUpdate($sessionId, $payload)
    {
        if ($this->keepContents && $this->contentsRead) {
            unset($payload['payload']);
        }

        // A guest may have reused a signed-out ID, so the row must still belong to the same account.
        return $this->getQuery()->where('id', $sessionId)->where('user_id', $this->owner)->update($payload);
    }
}
