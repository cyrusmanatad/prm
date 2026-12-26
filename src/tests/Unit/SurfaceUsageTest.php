<?php

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;

/** The same routes answer on two surfaces, so code that reads the address must not see the API prefix. */
class SurfaceUsageTest extends TestCase
{
    /** Reads of the address that stay, by file. The two return addresses are stored for the web surface only. */
    private const ADDRESS_READS = [
        // The registered route, not the address.
        'app/Http/ApiRoutes.php' => ['->uri('],
        'app/Http/Middleware/EnforceOwnerMfa.php' => ['->getRequestUri('],
        // Refuses other spellings of the prefix before routing.
        'app/Http/Middleware/RefuseApiPrefixVariants.php' => ['->getPathInfo('],
        // The route pattern in a log line, not the address.
        'app/Http/Middleware/RequestTelemetry.php' => ["->is('up'", '->uri('],
        'app/Services/PlatformAdministration.php' => ['->getRequestUri('],
        'bootstrap/app.php' => ["->is('api/*'"],
    ];

    public function test_paths_are_read_only_through_the_shared_helper(): void
    {
        $found = [];
        foreach (self::files() as $file => $source) {
            if ($file !== 'app/Http/ApiPath.php' && $reads = self::addressReads($source)) {
                $found[$file] = $reads;
            }
        }
        ksort($found);
        $this->assertSame(self::ADDRESS_READS, $found, 'Use App\Http\ApiPath instead of reading the request path.');
    }

    /** The search itself: other names for the request, null-safe calls and chains over several lines count too. */
    public function test_the_search_finds_the_usual_ways_to_read_a_path(): void
    {
        foreach (['$request->is($x)', '$request?->is($x)', "\$request\n    ->is(\$x)", '$this->request->path()', "app('request')->is(\$x)", '$r->segment(1)',
            'request()->routeIs($x)', 'Request::is($x)', 'Route::is($x)', '$request->fullUrlIs($x)', '$request->url()', '$r->path()', 'request()->path()', '$request->server("REQUEST_URI")', 'url()->current()', '$request->route()->uri()'] as $code) {
            $this->assertNotSame([], self::addressReads($code), $code);
        }
        foreach (['ApiPath::is($request, $x)', 'Str::is($x, $y)', '$user->isOwner()', '$disk->path($x)', '$this->path($x)'] as $code) {
            $this->assertSame([], self::addressReads($code), $code);
        }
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

    /** @return list<string> */
    private static function addressReads(string $source): array
    {
        $source = preg_replace(['/\s*\?->\s*/', '/\s*->\s*/'], '->', $source);
        preg_match_all("/->(?:is|decodedPath|segments?|routeIs|named|uri|fullUrl|fullUrlIs|current|getPathInfo|getRequestUri)\((?:'[^']*')?|(?:\\$|>)(?:r|req|request)->(?:path|url)\(|request(?:\('request'\)|\(\))->(?:path|url)\(|\b(?:Request|Route|URL)::(?:is|path|current|segments?|routeIs|currentRouteNamed)\(|REQUEST_URI/", $source, $matches);

        return $matches[0];
    }

    /** @return iterable<array{string, int, string}> */
    private static function lines(): iterable
    {
        foreach (self::files() as $file => $source) {
            foreach (explode("\n", $source) as $index => $line) {
                yield [$file, $index + 1, $line];
            }
        }
    }

    /** @return iterable<string, string> */
    private static function files(): iterable
    {
        $root = dirname(__DIR__, 2);
        foreach (['app', 'bootstrap', 'routes'] as $directory) {
            foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator("$root/$directory")) as $file) {
                $path = str_replace('\\', '/', substr($file->getPathname(), strlen($root) + 1));
                if ($file->isFile() && $file->getExtension() === 'php' && ! str_starts_with($path, 'bootstrap/cache/')) {
                    yield $path => (string) file_get_contents($file->getPathname());
                }
            }
        }
    }
}
