<?php

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;

/** The same routes answer on two surfaces, so code that reads the address must not see the API prefix. */
class SurfaceUsageTest extends TestCase
{
    /** Each entry is a file and the only text its line may contain. */
    private const PATH_CHECKS = [
        'app/Http/ApiPath.php' => '',
        'app/Http/Middleware/RequestTelemetry.php' => "is('up')",
        'bootstrap/app.php' => "is('api/*')",
    ];

    public function test_paths_are_read_only_through_the_shared_helper(): void
    {
        $offenders = [];
        foreach (self::lines() as [$file, $number, $line]) {
            if (preg_match('/(\$request|request\(\)|Request::)(->)?(is|segments?|path|decodedPath|routeIs|getPathInfo)\(/', $line)
                && ! (isset(self::PATH_CHECKS[$file]) && str_contains($line, self::PATH_CHECKS[$file]))) {
                $offenders[] = "$file:$number";
            }
        }
        $this->assertSame([], $offenders, 'Use App\Http\ApiPath instead of reading the request path.');
    }

    /** Everything else asks App\Tenancy\ActiveWorkspace, so one place decides which workspace a request is for. */
    public function test_the_selected_workspace_is_read_only_through_its_accessor(): void
    {
        $writers = array_map(fn (string $name) => "app/Http/Controllers/{$name}Controller.php", ['Workspace', 'Portal', 'PartnerJoin']);
        $offenders = [];
        foreach (self::lines() as [$file, $number, $line]) {
            if (! str_contains($line, 'active_org_id') || $file === 'app/Tenancy/ActiveWorkspace.php') {
                continue;
            }
            $rest = preg_replace("/->(put|forget)\('active_org_id'/", '', $line);
            if (! in_array($file, $writers, true) || str_contains($rest, 'active_org_id')) {
                $offenders[] = "$file:$number";
            }
        }
        $this->assertSame([], $offenders, 'Use App\Tenancy\ActiveWorkspace instead of reading the session.');
    }

    /** @return iterable<array{string, int, string}> */
    private static function lines(): iterable
    {
        $root = dirname(__DIR__, 2);
        foreach (['app', 'bootstrap'] as $directory) {
            foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator("$root/$directory")) as $file) {
                $path = str_replace('\\', '/', substr($file->getPathname(), strlen($root) + 1));
                if ($file->isFile() && $file->getExtension() === 'php' && ! str_starts_with($path, 'bootstrap/cache/')) {
                    foreach (file($file->getPathname()) as $index => $line) {
                        yield [$path, $index + 1, $line];
                    }
                }
            }
        }
    }
}
