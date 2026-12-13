<?php

// CLI-only expiry rehearsal for this test's synthetic identity; never an HTTP endpoint.
use App\Models\User;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
$email = $argv[1] ?? '';
if (PHP_SAPI !== 'cli' || ! $app->environment(['local', 'testing']) || ! preg_match('/^m1-browser-join-existing-[a-z0-9-]+@example\.test$/', $email)) {
    throw new RuntimeException('Synthetic local join identity required.');
}
$user = User::where('email', $email)->firstOrFail();
// Session payloads are encrypted at rest unless the environment opts out.
$encrypted = (bool) config('session.encrypt');
foreach (DB::table('sessions')->where('user_id', $user->id)->get() as $session) {
    $raw = base64_decode($session->payload);
    $data = json_decode($encrypted ? decrypt($raw) : $raw, true, flags: JSON_THROW_ON_ERROR);
    if (isset($data['partnership_join'])) {
        $data['partnership_join']['expires'] = time() - 1;
        $json = json_encode($data, JSON_THROW_ON_ERROR);
        DB::table('sessions')->where('id', $session->id)->update(['payload' => base64_encode($encrypted ? encrypt($json) : $json)]);
    }
}
echo "Expired synthetic join context.\n";
