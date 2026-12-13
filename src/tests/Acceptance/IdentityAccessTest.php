<?php

namespace Tests\Acceptance;

use App\Models\User;
use App\Tenancy\TenantContext;
use Illuminate\Auth\Events\Verified;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\URL;

/** M6-05 S1-01: protected account columns change only through guarded functions, as the runtime role. */
class IdentityAccessTest extends AcceptanceCase
{
    private function enrolled(): User
    {
        $user = User::factory()->create();
        $this->control->table('users')->where('id', $user->id)->update(['admin_totp_secret' => encrypt('JBSWY3DPEHPK3PXP'), 'admin_totp_confirmed_at' => now(), 'admin_totp_counter' => null]);

        return $user;
    }

    private function as(int $actor, string $sql, array $bindings = []): mixed
    {
        return app(TenantContext::class)->run($actor, null, fn () => DB::selectOne($sql, $bindings));
    }

    private function refused(callable $call, string $state): void
    {
        try {
            $call();
            $this->fail('The database accepted the call.');
        } catch (QueryException $error) {
            $this->assertSame($state, $error->getCode(), $error->getMessage());
        }
    }

    public function test_the_runtime_cannot_write_protected_columns_directly(): void
    {
        $user = User::factory()->create();
        foreach (['admin_totp_confirmed_at' => now(), 'admin_totp_secret' => 'x', 'admin_totp_counter' => 1, 'email_verified_at' => now(), 'email' => 'other@example.test', 'name' => 'Other'] as $column => $value) {
            $this->refused(fn () => DB::table('users')->where('id', $user->id)->update([$column => $value]), '42501');
        }
        $this->refused(fn () => DB::table('users')->where('id', $user->id)->delete(), '42501');
        $this->refused(fn () => DB::table('users')->insert(['name' => 'Pre-verified', 'email' => 'pre-'.$user->id.'@example.test', 'password' => 'x', 'email_verified_at' => now()]), '42501');
        // Columns the framework and the app need stay writable.
        $this->assertSame(1, DB::table('users')->where('id', $user->id)->update(['remember_token' => 'token', 'appearance' => 'purple', 'updated_at' => now()]));
        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_the_counter_only_moves_forward(): void
    {
        $user = $this->enrolled();
        $advance = fn (int $counter) => $this->as($user->id, 'SELECT app_advance_authenticator_counter(?)', [$counter]);
        $advance(10);
        $this->refused(fn () => $advance(9), '22000');
        $this->refused(fn () => $advance(10), '22000');
        $advance(11);
        $this->assertSame(11, (int) $this->control->table('users')->where('id', $user->id)->value('admin_totp_counter'));

        // Accounts without an authenticator have no counter to move, and no request may move another account's.
        $plain = User::factory()->create();
        $this->refused(fn () => $this->as($plain->id, 'SELECT app_advance_authenticator_counter(?)', [1]), '42501');
        $this->refused(fn () => DB::transaction(fn () => DB::selectOne('SELECT app_advance_authenticator_counter(?)', [12])), '42501');
        $this->assertSame(11, (int) $this->control->table('users')->where('id', $user->id)->value('admin_totp_counter'));
    }

    public function test_enrolment_needs_the_actor_and_a_secret(): void
    {
        $user = User::factory()->create();
        $other = $this->enrolled();
        $before = (array) $this->control->table('users')->where('id', $other->id)->first(['admin_totp_secret', 'admin_totp_confirmed_at', 'admin_totp_counter']);
        $this->refused(fn () => DB::transaction(fn () => DB::selectOne('SELECT app_enrol_authenticator(?,?)', ['secret', 1])), '42501');
        $this->refused(fn () => $this->as($user->id, 'SELECT app_enrol_authenticator(?,?)', [null, 1]), '22000');
        $this->refused(fn () => $this->as($user->id, 'SELECT app_enrol_authenticator(?,?)', ['  ', 1]), '22000');
        $this->refused(fn () => $this->as($user->id, 'SELECT app_enrol_authenticator(?,?)', ['secret', null]), '22000');
        $this->assertNull($this->control->table('users')->where('id', $user->id)->value('admin_totp_confirmed_at'));

        $this->as($user->id, 'SELECT app_enrol_authenticator(?,?)', ['ciphertext', 5]);
        $row = $this->control->table('users')->where('id', $user->id)->first();
        $this->assertSame('ciphertext', $row->admin_totp_secret);
        $this->assertNotNull($row->admin_totp_confirmed_at);
        $this->assertSame(5, (int) $row->admin_totp_counter);
        $this->assertSame($before, (array) $this->control->table('users')->where('id', $other->id)->first(['admin_totp_secret', 'admin_totp_confirmed_at', 'admin_totp_counter']));

        // Replacing sets a new secret and starts its counter again.
        $this->as($user->id, 'SELECT app_enrol_authenticator(?,?)', ['replacement', 1]);
        $replaced = $this->control->table('users')->where('id', $user->id)->first();
        $this->assertSame('replacement', $replaced->admin_totp_secret);
        $this->assertSame(1, (int) $replaced->admin_totp_counter);
    }

    public function test_email_verification_needs_the_current_address(): void
    {
        $user = User::factory()->unverified()->create(['email' => 'Verify-'.bin2hex(random_bytes(6)).'@Example.test']);
        $other = User::factory()->unverified()->create();
        $this->refused(fn () => $this->as($user->id, 'SELECT app_verify_account_email(?)', ['stale@example.test']), '22000');
        $this->refused(fn () => $this->as($user->id, 'SELECT app_verify_account_email(?)', [$other->email]), '22000');
        $this->refused(fn () => DB::transaction(fn () => DB::selectOne('SELECT app_verify_account_email(?)', [$user->email])), '42501');
        $this->assertNull($this->control->table('users')->where('id', $user->id)->value('email_verified_at'));

        $this->assertTrue($this->as($user->id, 'SELECT app_verify_account_email(?) AS changed', [strtolower($user->email)])->changed);
        $verified = $this->control->table('users')->where('id', $user->id)->value('email_verified_at');
        $this->assertNotNull($verified);
        $this->assertFalse($this->as($user->id, 'SELECT app_verify_account_email(?) AS changed', [$user->email])->changed);
        $this->assertSame($verified, $this->control->table('users')->where('id', $user->id)->value('email_verified_at'));
        $this->assertNull($this->control->table('users')->where('id', $other->id)->value('email_verified_at'));
    }

    public function test_a_verification_link_verifies_once_and_a_link_for_an_old_address_is_refused(): void
    {
        Event::fake([Verified::class]);
        $user = User::factory()->unverified()->create();
        $link = fn (User $user) => URL::temporarySignedRoute('verification.verify', now()->addMinutes(10), ['id' => $user->id, 'hash' => sha1($user->email)]);

        $stale = $link($user);
        $this->control->table('users')->where('id', $user->id)->update(['email' => 'changed-'.$user->id.'@example.test']);
        $this->actingAs($user->fresh())->get($stale)->assertForbidden();
        $this->assertNull($this->control->table('users')->where('id', $user->id)->value('email_verified_at'));
        Event::assertNotDispatched(Verified::class);

        $user = $user->fresh();
        $this->actingAs($user)->get($link($user).'&tampered=true')->assertForbidden();
        $this->assertNull($this->control->table('users')->where('id', $user->id)->value('email_verified_at'));
        $this->actingAs($user)->get($link($user))->assertRedirect('/workspaces');
        $this->assertNotNull($this->control->table('users')->where('id', $user->id)->value('email_verified_at'));
        Event::assertDispatchedTimes(Verified::class, 1);
        $this->actingAs($user->fresh())->get($link($user))->assertRedirect('/workspaces');
        Event::assertDispatchedTimes(Verified::class, 1);
    }

    public function test_security_history_survives_an_attempted_account_delete(): void
    {
        $user = User::factory()->create();
        $this->as($user->id, 'SELECT app_account_security_event(?)', ['authenticator.enrolled']);
        $this->refused(fn () => $this->control->table('users')->where('id', $user->id)->delete(), '23503');
        $this->assertSame(1, $this->control->table('account_security_events')->where('user_id', $user->id)->count());
    }
}
