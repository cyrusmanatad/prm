<?php

// Isolated acceptance process: one signed-in account sends POST /api/app/workspace/enter.
use App\Models\User;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$kernel = $app->make(Kernel::class);
$kernel->bootstrap();
if (! $app->environment('testing') || PHP_SAPI !== 'cli') {
    throw new RuntimeException('Acceptance probes require testing CLI.');
}
config(['session.driver' => 'array']);
$request = Request::create('/api/app/workspace/enter', 'POST');
$app->instance('request', $request);
Auth::guard('web')->setUser(User::findOrFail((int) $argv[1]));
echo json_encode(['pid' => DB::selectOne('SELECT pg_backend_pid() AS pid')->pid], JSON_THROW_ON_ERROR)."\n";
flush();
$response = $kernel->handle($request);
echo json_encode(['status' => $response->getStatusCode(), 'body' => json_decode((string) $response->getContent(), true)], JSON_THROW_ON_ERROR)."\n";
