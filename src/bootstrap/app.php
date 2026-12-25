<?php

use App\Exceptions\MailBudgetExceeded;
use App\Exceptions\ReportSanitizedException;
use App\Http\ApiPath;
use App\Http\ErrorCode;
use App\Http\Middleware\ApiSurface;
use App\Http\Middleware\EnforceAccountAccess;
use App\Http\Middleware\EnforceOwnerMfa;
use App\Http\Middleware\EnforcePrivacyClosure;
use App\Http\Middleware\EnsureVerified;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\KeepWebSession;
use App\Http\Middleware\RefuseApiPrefixVariants;
use App\Http\Middleware\RequestTelemetry;
use App\Http\Middleware\UploadRestrictions;
use App\Http\Middleware\WorkspaceContext;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;
use Illuminate\View\Middleware\ShareErrorsFromSession;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        // The same route definitions a second time, for the React application (D51, R3). ApiRoutes decides which answer.
        then: function (): void {
            Route::group(['prefix' => ApiPath::PREFIX, 'as' => 'api.', 'middleware' => [ApiSurface::class, 'app-api'], ApiPath::ACTION => true], function (): void {
                require __DIR__.'/../routes/web.php';
                require __DIR__.'/../routes/api-app.php';
                Route::any('/{unmatched?}', [ApiSurface::class, 'notFound'])->where('unmatched', '.*')->fallback();
            });
            // The name prefix alone would name every unnamed route `api.`, which route:cache refuses as a duplicate.
            foreach (Route::getRoutes()->getRoutes() as $route) {
                if ($route->getName() === 'api.') {
                    unset($route->action['as']);
                }
            }
        },
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->prepend(RefuseApiPrefixVariants::class);
        $middleware->append(RequestTelemetry::class);
        $middleware->web(append: [UploadRestrictions::class, HandleInertiaRequests::class, EnforceAccountAccess::class, EnforcePrivacyClosure::class, EnforceOwnerMfa::class]);
        // Derived from the web group, so a check added there also protects the API surface.
        $middleware->group('app-api', array_merge(...array_map(fn (string $name) => match ($name) {
            HandleInertiaRequests::class, ShareErrorsFromSession::class => [],
            StartSession::class => [$name, KeepWebSession::class],
            default => [$name],
        }, $middleware->getMiddlewareGroups()['web'])));
        $middleware->alias(['verified' => EnsureVerified::class]);
        $middleware->redirectGuestsTo('/login');
        $middleware->redirectUsersTo(fn (Request $request) => $request->user()->hasVerifiedEmail() ? '/workspaces' : '/verify-email');
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->dontReport([MailBudgetExceeded::class]);
        $exceptions->report(function (PDOException $exception) {
            if (($exception->errorInfo[0] ?? null) === 'P0004') {
                return false;
            }
        });
        $exceptions->report(fn (Throwable $exception) => app(ReportSanitizedException::class)($exception));
        $exceptions->render(fn (MailBudgetExceeded $exception, Request $request) => $request->expectsJson() && ! $request->header('X-Inertia')
            ? response()->json(['message' => $exception->getMessage()], 503)->header('Retry-After', '3600')
            : response('', 503)->header('Retry-After', '3600'));
        $exceptions->render(function (PDOException $exception, Request $request) {
            if (($exception->errorInfo[0] ?? null) !== 'P0004') {
                return null;
            }
            $message = 'Workspace access is inactive or its record quota has been reached. Existing records remain available. Contact your administrator.';

            if (ApiPath::is($request, 'lead', 'onboarding/*')) {
                $message = 'This form is temporarily paused. Please contact the person who shared it.';
            }

            return $request->expectsJson() && ! $request->header('X-Inertia')
                ? response()->json(['message' => $message, 'errors' => ['quota' => [$message]]], 422)
                : back()->withErrors(['quota' => $message]);
        });
        $exceptions->dontFlash(['current_password', 'password', 'password_confirmation', 'token', 'code', 'recovery_code', 'value']);
        $exceptions->respond(function (Response $response, Throwable $exception, Request $request) {
            if (ApiPath::matched($request)) {
                return $response instanceof JsonResponse ? ErrorCode::for($exception, $response->getStatusCode())->attach($response) : $response;
            }
            $messages = [
                403 => 'This page is not available to your account.',
                404 => 'We could not find this page.',
                409 => 'Choose an available workspace to continue.',
                419 => 'Your session expired. Sign in again to continue.',
                429 => 'Too many attempts. Wait a minute and try again.',
                500 => 'Something went wrong. Please try again.',
                503 => 'WeavDash is temporarily unavailable. Please try again later.',
            ];
            if (ApiPath::is($request, 'onboarding/*')) {
                $messages[403] = 'This form is paused or its access has changed. Please contact the person who shared it.';
                $messages[409] = 'This form changed or is no longer editable. Reload it to see its latest status.';
            }
            if (ApiPath::is($request, 'partner-invitations*')) {
                $messages[409] = 'Invitation unavailable. Check your role and outstanding invitations.';
            }
            if (ApiPath::is($request, 'lead')) {
                $messages[409] = 'This submission changed. Reload the form before trying again.';
            }
            $status = $response->getStatusCode();
            // A suspended workspace tells its members why they cannot open it, without giving the reason.
            if ($status === 403 && $exception->getMessage() === WorkspaceContext::SUSPENDED) {
                $messages[403] = WorkspaceContext::SUSPENDED;
            }
            if ((! $request->expectsJson() || $request->header('X-Inertia')) && isset($messages[$status])) {
                // Administration denials stay generic: no module names or records are enumerated.
                return Inertia::render($status === 403 && ApiPath::is($request, 'admin', 'admin/*') ? 'PlatformDenied' : 'Error', ['statusCode' => $status, 'message' => $messages[$status]])
                    ->toResponse($request)->setStatusCode($status)
                    ->withHeaders(array_filter([
                        'Cache-Control' => 'no-store, private',
                        'Retry-After' => $response->headers->get('Retry-After'),
                    ]));
            }

            return $response;
        });
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
