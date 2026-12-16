<?php

namespace ChiefTools\SDK;

use GuzzleHttp;
use Livewire\Livewire;
use Dedoc\Scramble\Scramble;
use ChiefTools\SDK\API\Client;
use Sentry\Laravel\Integration;
use Illuminate\Auth\AuthManager;
use Illuminate\Auth\RequestGuard;
use Illuminate\Support\Facades\DB;
use ChiefTools\SDK\Http\Middleware;
use ChiefTools\SDK\Console\Commands;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Route;
use Illuminate\Foundation\Application;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Auth\Events as AuthEvents;
use Illuminate\Mail\Events as MailEvents;
use Illuminate\Support\Facades\Broadcast;
use ChiefTools\SDK\GraphQL\ContextFactory;
use ChiefTools\SDK\Socialite\ChiefProvider;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Auth\Middleware\Authenticate;
use ChiefTools\SDK\GraphQL\ContextSerializer;
use Illuminate\Routing\Route as RoutingRoute;
use Illuminate\Routing\Router as RoutingRouter;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Nuwave\Lighthouse\Events as LighthouseEvents;
use ChiefTools\SDK\Webhook\Outbound\WebhookConfig;
use ChiefTools\SDK\Auth\RemoteTeamAccessTokenGuard;
use ChiefTools\SDK\Auth\RemoteUserAccessTokenGuard;
use ChiefTools\SDK\Mail\ReportingFailoverTransport;
use Laravel\Socialite\Contracts\Factory as Socialite;
use Nuwave\Lighthouse\Support\Contracts\CreatesContext;
use Illuminate\Contracts\Foundation\CachesConfiguration;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use ChiefTools\SDK\Scramble\WebhooksApiDefinitionMatcher;
use Nuwave\Lighthouse\Support\Contracts\SerializesContext;
use Illuminate\Database\Eloquent\MissingAttributeException;
use ChiefTools\SDK\GraphQL\Listeners\BuildExtensionsResponse;
use ChiefTools\SDK\Webhook\Outbound\Console as WebhookCommands;
use ChiefTools\SDK\Webhook\Outbound\Livewire as WebhookLivewire;
use Nuwave\Lighthouse\Subscriptions\SubscriptionServiceProvider;
use Nuwave\Lighthouse\Subscriptions\Contracts\StoresSubscriptions;
use Illuminate\Support\ServiceProvider as IlluminateServiceProvider;
use ChiefTools\SDK\GraphQL\Subscriptions\Storage\RedisStorageManager;
use ChiefTools\SDK\Broadcasting\Channels\LighthouseSubscriptionChannel;
use ChiefTools\SDK\Webhook\Outbound\Http\ApiRoutes as WebhookApiRoutes;
use Nuwave\Lighthouse\Subscriptions\Storage\RedisStorageManager as LighthouseRedisStorageManager;

class ServiceProvider extends IlluminateServiceProvider
{
    public function boot(): void
    {
        $this->loadRoutes();

        $this->configureAuth();

        $this->configureMail();

        $this->configureViews();

        $this->configureEvents();

        $this->configureCookies();

        $this->configureGraphQL();

        $this->configureLivewire();

        $this->configureScramble();

        $this->configureMiddleware();

        $this->configureSocialiteIntegration();

        $this->configureDeveloperProtections();

        if ($this->app->runningInConsole()) {
            $this->loadCommands();

            $this->publishStaticFiles();
        }
    }

    public function register(): void
    {
        $this->loadConfig();

        $this->registerWebhookRoutesMacro();

        $this->registerGlobalTeamRouteMacro();

        $this->registerShellLayoutPreference();

        $this->registerAuth();

        $this->registerGraphQLSubscriptions();

        $this->app->bind(GuzzleHttp\Client::class, static fn () => http());

        $this->app->singleton(Client::class, static fn () => new Client);
    }

