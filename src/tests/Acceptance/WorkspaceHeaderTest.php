<?php

namespace Tests\Acceptance;

use App\Http\ApiPath;
use App\Http\Middleware\WorkspaceContext;
use App\Models\User;
use App\Services\Pipeline;
use App\Services\Workspaces;
use App\Tenancy\ActiveWorkspace;
use App\Tenancy\TenantContext;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Illuminate\Validation\ValidationException;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;

/** On the API surface the header selects the workspace and authorizes nothing (D51, R13). */
class WorkspaceHeaderTest extends AcceptanceCase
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
        $this->lead($this->a, 'Lead of A');
        $this->lead($this->b, 'Lead of B');
        $this->actingAs($this->user)->withSession(['active_org_id' => $this->a]);
    }

    public function test_the_header_decides_and_the_session_does_not(): void
    {
        foreach ([[$this->b, 'Lead of B'], [$this->a, 'Lead of A'], [$this->b, 'Lead of B']] as [$workspace, $lead]) {
            $answer = $this->in($workspace)->assertOk()->assertHeader(ActiveWorkspace::HEADER, $workspace);
            $this->assertSame([$lead], array_column($answer->json('entries'), 'brand_name'));
        }
        $this->assertSame($this->a, session('active_org_id'));
        $this->assertSame(['Lead of A'], array_column($this->getJson('/pipeline')->assertOk()->json('entries'), 'brand_name'));
    }

    public function test_the_web_surface_ignores_the_header(): void
    {
        $answer = $this->getJson('/pipeline', [ActiveWorkspace::HEADER => $this->b])->assertOk()->assertHeaderMissing(ActiveWorkspace::HEADER);
        $this->assertSame(['Lead of A'], array_column($answer->json('entries'), 'brand_name'));
    }

    public function test_a_missing_or_malformed_header_is_refused_and_never_defaulted(): void
    {
        $this->assertCode($this->getJson('/api/app/pipeline'), 422, 'workspace_required');
        foreach (['', ' ', 'null', $this->a.' x', strtoupper($this->a), '{'.$this->a.'}', str_replace('-', '', $this->a), $this->a.', '.$this->b, $this->a."\n", str_repeat('a', 36)] as $value) {
            $this->assertCode($this->in($value), 422, 'workspace_required');
        }
        $this->assertCode($this->postJson('/api/app/pipeline', ['brand_name' => 'Nowhere', 'currency' => 'PHP', 'value_minor' => '1']), 422, 'workspace_required');
        $this->assertSame(0, $this->control->table('pipeline_entries')->whereIn('org_id', [$this->a, $this->b])->where('brand_name', 'Nowhere')->count());
    }

    /** Unknown, foreign, foreign and suspended, and revoked look the same, so the answer reveals nothing. */
    public function test_a_workspace_of_someone_else_is_refused_without_a_hint(): void
    {
        $other = User::factory()->create();
        $foreign = app(Workspaces::class)->create($other->id, 'Foreign');
        $paused = app(Workspaces::class)->create($other->id, 'Foreign and paused');
        $this->suspend($paused);
        $this->control->table('memberships')->where('org_id', $this->b)->where('user_id', $this->user->id)->update(['revoked_at' => now()]);

        $answers = array_map(fn (string $workspace) => $this->assertCode($this->in($workspace), 403, 'membership_revoked')->getContent(),
            [(string) Str::uuid(), $foreign, $paused, $this->b]);
        $this->assertCount(1, array_unique($answers));
    }

    public function test_a_member_of_a_suspended_workspace_is_told_so(): void
    {
        $this->suspend($this->b);
        $this->assertCode($this->in($this->b), 403, 'workspace_suspended')->assertJsonPath('message', WorkspaceContext::SUSPENDED);
        $this->in($this->a)->assertOk();
    }

    /** A person must not be able to hold up a workspace they do not belong to. */
    public function test_a_foreign_workspace_is_refused_before_any_lock_on_it(): void
    {
        $other = User::factory()->create();
        $foreign = app(Workspaces::class)->create($other->id, 'Foreign');
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->assertCode($this->in($foreign), 403, 'membership_revoked');
        $about = array_filter(DB::getQueryLog(), fn (array $query) => in_array($foreign, $query['bindings'], true));
        DB::disableQueryLog();

        $this->assertCount(1, $about, 'Only the membership read may name the foreign workspace.');
        $this->assertStringNotContainsString('lock', strtolower(array_values($about)[0]['query']));
    }

    public function test_the_address_names_a_workspace_on_file_routes_only(): void
    {
        $show = fn (Request $request) => ['workspace' => ActiveWorkspace::id($request), 'rows' => DB::table('pipeline_entries')->pluck('brand_name')];
        $this->probeRoute('GET', '/probe-file', $show, ['api_file' => true]);
        $this->probeRoute('POST', '/probe-file', $show, ['api_file' => true]);
        $query = '?'.ActiveWorkspace::QUERY.'=';

        $this->getJson('/api/app/probe-file'.$query.$this->b)->assertOk()->assertExactJson(['workspace' => $this->b, 'rows' => ['Lead of B']]);
        $this->getJson('/api/app/probe-file'.$query.$this->b, [ActiveWorkspace::HEADER => $this->b])->assertOk();
        $this->assertCode($this->getJson('/api/app/probe-file'.$query.$this->b, [ActiveWorkspace::HEADER => $this->a]), 422, 'workspace_mismatch');
        $this->assertCode($this->getJson('/api/app/probe-file'.$query.'x'), 422, 'workspace_required');
        $this->assertCode($this->getJson('/api/app/probe-file'.$query.Str::uuid()), 403, 'membership_revoked');
        // A changing request and an ordinary route need the header, whatever the address says.
        $this->assertCode($this->postJson('/api/app/probe-file'.$query.$this->b), 422, 'workspace_required');
        $this->assertCode($this->getJson('/api/app/pipeline'.$query.$this->b), 422, 'workspace_required');
        $this->assertSame(['Lead of A'], array_column($this->getJson('/api/app/pipeline'.$query.$this->b, [ActiveWorkspace::HEADER => $this->a])->assertOk()->json('entries'), 'brand_name'));
    }

    /** Outside the workspace group the API has no workspace, instead of quietly using the one of the Vue tabs. */
    public function test_without_a_checked_workspace_the_accessor_returns_none(): void
    {
        Route::group(['prefix' => ApiPath::PREFIX, ApiPath::ACTION => true, 'middleware' => ['app-api', 'auth']],
            fn () => Route::get('/probe-none', fn (Request $request) => ['workspace' => ActiveWorkspace::id($request)]));
        $this->getJson('/api/app/probe-none', [ActiveWorkspace::HEADER => $this->b])->assertOk()->assertExactJson(['workspace' => null]);
    }

    /** @return array<string, array{string}> */
    public static function changes(): array
    {
        return ['revoked' => ['revoke'], 'demoted' => ['demote']];
    }

    #[DataProvider('changes')]
    public function test_a_membership_change_before_a_write_refuses_it(string $change): void
    {
        $this->control->table('memberships')->where('org_id', $this->b)->where('user_id', $this->user->id)
            ->update($change === 'revoke' ? ['revoked_at' => now()] : ['role' => 'viewer']);

        $this->assertCode($this->capture($this->b, 'Too late'), 403, $change === 'revoke' ? 'membership_revoked' : 'forbidden');
        $this->assertSame(0, $this->control->table('pipeline_entries')->whereIn('org_id', [$this->a, $this->b])->where('brand_name', 'Too late')->count());
        $this->capture($this->a, 'Still allowed')->assertCreated();
    }

    #[DataProvider('changes')]
    public function test_a_membership_change_waits_for_a_write_in_progress(string $change): void
    {
        $updater = null;
        $this->probeRoute('POST', '/probe-slow', function (Request $request) use ($change, &$updater) {
            $updater = $this->probe($change, $this->user->id, $this->b, control: true);
            $this->assertBlocked($updater);

            return ['id' => app(Pipeline::class)->create($this->user->id, ActiveWorkspace::id($request), ['brand_name' => 'In progress', 'currency' => 'PHP', 'value_minor' => '1'])];
        });
        try {
            $this->postJson('/api/app/probe-slow', [], [ActiveWorkspace::HEADER => $this->b])->assertOk();
            $this->assertSame(200, $this->probeResult($updater)['status']);
        } finally {
            $updater?->stop(0);
        }
        $this->assertSame([$this->b], $this->control->table('pipeline_entries')->where('brand_name', 'In progress')->where('org_id', $this->b)->pluck('org_id')->all());
        $this->assertCode($this->capture($this->b, 'Too late'), 403, $change === 'revoke' ? 'membership_revoked' : 'forbidden');
    }

    /** One database connection serves many people and workspaces in a row, also after failures. */
    public function test_nothing_stays_on_the_connection_between_requests(): void
    {
        $other = User::factory()->create();
        $foreign = app(Workspaces::class)->create($other->id, 'Other account');
        $this->lead($foreign, 'Lead of the other', $other);
        $this->probeRoute('POST', '/probe-crash', fn () => throw new RuntimeException('Synthetic failure.'));
        $pid = DB::selectOne('SELECT pg_backend_pid() AS pid')->pid;
        $clean = function () use ($pid): void {
            $state = DB::selectOne('SELECT pg_backend_pid() AS pid, app_actor() AS actor, app_org() AS org');
            $this->assertSame([$pid, null, null, 0], [$state->pid, $state->actor, $state->org, DB::connection()->transactionLevel()]);
        };
        $steps = [
            fn () => $this->in($this->b)->assertOk()->assertJsonPath('entries.0.brand_name', 'Lead of B'),
            fn () => $this->in($foreign)->assertForbidden(),
            fn () => $this->in($this->a)->assertOk()->assertJsonPath('entries.0.brand_name', 'Lead of A'),
            fn () => $this->postJson('/api/app/probe-crash', [], [ActiveWorkspace::HEADER => $this->b])->assertStatus(500),
            fn () => $this->in('broken')->assertUnprocessable(),
            fn () => $this->actingAs($other)->in($foreign)->assertOk()->assertJsonPath('entries.0.brand_name', 'Lead of the other'),
            fn () => $this->in($this->b)->assertForbidden(),
            fn () => $this->capture($foreign, '')->assertUnprocessable(),
            fn () => $this->actingAs($this->user)->in($this->b)->assertOk()->assertJsonPath('entries.0.brand_name', 'Lead of B'),
        ];
        foreach ([...$steps, ...$steps] as $step) {
            $step();
            $clean();
        }
    }

    /** @return array<string, array{callable(): never, int, string}> */
    public static function refusals(): array
    {
        return [
            'refusal' => [fn () => abort(409, 'Refused after writing.'), 409, 'conflict'],
            'validation' => [fn () => throw ValidationException::withMessages(['x' => 'Refused after writing.']), 422, 'validation_failed'],
            'returned error' => [fn () => response()->json(['message' => 'Refused after writing.'], 409), 409, 'conflict'],
            'redirect' => [fn () => redirect('/workspaces'), 409, 'conflict'],
            'crash' => [fn () => throw new RuntimeException('Synthetic failure.'), 500, 'server_error'],
        ];
    }

    #[DataProvider('refusals')]
    public function test_a_request_that_writes_and_then_fails_saves_nothing(callable $refuse, int $status, string $code): void
    {
        $this->probeRoute('POST', '/probe-partial', function (Request $request) use ($refuse) {
            app(Pipeline::class)->create($this->user->id, ActiveWorkspace::id($request), ['brand_name' => 'Half saved', 'currency' => 'PHP', 'value_minor' => '1']);

            return $refuse();
        });

        $this->assertCode($this->postJson('/api/app/probe-partial', [], [ActiveWorkspace::HEADER => $this->b]), $status, $code)->assertHeader(ActiveWorkspace::HEADER, $this->b);
        $this->assertSame(0, $this->control->table('pipeline_entries')->whereIn('org_id', [$this->a, $this->b])->where('brand_name', 'Half saved')->count());
        $this->in($this->b)->assertOk();
    }

    /** The one route that changes the workspace of open Vue tabs. */
    public function test_selecting_for_a_vue_page_checks_the_membership_before_anything_is_locked(): void
    {
        $foreign = app(Workspaces::class)->create(User::factory()->create()->id, 'Foreign');
        $before = session('active_org_id');
        DB::enableQueryLog();
        $this->assertCode($this->postJson('/api/app/workspace/select', ['org_id' => $foreign]), 403, 'membership_revoked');
        $about = array_filter(DB::getQueryLog(), fn (array $query) => in_array($foreign, $query['bindings'], true));
        DB::disableQueryLog();
        $this->assertCount(1, $about, 'Only the membership read may name the foreign workspace.');

        $this->suspend($this->b);
        $this->assertCode($this->postJson('/api/app/workspace/select', ['org_id' => $this->b]), 403, 'workspace_suspended');
        $this->assertSame($before, session('active_org_id'));
        $this->postJson('/api/app/workspace/select', ['org_id' => $this->a])->assertOk();
        $this->assertSame($this->a, session('active_org_id'));
    }

    /** Reading through the API must not decide which workspace a sign-in is credited to. */
    public function test_a_workspace_request_records_no_sign_in(): void
    {
        $this->withSession([WorkspaceContext::SIGN_IN => ['user' => $this->user->id, 'at' => time()]]);
        $this->in($this->b)->assertOk();
        $this->assertSame(0, $this->control->table('workspace_sign_ins')->whereIn('org_id', [$this->a, $this->b])->count());
        $this->getJson('/pipeline')->assertOk();
        $this->assertSame([$this->a], $this->control->table('workspace_sign_ins')->whereIn('org_id', [$this->a, $this->b])->pluck('org_id')->all());
    }

    private function in(string $workspace): TestResponse
    {
        return $this->getJson('/api/app/pipeline', [ActiveWorkspace::HEADER => $workspace]);
    }

    private function capture(string $workspace, string $name): TestResponse
    {
        return $this->postJson('/api/app/pipeline', ['brand_name' => $name, 'currency' => 'PHP', 'value_minor' => '1'], [ActiveWorkspace::HEADER => $workspace]);
    }

    private function lead(string $workspace, string $name, ?User $user = null): void
    {
        $actor = ($user ?? $this->user)->id;
        app(TenantContext::class)->run($actor, $workspace, fn () => app(Pipeline::class)->create($actor, $workspace, ['brand_name' => $name, 'currency' => 'PHP', 'value_minor' => '1']));
    }

    private function suspend(string $workspace): void
    {
        $this->control->table('platform_suspensions')->insert(['subject' => 'workspace', 'org_id' => $workspace, 'reason' => 'Synthetic review', 'suspended_by' => $this->user->id]);
    }

    private function probeRoute(string $method, string $path, callable $action, array $marks = []): void
    {
        Route::group(['prefix' => ApiPath::PREFIX, ApiPath::ACTION => true, 'middleware' => ['app-api', 'auth', WorkspaceContext::class], ...$marks],
            fn () => Route::match([$method], $path, $action));
    }

    private function assertCode(TestResponse $response, int $status, string $code): TestResponse
    {
        return $response->assertStatus($status)->assertJsonPath('code', $code);
    }
}
