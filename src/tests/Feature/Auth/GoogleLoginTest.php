<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Testing\TestResponse;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as GoogleUser;
use Tests\TestCase;

class GoogleLoginTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.google' => ['client_id' => 'fixture', 'client_secret' => 'fixture', 'redirect' => 'http://localhost/auth/google/callback']]);
    }

    private function choose(string $email, string $start = '/auth/google'): TestResponse
    {
        $this->get($start)->assertRedirect();
        Socialite::fake('google', (new GoogleUser)->setRaw(['email_verified' => true])->map(['id' => 'google-subject', 'email' => $email]));

        return $this->get('/auth/google/callback?code=fixture&state=fixture');
    }

    public function test_matching_email_requires_local_login_and_explicit_link_then_subject_signs_in(): void
    {
        $user = User::factory()->create();
        $this->choose($user->email)->assertRedirect('/login');
        $this->assertGuest();
        $this->assertDatabaseEmpty('auth_identities');
        $this->post('/login', ['email' => $user->email, 'password' => 'password'])->assertRedirect('/account/google');
        $this->post('/account/google', ['current_password' => 'wrong'])->assertSessionHasErrors('current_password');
        $this->assertDatabaseEmpty('auth_identities');
        $this->post('/account/google', ['current_password' => 'password'])->assertRedirect('/account/google');
        $this->assertDatabaseHas('auth_identities', ['user_id' => $user->id, 'subject' => 'google-subject']);
        $this->post('/logout');
        $this->withSession(['partnership_join' => ['brand' => 'Example']]);
        $this->choose('changed@example.test')->assertRedirect('/portal/enter');
        $this->assertAuthenticatedAs($user);
    }

    public function test_different_email_can_be_connected_from_authenticated_settings(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user);
        $this->choose('different@example.test', '/account/google/select')->assertRedirect('/account/google');
        $this->post('/account/google', ['current_password' => 'password'])->assertRedirect('/account/google');
        $this->assertDatabaseHas('auth_identities', ['user_id' => $user->id, 'subject' => 'google-subject']);
        $this->assertDatabaseCount('users', 1);
    }

    public function test_signup_requires_confirmation_and_binds_email_and_portal(): void
    {
        Notification::fake();
        $this->choose('new@example.test', '/auth/google?portal=brand')->assertRedirect('/auth/google/register');
        $this->assertDatabaseEmpty('users');
        $fields = ['google_registration' => '1', 'email' => 'new@example.test', 'password' => 'safe-password-123', 'password_confirmation' => 'safe-password-123', 'name' => 'Brand'];
        $this->post('/brand/register', [...$fields, 'email' => 'other@example.test'])->assertSessionHasErrors('google');
        $this->post('/partner/register', $fields)->assertSessionHasErrors('google');
        $this->post('/brand/register', $fields)->assertRedirect('/verify-email');
        $this->assertDatabaseHas('users', ['email' => 'new@example.test', 'registration_workspace_kind' => 'brand', 'email_verified_at' => null]);
        $this->assertDatabaseCount('auth_identities', 1);
    }

    public function test_invalid_state_cancellation_and_disabled_configuration(): void
    {
        $this->get('/auth/google')->assertRedirectContains('accounts.google.com');
        $this->get('/auth/google/callback?state=incorrect&code=unused')->assertRedirect('/login')->assertSessionHasErrors('google');
        $this->get('/auth/google')->assertRedirect();
        $this->get('/auth/google/callback?error=access_denied')->assertRedirect('/login');
        $this->assertGuest();
        $this->assertDatabaseEmpty('auth_identities');
        config(['services.google.client_secret' => null]);
        $this->getJson('/auth/google')->assertNotFound();
    }
}