    private function loadConfig(): void
    {
        // This is a micro optimization because `mergeConfigFrom` does this check itself
        // but we do it once instead of for every `mergeConfigFrom` call. Since we do
        // quite a few `mergeConfigFrom` calls we do this check once saving cycles.
        if ($this->app instanceof CachesConfiguration && $this->app->configurationIsCached()) {
            return;
        }

        $this->mergeConfigFrom(static::basePath('config/cors.php'), 'cors', force: true);
        $this->mergeConfigFrom(static::basePath('config/chief.php'), 'chief');
        $this->mergeConfigFrom(static::basePath('config/sentry.php'), 'sentry');
        $this->mergeConfigFrom(static::basePath('config/session.php'), 'session', force: true);
        $this->mergeConfigFrom(static::basePath('config/javascript.php'), 'javascript');
        $this->mergeConfigFrom(static::basePath('config/lighthouse.php'), 'lighthouse');
    }

    private function loadRoutes(): void
    {
        if (config('chief.routes.api')) {
            $this->loadRoutesFrom(static::basePath('routes/api.php'));
        }

        if (config('chief.routes.web')) {
            $this->loadRoutesFrom(static::basePath('routes/web.php'));
        }

        if (config('chief.routes.web-api')) {
            $this->loadRoutesFrom(static::basePath('routes/web-api.php'));
        }
    }

    private function loadCommands(): void
    {
        $this->commands([
            Commands\SyncTeams::class,
            Commands\SyncUsers::class,
            Commands\DownloadPricing::class,
            Commands\QueueHealthCheck::class,
            Commands\GraphQL\BroadcastPong::class,
            WebhookCommands\PruneWebhooks::class,
            WebhookCommands\DispatchDueDeliveries::class,
            WebhookCommands\ValidatePayloadDocuments::class,
        ]);

        if (WebhookConfig::enabled()) {
            $this->app->afterResolving(Schedule::class, static function (Schedule $schedule) {
                $schedule->command(WebhookCommands\DispatchDueDeliveries::class)
                         ->everyMinute()
                         ->onOneServer()
                         ->withoutOverlapping()
                         ->runInBackground();

                $schedule->command(WebhookCommands\PruneWebhooks::class)
                         ->dailyAt('03:30')
                         ->onOneServer()
                         ->withoutOverlapping()
                         ->runInBackground();
            });
        }

        if (!empty(config('chief.queue.monitor'))) {
            $this->app->afterResolving(Schedule::class, static function (Schedule $schedule) {
                $schedule->command(Commands\QueueHealthCheck::class)
                         ->everyMinute()
                         ->onOneServer()
                         ->runInBackground();

                if (config('chief.graphql.subscriptions.enabled')) {
                    $schedule->command(Commands\GraphQL\BroadcastPong::class)
                             ->everyMinute()
                             ->onOneServer()
                             ->runInBackground();
                }
            });
        }
    }

    private function registerAuth(): void
    {
        if (app()->configurationIsCached()) {
            return;
        }

        if (!config('chief.auth')) {
            return;
        }

        config([
            'auth.guards.chief' => array_merge([
                'driver' => 'chief_remote_user',
            ], config('auth.guards.chief', [])),

            'auth.guards.chief_team' => array_merge([
                'driver' => 'chief_remote_team',
            ], config('auth.guards.chief_team', [])),
        ]);
    }

    /**
     * Registers the webhooks pages under a prefix in the app's team route group: `webhooks` lists the endpoints,
     * `webhooks.events` the events and `webhooks.endpoint` shows one endpoint. Needs Livewire and Flux.
     */
    private function registerWebhookRoutesMacro(): void
    {
        RoutingRouter::macro('chiefWebhooks', function (string $prefix = 'webhooks'): void {
            /** @var \Illuminate\Routing\Router $this */
            WebhookLivewire\Routes::register($this, $prefix);
        });

        RoutingRouter::macro('chiefWebhooksApi', function (string $scope, string $prefix = 'webhooks'): void {
            /** @var \Illuminate\Routing\Router $this */
            WebhookApiRoutes::register($this, $scope, $prefix);
        });
    }

    /** Lets a route open in the global team view, which combines all teams of the user, registered before the app loads its routes. */
    private function registerGlobalTeamRouteMacro(): void
    {
        RoutingRoute::macro('allowsGlobalTeam', function (): RoutingRoute {
            /** @var \Illuminate\Routing\Route $this */
            $this->action[Chief::GLOBAL_TEAM_ROUTE_ACTION] = true;

            return $this;
        });
    }

