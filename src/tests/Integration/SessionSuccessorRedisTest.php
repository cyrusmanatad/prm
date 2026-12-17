<?php

namespace Tests\Integration;

use App\Models\User;
use App\Services\Monitoring;
use App\Session\RevocableSessionHandler;
use App\Session\SessionRotation;
use Illuminate\Http\Request;
use Illuminate\Session\Store;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Str;
use RedisException;
use Tests\TestCase;

/** Requires disposable PostgreSQL and Redis: pauses every Redis write for a few seconds. */
class SessionSuccessorRedisTest extends TestCase
{
    public function test_a_stalled_redis_releases_the_session_row_quickly_and_changes_nothing(): void
    {
        config(['cache.default' => 'redis']);
        $user = User::factory()->create();
        $id = Str::random(40);
        DB::table('sessions')->insert(['id' => $id, 'user_id' => $user->id, 'payload' => base64_encode('a:0:{}'), 'last_activity' => time()]);
        $handler = new RevocableSessionHandler(DB::connection(), 'sessions', 120, $this->app);
        $handler->read($id);
        $request = Request::create('/');
        $request->setLaravelSession(new Store('probe', $handler, $id));
        $request->setUserResolver(fn () => $user);
        $redis = Redis::connection('default')->client();

        try {
            // Longer than the bound, so a rename that waited for Redis would take the whole pause.
            $redis->rawCommand('CLIENT', 'PAUSE', '5000', 'WRITE');
            $started = hrtime(true);
            try {
                SessionRotation::rotate($request);
                $this->fail('The replacement was recorded while Redis accepted no writes.');
            } catch (RedisException) {
                $elapsed = (hrtime(true) - $started) / 1e9;
            } finally {
                $redis->rawCommand('CLIENT', 'UNPAUSE');
            }
            $this->assertLessThan(3.5, $elapsed);
            // The rename rolled back: the session keeps its ID and its row is free for revocation.
            $this->assertSame([$id], DB::table('sessions')->where('user_id', $user->id)->lockForUpdate()->pluck('id')->all());

            // Once Redis answers again the replacement works, and sign-out with the old ID finds its successor.
            SessionRotation::rotate($request);
            $this->assertNotSame($id, $request->session()->getId());
            SessionRotation::endSuccessors($request->session(), $id);
            $this->assertSame(0, DB::table('sessions')->where('user_id', $user->id)->count());
        } finally {
            DB::table('sessions')->where('user_id', $user->id)->delete();
        }
    }

    public function test_telemetry_gives_up_quickly_when_redis_accepts_no_writes(): void
    {
        $redis = Redis::connection('default')->client();
        try {
            $redis->rawCommand('CLIENT', 'PAUSE', '5000', 'WRITE');
            $started = hrtime(true);
            // Counted from inside any transaction, including a rename holding a session row: it must not wait for Redis.
            app(Monitoring::class)->countSlowQuery('pgsql', 1500);
            $elapsed = (hrtime(true) - $started) / 1e9;
        } finally {
            $redis->rawCommand('CLIENT', 'UNPAUSE');
        }
        $this->assertLessThan(1.5, $elapsed);
    }
}
