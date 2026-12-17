<?php

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;

class SessionRotationUsageTest extends TestCase
{
    /** Anywhere else, a signed-in session must change its ID through SessionRotation, or it is refused when saved. */
    private const ALLOWED = ['Session/SessionRotation.php', 'Http/Controllers/Auth/SessionController.php', 'Http/Controllers/Auth/RegisteredUserController.php'];

    public function test_only_sign_in_and_the_rotation_helper_regenerate_sessions(): void
    {
        $root = dirname(__DIR__, 2).'/app/';
        $found = [];
        foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, RecursiveDirectoryIterator::SKIP_DOTS)) as $file) {
            if ($file->getExtension() === 'php' && preg_match('/->(?:regenerate|migrate)\(/', (string) file_get_contents($file->getPathname()))) {
                $found[] = substr($file->getPathname(), strlen($root));
            }
        }
        sort($found);
        $allowed = self::ALLOWED;
        sort($allowed);
        $this->assertSame($allowed, $found);
    }
}
