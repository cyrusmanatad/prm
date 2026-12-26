<?php

namespace Tests\Feature;

use App\Exceptions\CodedHttpException;
use App\Exceptions\CodedValidationException;
use App\Exceptions\MailBudgetExceeded;
use App\Http\ErrorCode;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\ValidationException;
use PDOException;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;
use Throwable;

class ErrorCodeTest extends TestCase
{
    /** @return array<string, array{callable(): Throwable, int, string}> */
    public static function failures(): array
    {
        $quota = function () {
            $exception = new PDOException('quota');
            $exception->errorInfo = ['P0004', 7, 'quota'];

            return $exception;
        };

        return [
            'named at the source' => [fn () => new CodedHttpException(403, ErrorCode::WorkspaceSuspended, 'x'), 403, 'workspace_suspended'],
            'stale version' => [fn () => CodedValidationException::conflict('version', 'x'), 409, 'version_conflict'],
            'other conflict' => [fn () => CodedValidationException::conflict('entry', 'x', ErrorCode::Conflict), 409, 'conflict'],
            'quota or inactive plan' => [$quota, 422, 'quota_exceeded'],
            'mail limit' => [fn () => new MailBudgetExceeded, 503, 'mail_paused'],
            '401' => [fn () => new RuntimeException, 401, 'unauthenticated'],
            '403' => [fn () => new RuntimeException, 403, 'forbidden'],
            '404' => [fn () => new RuntimeException, 404, 'not_found'],
            '405' => [fn () => new RuntimeException, 405, 'not_found'],
            '409' => [fn () => new RuntimeException, 409, 'conflict'],
            '419' => [fn () => new RuntimeException, 419, 'csrf_expired'],
            '422' => [fn () => new RuntimeException, 422, 'validation_failed'],
            '429' => [fn () => new RuntimeException, 429, 'rate_limited'],
            '503' => [fn () => new RuntimeException, 503, 'unavailable'],
            '500' => [fn () => new RuntimeException, 500, 'server_error'],
            // Codes never come from message text.
            'a familiar message' => [fn () => new HttpException(403, 'Workspace access is no longer available.'), 403, 'forbidden'],
        ];
    }

    #[DataProvider('failures')]
    public function test_each_failure_has_its_code(callable $exception, int $status, string $code): void
    {
        $this->assertSame($code, ErrorCode::for($exception(), $status)->value);
    }

    public function test_a_coded_conflict_answers_like_the_conflicts_it_replaces(): void
    {
        $before = ValidationException::withMessages(['version' => 'Changed.'])->status(409);
        $after = CodedValidationException::conflict('version', 'Changed.');

        $this->assertSame([$before->status, $before->errors(), $before->getMessage()], [$after->status, $after->errors(), $after->getMessage()]);
    }

    public function test_the_code_is_sent_on_the_api_surface_only(): void
    {
        $fail = fn () => throw CodedValidationException::conflict('version', 'Changed.');
        Route::get('/probe', $fail);
        Route::group(['prefix' => 'api/app', 'api_surface' => true], fn () => Route::get('/probe', $fail));

        $web = $this->getJson('/probe')->assertStatus(409)->json();
        $api = $this->getJson('/api/app/probe')->assertStatus(409)->json();

        $this->assertSame(['message' => 'Changed.', 'errors' => ['version' => ['Changed.']]], $web);
        $this->assertSame([...$web, 'code' => 'version_conflict'], $api);
    }

    public function test_an_unverified_account_gets_its_own_code_and_the_web_keeps_its_answers(): void
    {
        // Debug mode, which some environment files set, adds the trace to the web answer.
        config(['app.debug' => false]);
        $user = new User(['name' => 'A', 'email' => 'a@example.test']);
        $user->id = 1;
        Route::middleware('verified')->get('/probe', fn () => ['open' => true]);
        Route::group(['prefix' => 'api/app', 'api_surface' => true, 'middleware' => 'verified'], fn () => Route::get('/probe', fn () => ['open' => true]));

        $this->actingAs($user)->getJson('/api/app/probe')->assertForbidden()->assertJsonPath('code', 'email_unverified');
        $this->getJson('/probe')->assertForbidden()->assertExactJson(['message' => 'Your email address is not verified.']);
        $this->get('/probe')->assertRedirect('/verify-email');
        $user->email_verified_at = now();
        $this->getJson('/api/app/probe')->assertOk();
    }

    public function test_a_middleware_refusal_carries_its_code_on_the_api_surface_only(): void
    {
        $respond = fn (Request $request) => ErrorCode::OwnerMfaRequired->response($request, 'Verify.', 403);
        Route::get('/probe', $respond);
        Route::group(['prefix' => 'api/app', 'api_surface' => true], fn () => Route::get('/probe', $respond));

        $this->getJson('/probe')->assertForbidden()->assertExactJson(['message' => 'Verify.']);
        $this->getJson('/api/app/probe')->assertForbidden()->assertExactJson(['message' => 'Verify.', 'code' => 'owner_mfa_required']);
    }
}
