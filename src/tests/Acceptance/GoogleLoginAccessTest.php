<?php

namespace Tests\Acceptance;

use App\Models\User;
use App\Services\Workspaces;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as GoogleUser;

class GoogleLoginAccessTest extends AcceptanceCase
{
    public function test_google_login_checks_owner_mfa_and_account_suspension(): void
    {
        config(['services.google' => ['client_id' => 'fixture', 'client_secret' => 'fixture', 'redirect' => 'http://localhost/auth/google/callback'], 'security.owner_mfa' => true]);
        $owner = User::factory()->create();
        app(Workspaces::class)->create($owner->id, 'Google sign-in fixture');
        $subject = (string) Str::uuid();
        DB::table('auth_identities')->insert(['provider' => 'google', 'subject' => $subject, 'user_id' => $owner->id]);
        // The link is part of the account closure review.
        $inventory = json_decode($this->control->selectOne("SELECT app_privacy_inventory('account', ?, NULL) AS data", [$owner->id])->data, true);
        $this->assertSame([['user_id' => $owner->id]], array_column($inventory['auth_identities'], 'keys'));
        Socialite::fake('google', (new GoogleUser)->setRaw(['email_verified' => true])->map(['id' => $subject, 'email' => $owner->email]));
        $this->get('/auth/google')->assertRedirect();
        $this->get('/auth/google/callback?code=fixture&state=fixture')->assertRedirect('/workspaces');
        $this->get('/workspaces')->assertRedirect('/account/authenticator');
        $this->get('/account/google')->assertRedirect('/account/authenticator');
        $this->post('/logout');
        $this->control->table('platform_suspensions')->insert(['subject' => 'account', 'user_id' => $owner->id, 'reason' => 'Fixture', 'suspended_by' => User::factory()->create()->id]);
        $this->get('/auth/google')->assertRedirect();
        $this->get('/auth/google/callback?code=fixture&state=fixture')->assertRedirect('/login')->assertSessionHasErrors('email');
        $this->assertGuest();
    }
}
