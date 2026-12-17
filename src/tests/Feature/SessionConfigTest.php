<?php

namespace Tests\Feature;

use Tests\TestCase;

class SessionConfigTest extends TestCase
{
    public function test_session_payloads_are_encrypted_unless_the_environment_opts_out(): void
    {
        $saved = [getenv('SESSION_ENCRYPT'), $_ENV['SESSION_ENCRYPT'] ?? null, $_SERVER['SESSION_ENCRYPT'] ?? null];
        putenv('SESSION_ENCRYPT');
        unset($_ENV['SESSION_ENCRYPT'], $_SERVER['SESSION_ENCRYPT']);

        try {
            $this->assertTrue((require base_path('config/session.php'))['encrypt']);
        } finally {
            if ($saved[0] !== false) {
                putenv('SESSION_ENCRYPT='.$saved[0]);
            }
            if ($saved[1] !== null) {
                $_ENV['SESSION_ENCRYPT'] = $saved[1];
            }
            if ($saved[2] !== null) {
                $_SERVER['SESSION_ENCRYPT'] = $saved[2];
            }
        }
    }

    public function test_session_replacements_are_recorded_on_a_redis_connection_with_short_timeouts(): void
    {
        $store = config('cache.stores.session-successors');
        $this->assertSame('redis', $store['driver']);
        $connection = config('database.redis.'.$store['connection']);
        $cache = config('database.redis.cache');
        // The same server and database as the cache, so every app container finds the record. Values stay unprinted.
        foreach (['url', 'host', 'port', 'database', 'username', 'password'] as $key) {
            $this->assertTrue(($cache[$key] ?? null) === ($connection[$key] ?? null), $key.' differs from the cache connection');
        }
        // A rename holds the session row while it records: a stalled Redis must release it within a few seconds.
        foreach (['timeout', 'read_timeout'] as $key) {
            $this->assertGreaterThan(0, $connection[$key]);
            $this->assertLessThanOrEqual(1, $connection[$key]);
        }
        $this->assertLessThanOrEqual(1, $connection['max_retries']);
        $this->assertLessThanOrEqual(200, $connection['backoff_cap']);
        // Other Redis users keep their own settings.
        foreach (['default', 'cache'] as $name) {
            $this->assertArrayNotHasKey('read_timeout', config('database.redis.'.$name));
        }
    }

    public function test_telemetry_is_written_on_a_redis_connection_with_short_timeouts(): void
    {
        // Slow-query telemetry can run inside a transaction that holds a lock, such as a session rename.
        $connection = config('database.redis.monitoring');
        $default = config('database.redis.default');
        // The same server and database as the readers of the counters. Values stay unprinted.
        foreach (['url', 'host', 'port', 'database', 'username', 'password'] as $key) {
            $this->assertTrue(($default[$key] ?? null) === ($connection[$key] ?? null), $key.' differs from the default connection');
        }
        foreach (['timeout', 'read_timeout'] as $key) {
            $this->assertGreaterThan(0, $connection[$key]);
            $this->assertLessThanOrEqual(0.5, $connection[$key]);
        }
        $this->assertSame(0, $connection['max_retries']);
    }
}
