<?php

namespace App\Models;

use App\Services\PrivacyAccess;
use Database\Factories\UserFactory;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'remember_token', 'registration_workspace_id', 'registration_workspace_kind', 'registration_workspace_experience', 'admin_totp_secret', 'admin_totp_counter', 'admin_totp_confirmed_at'])]
class User extends Authenticatable implements MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    public function sendEmailVerificationNotification(): void
    {
        app(PrivacyAccess::class)->mail((int) $this->id, fn () => $this->notify(new VerifyEmail));
    }

    /**
     * On PostgreSQL the runtime cannot write `email_verified_at`; the guarded function verifies the request actor's
     * current address (M6-05 S1-01). Call it inside a TenantContext for this account.
     */
    public function markEmailAsVerified(): bool
    {
        $connection = $this->getConnection();
        if ($connection->getDriverName() !== 'pgsql') {
            return parent::markEmailAsVerified();
        }
        $changed = (bool) $connection->selectOne('SELECT app_verify_account_email(?) AS changed', [$this->email])->changed;
        $this->forceFill(['email_verified_at' => $connection->table('users')->where('id', $this->id)->value('email_verified_at')]);
        $this->syncOriginalAttribute('email_verified_at');

        return $changed;
    }

    public function sendPasswordResetNotification($token): void
    {
        app(PrivacyAccess::class)->mail((int) $this->id, fn () => $this->notify(new ResetPassword($token)));
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
        ];
    }
}