    /**
     * Apps that let users choose the shell's layout get a preference for it, on by default when the app's own layout is
     * the sidebar, in the interface category.
     */
    private function registerShellLayoutPreference(): void
    {
        if (config('chief.shell.variant') !== 'modern' || !config('chief.shell.layout_switcher')) {
            return;
        }

        config([
            'chief.preferences.' . Chief::SIDEBAR_LAYOUT_PREFERENCE => config('chief.preferences.' . Chief::SIDEBAR_LAYOUT_PREFERENCE) ?? [
                'Use the sidebar layout',
                'Show the menu in a sidebar on the left of larger screens, which you can collapse to icons, instead of in a bar at the top.',
                'sidebar',
                config('chief.shell.layout') === 'sidebar',
                'ui',
            ],
            'chief.preference_categories.ui'                        => config('chief.preference_categories.ui') ?? ['name' => 'Interface'],
        ]);
    }

    private function configureAuth(): void
    {
        if (!config('chief.auth')) {
            return;
        }

        Auth::resolved(function (AuthManager $auth) {
            $auth->extend('chief_remote_user', function (Application $app, string $name) {
                $guard = new RequestGuard(
                    new RemoteUserAccessTokenGuard($name, $app->make(Client::class), $app->make('cache')),
                    request(),
                );

                $app->refresh('request', $guard, 'setRequest');

                return $guard;
            });

            $auth->extend('chief_remote_team', function (Application $app, string $name) {
                $guard = new RequestGuard(
                    new RemoteTeamAccessTokenGuard($name, $app->make(Client::class), $app->make('cache')),
                    request(),
                );

                $app->refresh('request', $guard, 'setRequest');

                return $guard;
            });
        });

        Authenticate::redirectUsing(function () {
            if (Route::has('auth.login')) {
                return route('auth.login');
            }

            if (Route::has('login')) {
                return route('login');
            }

            return null;
        });
    }

    private function configureMail(): void
    {
        ReportingFailoverTransport::registerTransport();
    }

    private function configureViews(): void
    {
        $this->loadViewsFrom(__DIR__ . '/../views/chief', 'chief');
        $this->loadViewsFrom(__DIR__ . '/../views/tailwind', 'tw');
        $this->loadTranslationsFrom(__DIR__ . '/../lang', 'chief');
    }

    private function configureEvents(): void
    {
        Event::listen(AuthEvents\Login::class, Listeners\Auth\Login::class);
        Event::listen(AuthEvents\Logout::class, Listeners\Auth\Logout::class);
        Event::listen(AuthEvents\Authenticated::class, Listeners\Auth\Authenticated::class);
        Event::listen(MailEvents\MessageSending::class, Listeners\Mail\PreventAutoResponders::class);
    }

    private function configureCookies(): void
    {
        EncryptCookies::except([
            config('chief.id') . '_auth',
            config('chief.shell.theme_cookie', 'chief_shell_theme'),
        ]);
    }

    private function configureGraphQL(): void
    {
        $this->app->singleton(CreatesContext::class, ContextFactory::class);
        $this->app->bind(SerializesContext::class, ContextSerializer::class);

        if (config('chief.graphql.subscriptions.enabled')) {
            Broadcast::channel('lighthouse-{id}-{time}', LighthouseSubscriptionChannel::class);

            Event::listen(LighthouseEvents\BuildExtensionsResponse::class, BuildExtensionsResponse::class);
        }
    }

    private function configureMiddleware(): void
    {
        $router = $this->app['router'];

        // The global team view and the team selection have no team to bind, their hint stays a string the team URL context handles
        $router->bind('team_hint', static function (string $value): mixed {
            if ($value === Chief::GLOBAL_TEAM_HINT && Chief::globalTeamEnabled()) {
                return $value;
            }

            if ($value === Chief::SELECT_TEAM_HINT && config('chief.teams')) {
                return $value;
            }

            $teamModel = Chief::teamModel();

            return (new $teamModel)->resolveRouteBinding($value) ?? throw (new ModelNotFoundException)->setModel($teamModel, [$value]);
        });
        $router->aliasMiddleware('team', Middleware\TeamUrlContext::class);
        $router->aliasMiddleware('scope', Middleware\EnsureTokenHasScope::class);
        $router->aliasMiddleware('audience', Middleware\EnsureTokenHasAudience::class);
        $router->aliasMiddleware('auth.auto', Middleware\AutoAuthenticate::class);
        $router->aliasMiddleware('request.secure', Middleware\ForceSecure::class);
    }

