<?php

namespace Tests\Acceptance;

use App\Enums\PipelineStage;
use App\Http\ApiRoutes;
use App\Models\User;
use App\Services\Pipeline;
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

    /** @return array<string, array{string, list<string>}> The leads of seedOrder() by first letter */
    public static function orders(): array
    {
        return [
            'default: most recently active' => ['', ['c', 'a', 'd', 'b']],
            'least recently active' => ['sort=activity&direction=asc', ['b', 'd', 'a', 'c']],
            'newest' => ['sort=added', ['d', 'c', 'b', 'a']],
            'oldest' => ['sort=added&direction=asc', ['a', 'b', 'c', 'd']],
            'next action first, without a date last' => ['sort=next_action', ['b', 'a', 'd', 'c']],
            'next action last, without a date last' => ['sort=next_action&direction=desc', ['a', 'b', 'd', 'c']],
            'brand, in any case' => ['sort=brand', ['a', 'b', 'c', 'd']],
            'brand from the end' => ['sort=brand&direction=desc', ['d', 'c', 'b', 'a']],
            'only a direction' => ['direction=asc', ['b', 'd', 'a', 'c']],
        ];
    }

    #[DataProvider('orders')]
    public function test_the_list_has_the_order_it_is_asked_for(string $query, array $expected): void
    {
        $this->seedOrder();
        $names = fn (string $query) => array_map(fn (string $name) => strtolower($name[0]), array_column($this->send('GET', "/pipeline?$query")->assertOk()->json('entries'), 'brand_name'));
        // Two leads without a next action have the same value; their IDs decide.
        if (str_contains($query, 'next_action')) {
            $this->assertSame(array_slice($expected, 0, 2), array_slice($names($query), 0, 2));
            $this->assertEqualsCanonicalizing(array_slice($expected, 2), array_slice($names($query), 2));
        } else {
            $this->assertSame($expected, $names($query));
        }
        $this->assertSame(array_values(array_diff($names($query), ['a', 'd'])), $names($query.'&stage=pitched'));
        // The Vue list keeps its order, whatever the address says.
        $web = $this->withSession(['active_org_id' => $this->org])->getJson("/pipeline?$query")->assertOk()->json('entries');
        $this->assertSame(['delta', 'Cedar', 'birch', 'Aster'], array_column($web, 'brand_name'));
    }

    public function test_every_order_pages_through_all_leads_once(): void
    {
        $other = app(Workspaces::class)->create($this->owner->id, 'Other');
        $foreign = $this->capture(workspace: $other)->assertCreated()->json('id');
        // Few different values, so that pages end between equal ones.
        $rows = array_map(fn (int $n) => ['id' => (string) Str::uuid(), 'org_id' => $this->org, 'brand_name' => ['Same', 'same', 'Other'][$n % 3], 'currency' => 'PHP',
            'created_at' => '2026-01-0'.(1 + $n % 2).' 09:00:00.123456+00', 'next_action_due' => $n % 4 ? null : '2027-01-0'.(1 + $n % 8).' 09:00:00+00'], range(1, 55));
        // The first 40 have an activity; its times differ by one microsecond.
        $rows = array_map(fn (array $row, int $n) => [...$row, 'active' => $n <= 40 ? '2026-02-01 09:00:00.65432'.(1 + $n % 2).'+00' : $row['created_at']], $rows, range(1, 55));
        $this->control->table('pipeline_entries')->insert(array_map(fn (array $row) => array_diff_key($row, ['active' => 0]), $rows));
        $this->control->table('pipeline_activities')->insert(array_map(fn (array $row) => ['id' => (string) Str::uuid(), 'org_id' => $this->org, 'pipeline_entry_id' => $row['id'],
            'actor_id' => $this->owner->id, 'kind' => 'note', 'body' => 'x', 'occurred_at' => $row['active']], array_slice($rows, 0, 40)));

        foreach (Pipeline::SORTS as $sort => $_) {
            foreach (['asc', 'desc'] as $direction) {
                [$seen, $cursor, $sizes] = [[], '', []];
                do {
                    $page = $this->send('GET', "/pipeline?sort=$sort&direction=$direction&cursor=$cursor")->assertOk()->json();
                    $seen = [...$seen, ...array_column($page['entries'], 'id')];
                    $sizes[] = count($page['entries']);
                    $cursor = $page['nextCursor'];
                } while ($cursor !== null && count($sizes) < 5);
                $this->assertSame([25, 25, 5], $sizes, "$sort $direction");
                $this->assertSame($this->expectedOrder($rows, $sort, $direction), $seen, "$sort $direction");
                foreach ([$foreign, (string) Str::uuid()] as $unknown) {
                    $this->send('GET', "/pipeline?sort=$sort&direction=$direction&cursor=".$this->cursor($unknown))->assertNotFound();
                }
            }
        }
    }

    /** A lead that is changed after its page was read must not take the leads after it along. */
    public function test_a_lead_that_moves_between_two_pages_hides_no_other(): void
    {
        $ids = [];
        foreach (range(10, 36) as $n) {
            $ids[] = $id = $this->capture("Lead $n")->assertCreated()->json('id');
            $this->control->table('pipeline_activities')->where('pipeline_entry_id', $id)->update(['occurred_at' => "2026-01-01 09:$n:00+00"]);
        }
        foreach (['sort=brand', 'sort=activity&direction=asc'] as $query) {
            $first = $this->send('GET', "/pipeline?$query")->assertOk()->json();
            $this->assertSame(array_slice($ids, 0, 25), array_column($first['entries'], 'id'));
            $this->send('PATCH', "/pipeline/$ids[24]", [...$this->fields('Zebra'), 'version' => $first['entries'][24]['version']])->assertOk();
            $second = $this->send('GET', "/pipeline?$query&cursor=$first[nextCursor]")->assertOk()->json('entries');
            $this->assertSame([$ids[25], $ids[26], $ids[24]], array_column($second, 'id'), $query);
            $this->control->table('pipeline_entries')->where('id', $ids[24])->update(['brand_name' => 'Lead 34']);
            $this->control->table('pipeline_activities')->where('pipeline_entry_id', $ids[24])->update(['occurred_at' => '2026-01-01 09:34:00+00']);
        }
        // A lead that left the filtered list gives no next page, instead of a wrong one.
        $filtered = $this->send('GET', '/pipeline?stage=lead')->assertOk();
        $this->control->table('pipeline_entries')->where('id', $filtered->json('entries.24.id'))->update(['stage' => 'pitched']);
        $this->send('GET', '/pipeline?stage=lead&cursor='.$filtered->json('nextCursor'))->assertNotFound();
    }

    public function test_a_malformed_cursor_is_refused(): void
    {
        $id = $this->capture()->assertCreated()->json('id');
        foreach (['activity' => ['', 'x', '1 OR 1=1', '1.5', '1234567890123456789', "1\n"], 'brand' => ['', "a\0b", "\xff", str_repeat('a', 1001)]] as $sort => $positions) {
            foreach ($positions as $position) {
                $this->send('GET', "/pipeline?sort=$sort&cursor=".$this->cursor($id, $position))->assertUnprocessable()->assertJsonValidationErrors('cursor');
            }
        }
        foreach ([$id, 'x', 'x.MQ', "$id.!"] as $cursor) {
            $this->send('GET', '/pipeline?cursor='.$cursor)->assertUnprocessable()->assertJsonValidationErrors('cursor');
        }
        $this->send('GET', '/pipeline?sort=brand&cursor='.$this->cursor($id, "O'Neil %_ \\"))->assertOk();
        $this->send('GET', '/pipeline?cursor[]=1')->assertUnprocessable();
        $this->send('GET', '/pipeline?sort[]=brand')->assertUnprocessable();
    }

    public function test_an_unknown_order_is_refused(): void
    {
        $this->send('GET', '/pipeline?sort=notes&direction=up')->assertUnprocessable()->assertJsonPath('code', 'validation_failed')->assertJsonValidationErrors(['sort', 'direction']);
    }

    public function test_the_last_activity_is_the_latest_entry_of_the_log(): void
    {
        $id = $this->capture()->assertCreated()->json('id');
        $this->control->table('pipeline_activities')->where('pipeline_entry_id', $id)->update(['occurred_at' => '2026-01-02 09:00:00+00']);
        $shown = fn () => [$this->send('GET', '/pipeline')->assertOk()->json('entries.0.last_activity_at'), $this->send('GET', "/pipeline/$id")->assertOk()->json('entry.last_activity_at')];
        $this->assertSame(['2026-01-02T09:00:00+00:00', '2026-01-02T09:00:00+00:00'], $shown());

        $this->send('POST', "/pipeline/$id/stage", ['stage' => 'pitched', 'version' => 1])->assertOk();
        $latest = $this->send('GET', "/pipeline/$id")->json('entry.activities.0');
        $this->assertSame('stage', $latest['kind']);
        $this->assertSame([$latest['occurred_at'], $latest['occurred_at']], $shown());

        // Without a log, as in imported data, it is the day the lead was added.
        $this->control->table('pipeline_activities')->where('pipeline_entry_id', $id)->delete();
        $this->control->table('pipeline_entries')->where('id', $id)->update(['created_at' => '2026-01-01 08:00:00+00']);
        $this->assertSame(['2026-01-01T08:00:00+00:00', '2026-01-01T08:00:00+00:00'], $shown());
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

    private function cursor(string $id, string $position = '1'): string
    {
        return $id.'.'.rtrim(strtr(base64_encode($position), '+/', '-_'), '=');
    }

    /** @return list<string> The IDs in the expected order: by value, then by ID, with missing dates last */
    private function expectedOrder(array $rows, string $sort, string $direction): array
    {
        $value = fn (array $row) => match ($sort) {
            'activity' => $row['active'], 'added' => $row['created_at'], 'brand' => strtolower($row['brand_name']), 'next_action' => $row['next_action_due'] ?? '',
        };
        usort($rows, function (array $a, array $b) use ($value, $sort, $direction): int {
            if ($sort === 'next_action' && ($a['next_action_due'] === null) !== ($b['next_action_due'] === null)) {
                return $a['next_action_due'] === null ? 1 : -1;
            }

            return ([$value($a), $a['id']] <=> [$value($b), $b['id']]) * ($direction === 'asc' ? 1 : -1);
        });

        return array_column($rows, 'id');
    }

    /** Added in the order a, b, c, d. */
    private function seedOrder(): void
    {
        foreach ([['Aster', '2027-02-01', '2026-02-03', 'lead'], ['birch', '2027-01-01', '2026-02-01', 'pitched'], ['Cedar', null, '2026-02-04', 'pitched'], ['delta', null, '2026-02-02', 'lead']] as $n => [$name, $due, $active, $stage]) {
            $id = $this->capture($name)->assertCreated()->json('id');
            $this->control->table('pipeline_entries')->where('id', $id)->update(['created_at' => '2026-01-0'.($n + 1).' 09:00:00+00', 'next_action_due' => $due, 'stage' => $stage]);
            $this->control->table('pipeline_activities')->where('pipeline_entry_id', $id)->update(['occurred_at' => $active.' 09:00:00+00']);
        }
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
