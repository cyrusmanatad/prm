<?php

namespace Tests\Acceptance;

use App\Enums\PipelineStage;
use App\Http\ApiRoutes;
use App\Models\User;
use App\Services\Workspaces;
use App\Tenancy\ActiveWorkspace;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\BrandFixture;

/** The lead requests of the first React slice. */
class ApiLeadsTest extends AcceptanceCase
{
    private const ISO = '/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+00:00$/';

    private User $owner;

    private string $org;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = User::factory()->create();
        $this->org = app(Workspaces::class)->create($this->owner->id, 'Leads');
        $this->actingAs($this->owner);
    }

    public function test_one_lead_is_read_on_its_own(): void
    {
        $id = $this->capture()->assertCreated()->json('id');
        $answer = $this->send('GET', "/pipeline/$id")->assertOk();

        $this->assertSame(['workspace' => ['id' => $this->org, 'name' => 'Leads'], 'canWrite' => true], array_diff_key($answer->json(), ['entry' => null]));
        $this->assertSame($this->send('GET', "/pipeline?entry=$id")->assertOk()->json('selected'), $answer->json('entry'));
        $this->assertSame($id, $answer->json('entry.id'));
    }

    public function test_an_unknown_lead_and_a_lead_of_another_workspace_look_the_same(): void
    {
        $other = app(Workspaces::class)->create($this->owner->id, 'Other');
        $id = $this->capture(workspace: $other)->assertCreated()->json('id');
        $answers = array_map(fn (string $lead) => $this->send('GET', "/pipeline/$lead")->assertNotFound()->assertJsonPath('code', 'not_found')->getContent(), [$id, (string) Str::uuid()]);
        $this->assertCount(1, array_unique($answers));
    }

    public function test_counts_come_in_the_order_of_the_stages(): void
    {
        $order = array_column(PipelineStage::cases(), 'value');
        foreach (array_reverse($order) as $stage) {
            $id = $this->capture()->assertCreated()->json('id');
            $this->control->table('pipeline_entries')->where('id', $id)->update(['stage' => $stage]);
        }
        $answer = $this->send('GET', '/pipeline')->assertOk();
        $this->assertSame($order, array_column($answer->json('counts'), 'stage'));
        $filtered = $this->send('GET', '/pipeline?stage=active')->assertOk();
        $this->assertSame($order, array_column($filtered->json('stageCounts'), 'stage'));
        $this->assertSame(['active'], array_column($filtered->json('counts'), 'stage'));
    }

    /** Both portals name the start of a partnership in the format every other time has. */
    public function test_partnership_times_have_one_format(): void
    {
        $this->app->instance(ApiRoutes::class, new ApiRoutes(null));
        $brand = BrandFixture::create($this->owner->id, 'Brand '.Str::random(5), $this->control);
        $this->connect($brand);
        foreach ([['/partner', $this->org], ['/brand', $brand]] as [$portal, $workspace]) {
            $this->assertMatchesRegularExpression(self::ISO, $this->send('GET', $portal, workspace: $workspace)->assertOk()->json('relationships.0.accepted_at'), $portal);
        }
    }

    /** @return array<string, array{string, bool}> */
    public static function roles(): array
    {
        return ['owner' => ['owner', true], 'admin' => ['admin', true], 'manager' => ['manager', true], 'member' => ['member', true], 'viewer' => ['viewer', false]];
    }

    #[DataProvider('roles')]
    public function test_each_role_reads_and_only_writers_write(string $role, bool $writes): void
    {
        $id = $this->capture()->assertCreated()->json('id');
        if ($role !== 'owner') {
            $user = User::factory()->create();
            $this->control->table('memberships')->insert(['org_id' => $this->org, 'user_id' => $user->id, 'role' => $role]);
            $this->actingAs($user);
        }
        $this->send('GET', '/pipeline')->assertOk()->assertJsonPath('canWrite', $writes);
        $this->send('GET', "/pipeline/$id")->assertOk()->assertJsonPath('canWrite', $writes);

        $answers = [
            $this->capture('By '.$role),
            $this->send('PATCH', "/pipeline/$id", [...$this->fields('Edited'), 'version' => 1]),
            $this->send('POST', "/pipeline/$id/stage", ['stage' => 'pitched', 'version' => 2]),
        ];
        foreach ($answers as $answer) {
            $writes ? $answer->assertSuccessful() : $answer->assertForbidden()->assertJsonPath('code', 'forbidden');
        }
        $row = $this->control->table('pipeline_entries')->where('id', $id)->first();
        $this->assertSame($writes ? ['Edited', 'pitched', 3] : ['Synthetic lead', 'lead', 1], [$row->brand_name, $row->stage, $row->version]);
        $this->assertSame($writes ? 2 : 1, $this->control->table('pipeline_entries')->where('org_id', $this->org)->count());
    }

    public function test_a_stale_version_is_refused_and_changes_nothing(): void
    {
        $id = $this->capture()->assertCreated()->json('id');
        $this->send('POST', "/pipeline/$id/stage", ['stage' => 'pitched', 'version' => 1])->assertOk();
        $this->send('PATCH', "/pipeline/$id", [...$this->fields('Stale'), 'version' => 1])->assertConflict()->assertJsonPath('code', 'version_conflict')->assertJsonValidationErrors('version');
        $this->send('POST', "/pipeline/$id/stage", ['stage' => 'lost', 'version' => 1])->assertConflict()->assertJsonPath('code', 'version_conflict');
        $row = $this->control->table('pipeline_entries')->where('id', $id)->first();
        $this->assertSame(['Synthetic lead', 'pitched', 2], [$row->brand_name, $row->stage, $row->version]);
    }

    /** A Professional workspace without an active plan is refused by the same database guard as a used-up quota. */
    public function test_a_used_up_plan_has_its_own_code(): void
    {
        $professional = app(Workspaces::class)->create($this->owner->id, 'Professional', experience: 'professional');
        $this->capture(workspace: $professional)->assertUnprocessable()->assertJsonPath('code', 'quota_exceeded')->assertJsonValidationErrors('quota');
        $this->assertSame(0, $this->control->table('pipeline_entries')->where('org_id', $professional)->count());
        $this->send('GET', '/pipeline', workspace: $professional)->assertOk();
    }

    public function test_a_lead_for_an_unavailable_brand_is_not_saved(): void
    {
        $this->send('POST', '/pipeline', [...$this->fields('Half saved'), 'register_with' => (string) Str::uuid()])
            ->assertUnprocessable()->assertJsonPath('code', 'validation_failed')->assertJsonValidationErrors('register_with');
        $this->assertSame(0, $this->control->table('pipeline_entries')->where('org_id', $this->org)->count());
    }

    private function fields(string $name): array
    {
        return ['brand_name' => $name, 'currency' => 'PHP', 'value_minor' => '100'];
    }

    private function capture(string $name = 'Synthetic lead', ?string $workspace = null): TestResponse
    {
        return $this->send('POST', '/pipeline', $this->fields($name), $workspace);
    }

    private function send(string $method, string $path, array $data = [], ?string $workspace = null): TestResponse
    {
        return $this->json($method, '/api/app'.$path, $data, [ActiveWorkspace::HEADER => $workspace ?? $this->org]);
    }

    private function connect(string $brand): void
    {
        $invitation = (string) Str::uuid();
        $this->control->table('partner_invitations')->insert(['id' => $invitation, 'brand_org_id' => $brand, 'recipient_email' => Str::random(12).'@example.test',
            'token_hash' => hash('sha256', $invitation), 'status' => 'accepted', 'expires_at' => now()->addDay()]);
        $this->control->table('partnerships')->insert(['id' => (string) Str::uuid(), 'brand_org_id' => $brand, 'creator_org_id' => $this->org, 'brand_name' => 'Brand',
            'creator_name' => 'Leads', 'invitation_id' => $invitation, 'accepted_at' => now()->subDay()]);
    }
}
