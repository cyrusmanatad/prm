<?php

namespace App\Providers;

use App\Queue\SanitizedFailedJobProvider;
use App\Services\MailBudget;
use App\Services\Monitoring;
use App\Session\RevocableSessionHandler;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Mail\Events\MessageSending;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Session;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Session::extend('database', fn ($app) => new RevocableSessionHandler(
            $app['db']->connection(config('session.connection')), config('session.table'), config('session.lifetime'), $app));
        // M6-03: slow statements from web, worker and scheduler processes are counted for the monitor.
        DB::listen(function (QueryExecuted $query) {
            if (config('monitoring.database.enabled') && $query->time >= config('monitoring.database.slow_ms')) {
                app(Monitoring::class)->countSlowQuery($query->connectionName, $query->time);
            }
        });
        Event::listen(MessageSending::class, fn (MessageSending $event) => app(MailBudget::class)->sending($event));
        $this->app->extend('queue.failer', fn ($provider, $app) => config('queue.failed.driver') === 'database-uuids'
            ? new SanitizedFailedJobProvider($app['db'], config('queue.failed.database'), config('queue.failed.table'))
            : $provider);
    }
}