    private function configureLivewire(): void
    {
        if (!class_exists(Livewire::class)) {
            return;
        }

        // Livewire matches persistent middleware by exact class name, so its component updates would otherwise skip our authenticate middleware and resolve route bindings for guests
        // The team context runs again for the page of the component as well, the update endpoint has no team slug and would fall back to the team in the session
        Livewire::addPersistentMiddleware([Middleware\Authenticate::class, Middleware\TeamUrlContext::class]);

        if (WebhookConfig::enabled()) {
            Livewire::component('chief-webhooks.delivery-details', WebhookLivewire\DeliveryDetails::class);
            Livewire::component('chief-webhooks.event-details', WebhookLivewire\EventDetails::class);
        }
    }

    /** Lets Scramble infer the SDK's webhooks API from its source, which it skips for every class in `vendor`. */
    private function configureScramble(): void
    {
        if (!class_exists(Scramble::class)) {
            return;
        }

        // Scramble configures its own classes the same way, the configuration class is marked internal regardless
        Scramble::infer()->configure()->buildDefinitionsUsingAstFor([new WebhooksApiDefinitionMatcher]); // @phpstan-ignore method.internalClass
    }

    private function publishStaticFiles(): void
    {
        $this->publishes([
            static::basePath('config/chief.php') => config_path('chief.php'),
        ], 'chief-config');

        $this->publishes([
            static::basePath('database/migrations') => database_path('migrations'),
        ], 'chief-migrations');

        $this->publishes([
            static::basePath('database/migrations/webhooks') => database_path('migrations'),
        ], 'chief-webhooks-migrations');

        if (Chief::runsMigrations()) {
            $this->loadMigrationsFrom(array_filter([
                static::basePath('database/migrations'),
                // Only apps that send webhooks get their tables
                WebhookConfig::enabled() ? static::basePath('database/migrations/webhooks') : null,
            ]));
        }
    }

    private function registerGraphQLSubscriptions(): void
    {
        if (!config('chief.graphql.subscriptions.enabled')) {
            return;
        }

        $this->app->booting(
            static function (Application $app) {
                $app->register(SubscriptionServiceProvider::class);

                $app->extend(StoresSubscriptions::class, function (StoresSubscriptions $storage) {
                    // Replace the Lighthouse storage manager with our own implementation
                    if ($storage instanceof LighthouseRedisStorageManager) {
                        return app(RedisStorageManager::class);
                    }

                    return $storage;
                });
            },
        );
    }

    private function configureSocialiteIntegration(): void
    {
        if (!config('chief.auth')) {
            return;
        }

        if (!$this->app->bound(Socialite::class)) {
            return;
        }

        /** @var \Laravel\Socialite\SocialiteManager $socialite */
        /** @noinspection PhpUnhandledExceptionInspection */
        $socialite = $this->app->make(Socialite::class);

        $socialite->extend('chief', function () use ($socialite) {
            return $socialite->buildProvider(ChiefProvider::class, config('services.chief'));
        });
    }

    private function configureDeveloperProtections(): void
    {
        DB::prohibitDestructiveCommands(app()->isProduction());

        Model::preventLazyLoading();
        Model::preventAccessingMissingAttributes();

        // In production we just report the violations instead of crashing the application since it's mostly performance issue not always a security issue
        if (app()->isProduction()) {
            Model::handleLazyLoadingViolationUsing(
                Integration::lazyLoadingViolationReporter(),
            );

            Model::handleMissingAttributeViolationUsing(
                static fn (Model $model, string $key) => report(new MissingAttributeException($model, $key)),
            );
        }

        // Except for this one, we don't want to mass assign anything in production either
        Model::preventSilentlyDiscardingAttributes();
    }

    protected function mergeConfigFrom($path, $key, $force = false): void
    {
        if (!($this->app instanceof CachesConfiguration && $this->app->configurationIsCached())) {
            $config = $this->app->make('config');

            $config->set($key, $force ? array_merge(
                $config->get($key, []), require $path,
            ) : array_merge(
                require $path, $config->get($key, []),
            ));
        }
    }

    public static function basePath(string $path): string
    {
        return __DIR__ . '/../' . ltrim($path, '/');
    }
}
