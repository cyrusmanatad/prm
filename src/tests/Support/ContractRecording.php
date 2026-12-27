<?php

namespace Tests\Support;

use App\Http\ApiPath;
use App\Tenancy\ActiveWorkspace;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Assert;
use stdClass;

/**
 * Turns answers of the API into contract fixtures: `contracts/fixtures/<endpoint>/<scenario>.json`.
 *
 * Complete list of what is changed in an answer:
 *  1. Every UUID becomes 00000000-0000-4000-8000-<n>, numbered by first appearance in the fixture. The same UUID always
 *     gets the same number within a fixture, so references between records stay visible.
 *  2. The account number `user.id` becomes 1.
 *  3. Object keys are sorted. The order of a list is never changed.
 * Times are seeded by the recorder instead of replaced, and any other time is an error: replacing would hide it.
 */
final class ContractRecording
{
    /** Response headers the client reads or relies on. */
    private const HEADERS = ['Cache-Control', 'Content-Type', 'Referrer-Policy', 'Retry-After', ActiveWorkspace::HEADER, 'X-Request-Id'];

    private const UUID = '/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i';

    private const TIME = '/\d{4}-\d\d-\d\d[T ]\d\d:\d\d/';

    private const SEEDED_TIME = '/^(2026-01-\d\d|2026-02-01|2099-01-01)[T ]/';

    /** Addresses, file paths, tokens, digests and cookies have no place in a fixture. */
    private const REFUSED = '~localhost|127\.0\.0\.1|https?://|\.php\b|eyJ[\w-]{10}|\b[0-9a-f]{32,}\b|set-cookie|xsrf|_session~i';

    /** @var array<string, string> */
    private array $fixtures = [];

    /** @param  string  $endpoint  Method and address as written in App\Http\ApiRoutes::OPEN */
    public static function folder(string $endpoint): string
    {
        return strtolower(trim(preg_replace('/[^A-Za-z]+/', '-', $endpoint), '-'));
    }

    /** @param  array<string, mixed>  $body  The request body to show; a one-time code is replaced by the caller */
    public function add(string $endpoint, string $scenario, string $path, ?string $workspace, array $body, TestResponse $response, ?int $account): void
    {
        $name = self::folder($endpoint).'/'.$scenario;
        Assert::assertArrayNotHasKey($name, $this->fixtures, "$name is recorded twice.");
        Assert::assertLessThan(500, $response->getStatusCode(), "$name failed on the server.");

        $answer = json_decode($response->getContent(), flags: JSON_THROW_ON_ERROR);
        if (isset($answer->user->id)) {
            Assert::assertSame($account, $answer->user->id, "$name names another account.");
            $answer->user->id = 1;
        }
        $headers = [];
        foreach (self::HEADERS as $header) {
            if ($response->headers->has($header)) {
                $headers[strtolower($header)] = $response->headers->get($header);
            }
        }
        $this->fixtures[$name] = self::stable($name, [
            'request' => ['method' => explode(' ', $endpoint)[0], 'path' => '/'.ApiPath::PREFIX.$path, 'workspace' => $workspace, 'body' => $body ?: null],
            'response' => ['status' => $response->getStatusCode(), 'headers' => $headers, 'body' => $answer],
        ]);
    }

    /** @return list<string> */
    public function folders(): array
    {
        return array_values(array_unique(array_map(dirname(...), array_keys($this->fixtures))));
    }

    public function write(string $directory): void
    {
        foreach ($this->fixtures as $name => $text) {
            $file = $directory.'/'.$name.'.json';
            if (! is_dir(dirname($file))) {
                mkdir(dirname($file), recursive: true);
            }
            file_put_contents($file, $text);
        }
    }

    private static function stable(string $name, array $fixture): string
    {
        $text = json_encode(self::sorted($fixture), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR)."\n";
        $numbers = [];
        $text = preg_replace_callback(self::UUID, function (array $match) use (&$numbers): string {
            $number = $numbers[strtolower($match[0])] ??= count($numbers) + 1;

            return sprintf('00000000-0000-4000-8000-%012d', $number);
        }, $text);

        preg_match_all(self::TIME, $text, $times);
        foreach ($times[0] as $time) {
            Assert::assertMatchesRegularExpression(self::SEEDED_TIME, $time, "$name contains a time that was not seeded.");
        }
        preg_match_all('/[\w.+-]+@[\w.-]+/', $text, $addresses);
        foreach ($addresses[0] as $address) {
            Assert::assertStringEndsWith('@example.test', $address, "$name contains an email address outside example.test.");
        }
        Assert::assertDoesNotMatchRegularExpression(self::REFUSED, $text, "$name contains an address, file path, token or cookie.");

        return $text;
    }

    private static function sorted(mixed $value): mixed
    {
        if (is_array($value) && array_is_list($value)) {
            return array_map(self::sorted(...), $value);
        }
        if (is_array($value) || $value instanceof stdClass) {
            $value = (array) $value;
            ksort($value, SORT_STRING);

            return (object) array_map(self::sorted(...), $value);
        }

        return $value;
    }
}
