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
}
