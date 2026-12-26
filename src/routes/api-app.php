<?php

use App\Http\Controllers\PipelineController;
use App\Http\Controllers\SessionContextController;
use App\Http\Middleware\WorkspaceContext;
use Illuminate\Support\Facades\Route;

/*
 * Routes that exist on the API surface only. bootstrap/app.php loads them after routes/web.php inside the `/api/app`
 * group. A route answers only when App\Http\ApiRoutes lists it.
 */
Route::middleware('auth')->group(function (): void {
    // Answers before the email, authenticator and closure steps are done, and then shows no workspace.
    Route::get('/session/context', [SessionContextController::class, 'show']);
    Route::post('/workspace/enter', [SessionContextController::class, 'enter'])->middleware(['verified', 'throttle:30,1,workspace-enter:']);
    Route::get('/pipeline/{entry}', [PipelineController::class, 'show'])->whereUuid('entry')->middleware(['verified', WorkspaceContext::class]);
});
