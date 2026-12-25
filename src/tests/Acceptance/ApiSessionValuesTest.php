<?php

namespace Tests\Acceptance;

use App\Http\ApiRoutes;
use App\Models\User;
use App\Services\Workspaces;
use App\Tenancy\ActiveWorkspace;
use Illuminate\Support\Str;
use Tests\Support\BrandFixture;

/** One-time values made on a Vue page stay there, whichever workspace or surface is used in between. */
class ApiSessionValuesTest extends AcceptanceCase
{
    private User $user;

    private string $a;

    private string $b;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = User::factory()->create();
        $this->a = app(Workspaces::class)->create($this->user->id, 'Workspace A');
        $this->b = app(Workspaces::class)->create($this->user->id, 'Workspace B');
        $this->actingAs($this->user)->withSession(['active_org_id' => $this->a]);
    }

    public function test_a_one_time_link_never_leaves_through_the_api(): void
    {
        $this->app->instance(ApiRoutes::class, new ApiRoutes(null));
        $this->post('/lead-links', ['label' => 'Synthetic'])->assertRedirect('/partner/media-kit');

        foreach ([$this->a, $this->b] as $workspace) {
            foreach (['partner/onboarding', 'partner/media-kit', 'partner'] as $path) {
                $answer = $this->getJson("/api/app/$path", [ActiveWorkspace::HEADER => $workspace])->assertOk();
                $this->assertNull($answer->json('issuedLink'), $path);
                $this->assertArrayNotHasKey('inviteUrl', $answer->json());
            }
        }
        $this->assertIsString($this->getJson('/partner/media-kit')->assertOk()->json('issuedLink'));
        $this->assertNull($this->getJson('/partner/media-kit')->assertOk()->json('issuedLink'));
    }

    public function test_a_partner_invitation_link_never_leaves_through_the_api(): void
    {
        $this->app->instance(ApiRoutes::class, new ApiRoutes(null));
        $brands = array_map(fn () => BrandFixture::create($this->user->id, 'Brand '.Str::random(5), $this->control), [1, 2]);
        $secret = 'https://example.test/synthetic-invitation';
        $this->withSession(['active_org_id' => $brands[0], 'partner_invite_url' => encrypt($secret)]);

        foreach ($brands as $brand) {
            $answer = $this->getJson('/api/app/brand', [ActiveWorkspace::HEADER => $brand])->assertOk();
            $this->assertStringNotContainsString('synthetic-invitation', $answer->getContent());
        }
        $this->get('/brand')->assertOk()->assertSee('synthetic-invitation');
        $this->get('/brand')->assertOk()->assertDontSee('synthetic-invitation');
    }

    public function test_api_requests_do_not_use_up_a_value_waiting_for_a_vue_page(): void
    {
        $this->post('/lead-links', ['label' => 'Synthetic'])->assertRedirect('/partner/media-kit');
        for ($i = 0; $i < 5; $i++) {
            $this->getJson('/api/app/pipeline', [ActiveWorkspace::HEADER => $this->b])->assertOk();
        }
        $this->assertIsString($this->getJson('/partner/media-kit')->assertOk()->json('issuedLink'));
    }

    public function test_recovery_codes_waiting_for_a_vue_page_are_not_sent(): void
    {
        $this->app->instance(ApiRoutes::class, new ApiRoutes(null));
        $this->withSession(['account_recovery_codes' => encrypt(json_encode(['synthetic-code']))]);

        $this->assertNull($this->getJson('/api/app/account/authenticator')->assertOk()->json('recoveryCodes'));
        $this->assertSame(['synthetic-code'], $this->getJson('/account/authenticator')->assertOk()->json('recoveryCodes'));
    }

    /** Vue forms return to the previous page. That must never become an API address. */
    public function test_an_api_address_is_never_remembered_as_the_previous_page(): void
    {
        $this->get('/partner/media-kit')->assertOk();
        $before = session('_previous.url');
        $this->assertStringEndsWith('/partner/media-kit', $before);
        $this->call('GET', '/api/app/pipeline', server: ['HTTP_X_WORKSPACE_ID' => $this->a])->assertOk();
        $this->assertSame($before, session('_previous.url'));
    }
}
