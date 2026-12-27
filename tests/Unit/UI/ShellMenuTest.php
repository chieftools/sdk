<?php

use Tests\TestCase;
use ChiefTools\SDK\Entities\Team;
use ChiefTools\SDK\Entities\User;
use Illuminate\Support\Facades\Blade;
use Illuminate\Support\Facades\Route;

uses(TestCase::class);

beforeEach(function () {
    request()->cookies->remove('chief_shell_theme');
});

test('the legacy shell remains the default menu renderer', function () {
    $html = view('chief::partial.menu', [
        'logoRedirect' => '/',
        'menuItems'    => [
            [
                'href'   => '/dashboard',
                'icon'   => 'fad fa-dashboard',
                'text'   => 'Dashboard',
                'active' => true,
            ],
        ],
    ])->render();

    expect($html)
        ->toContain('main-menu-items')
        ->toContain('Dashboard')
        ->not->toContain('data-chief-shell');
});

test('the modern shell renders configured menu and app switcher data', function () {
    if (!Route::has('chief.shell.commands.search')) {
        Route::get('chief/ui/commands/search', static fn (): array => [])->name('chief.shell.commands.search');
    }

    config([
        'chief.id'                              => 'domainchief',
        'chief.shell.variant'                   => 'modern',
        'chief.shell.command_palette_providers' => ['domainchief.domains'],
        'chief.brand.icon'                      => 'fa-globe',
        'chief.brand.color'                     => '#3498db',
    ]);

    auth()->setUser(new User([
        'name'  => 'Alex',
        'email' => 'alex@example.com',
    ]));
    request()->attributes->set('team_hint', (new Team)->forceFill([
        'name' => 'Current team',
        'slug' => 'current',
    ]));

    $html = view('chief::partial.menu', [
        'logoRedirect'  => '/',
        'shellTool'     => [
            'name'         => 'Domain Chief',
            'logoColorUrl' => '/icons/domainchief.svg',
        ],
        'menuItems'     => [
            [
                'href'   => '/dashboard',
                'icon'   => 'fad fa-dashboard',
                'text'   => 'Dashboard',
                'active' => true,
            ],
        ],
        'shellApps'     => [
            [
                'id'           => 'accountchief',
                'name'         => 'Account Chief',
                'icon'         => 'fa-toolbox',
                'brandIcon'    => 'fa-github',
                'color'        => '#34495e',
                'href'         => 'https://account.chief.app',
                'url_template' => 'https://account.chief.app/team/{team}',
                'description'  => 'Account and billing',
            ],
        ],
        'shellCommands' => [
            [
                'label'       => 'Dashboard',
                'href'        => '/dashboard',
                'icon'        => 'fad fa-dashboard',
                'category'    => 'Domain Chief',
                'description' => 'Main menu',
            ],
            [
                'label'       => 'Profile',
                'href'        => '/account/profile',
                'icon'        => 'fad fa-user-circle',
                'category'    => 'Account Chief',
                'description' => 'Account',
            ],
            [
                'label'       => 'Profile',
                'href'        => '/account/profile',
                'icon'        => 'fad fa-user-circle',
                'category'    => 'Account Chief',
                'description' => 'Account',
            ],
            [
                'label'       => 'Switch to Acme team',
                'href'        => '/team/acme/switch',
                'icon'        => 'fad fa-arrow-right-arrow-left',
                'category'    => 'Domain Chief > Teams',
                'description' => 'Acme',
            ],
        ],
    ])->render();

    expect($html)
        ->toContain('data-chief-shell')
        ->toContain('Dashboard')
        ->toContain('Profile')
        ->toContain('Account Chief &gt; Account')
        ->toContain('Switch to Acme team')
        ->toContain('Domain Chief &gt; Teams &gt; Acme')
        ->toContain('Chief Tools &gt; Account Chief')
        ->toContain('data-command-palette-search-url="')
        ->toContain('chief/ui/commands/search')
        ->toContain('data-team-slug="current"')
        ->toContain('No results found.')
        ->toContain('src="/icons/domainchief.svg"')
        ->toContain('Search or jump to...')
        ->toContain('All apps')
        ->not->toContain('main-menu-items');

    expect($html)->toContain('href="https://account.chief.app/team/current"');

    preg_match('/href="https:\/\/account\.chief\.app\/team\/current"([^>]*)>/', $html, $appLinkMatches);

    expect($appLinkMatches[1] ?? '')->not->toContain('target=');

    expect(substr_count($html, 'data-shell-title="dashboard"'))->toBe(1)
        ->and(substr_count($html, 'data-shell-title="profile"'))->toBe(1);
});

test('the modern shell does not render a dynamic command search url without providers', function () {
    if (!Route::has('chief.shell.commands.search')) {
        Route::get('chief/ui/commands/search', static fn (): array => [])->name('chief.shell.commands.search');
    }

    config([
        'chief.teams'                           => false,
        'chief.shell.variant'                   => 'modern',
        'chief.shell.command_palette_providers' => [],
    ]);

    auth()->setUser(new User([
        'name'  => 'Alex',
        'email' => 'alex@example.com',
    ]));

    $html = view('chief::partial.menu', [
        'logoRedirect' => '/',
        'menuItems'    => [],
    ])->render();

    expect($html)
        ->not->toContain('data-command-palette-search-url="')
        ->not->toContain('chief/ui/commands/search');
});

test('the modern shell renders current-page commands as a separate palette context', function () {
    config([
        'chief.shell.variant' => 'modern',
    ]);

    $html = view('chief::partial.menu', [
        'logoRedirect'        => '/',
        'menuItems'           => [],
        'shellCommandContext' => [
            'label'    => 'violetforge.test',
            'commands' => [
                [
                    'label'       => 'DNS records',
                    'href'        => '/domains/violetforge.test/records',
                    'category'    => 'Domain Chief > Domains',
                    'description' => 'violetforge.test',
                    'keywords'    => ['dns', 'zone'],
                ],
            ],
        ],
    ])->render();

    expect($html)
        ->toContain('For violetforge.test')
        ->toContain('All commands')
        ->toContain('href="/domains/violetforge.test/records"')
        ->toContain('Back to previous command results')
        ->toContain('Show destinations for')
        ->toContain('data-shell-command-browse');
});

test('the modern shell renders the configured brand icon when no logo is configured', function () {
    config([
        'chief.id'              => 'billdo',
        'chief.shell.variant'   => 'modern',
        'chief.brand.icon'      => 'fa-money-bill',
        'chief.brand.brandIcon' => 'fa-digital-ocean',
        'chief.brand.color'     => '#3d82f7',
        'chief.brand.logoUrl'   => null,
    ]);

    $html = view('chief::partial.menu', [
        'logoRedirect' => '/',
        'shellTool'    => [
            'name' => 'Billdo',
        ],
    ])->render();

    expect($html)
        ->toContain('fa-money-bill')
        ->toContain('fa-digital-ocean');
});

test('the modern shell does not expose dynamic command search to guests', function () {
    if (!Route::has('chief.shell.commands.search')) {
        Route::get('chief/ui/commands/search', static fn (): array => [])->name('chief.shell.commands.search');
    }

    config([
        'chief.shell.variant' => 'modern',
    ]);

    $html = view('chief::partial.menu', [
        'logoRedirect' => '/',
        'menuItems'    => [],
    ])->render();

    expect($html)
        ->not->toContain('data-command-palette-search-url="')
        ->not->toContain('chief/ui/commands/search');
});

test('the modern shell renders translated public chrome and extension actions', function () {
    config([
        'chief.shell.variant'         => 'modern',
        'chief.shell.command_palette' => true,
    ]);
    app()->setLocale('nl');

    $html = Blade::render(<<<'BLADE'
        @push('chief.shell.actions')
            <span data-test-language-action>NL</span>
        @endpush
        @include('chief::partial.menu', ['logoRedirect' => '/', 'menuItems' => []])
        BLADE);

    expect($html)
        ->toContain('data-test-language-action')
        ->toContain('aria-label="Zoeken"')
        ->toContain('Hoofdmenu openen of sluiten');
});

test('the modern shell only gives signed-in users the wide search', function () {
    config([
        'chief.shell.variant'         => 'modern',
        'chief.shell.command_palette' => true,
    ]);

    $renderMenu = static fn (): string => view('chief::partial.menu', ['logoRedirect' => '/', 'menuItems' => []])->render();

    expect($renderMenu())
        ->toContain('aria-label="Search"')
        ->not->toContain('Search or jump to...');

    auth()->setUser(new User([
        'name'  => 'Alex',
        'email' => 'alex@example.com',
    ]));

    expect($renderMenu())
        ->toContain('Search or jump to...');
});

test('the modern shell renders a guest theme selector when theme route exists', function () {
    if (!Route::has('chief.shell.theme')) {
        Route::get('chief/ui/theme/{theme}', static fn (): array => [])->name('chief.shell.theme');
    }

    config([
        'chief.shell.variant'        => 'modern',
        'chief.shell.theme_selector' => true,
    ]);

    $html = view('chief::partial.menu', [
        'logoRedirect' => '/',
        'menuItems'    => [],
    ])->render();

    $text = strip_tags($html);

    expect($html)
        ->toContain('aria-label="Theme"')
        ->toContain('chief/ui/theme/__theme__');

    expect($text)
        ->toContain('Light')
        ->toContain('Dark')
        ->toContain('System');
});

test('the shell theme route stores guest preferences without authentication', function () {
    $this->getJson('/api/chief/ui/theme/dark')
        ->assertOk()
        ->assertJson(['theme' => 'dark'])
        ->assertPlainCookie('chief_shell_theme', 'dark');
});

test('the modern shell can hide the guest theme selector', function () {
    if (!Route::has('chief.shell.theme')) {
        Route::get('chief/ui/theme/{theme}', static fn (): array => [])->name('chief.shell.theme');
    }

    config([
        'chief.shell.variant'        => 'modern',
        'chief.shell.theme_selector' => false,
    ]);

    $html = view('chief::partial.menu', [
        'logoRedirect' => '/',
        'menuItems'    => [],
    ])->render();

    $text = strip_tags($html);

    expect($html)
        ->not->toContain('aria-label="Theme"');

    expect($text)
        ->not->toContain('Switch to light theme')
        ->not->toContain('Switch to dark theme')
        ->not->toContain('Use system theme');
});

test('the modern shell renders the saved dark theme before javascript hydration', function () {
    request()->cookies->set('chief_shell_theme', 'dark');

    config([
        'chief.shell.variant' => 'modern',
    ]);

    $html = view('chief::partial.menu', [
        'logoRedirect' => '/',
        'menuItems'    => [],
    ])->render();

    expect($html)
        ->toContain('data-theme="dark"')
        ->toContain('data-theme-preference="dark"');
});

test('the modern shell resolves system theme before rendering shell content', function () {
    request()->cookies->set('chief_shell_theme', 'system');

    config([
        'chief.shell.variant' => 'modern',
    ]);

    $html = view('chief::partial.menu', [
        'logoRedirect' => '/',
        'menuItems'    => [],
    ])->render();

    $beforeShellContent = explode('<header', $html, 2)[0];

    expect($html)->toContain('data-theme-preference="system"');

    expect($beforeShellContent)
        ->toContain("window.matchMedia('(prefers-color-scheme: dark)').matches");
});

test('the modern shell can hide the account menu theme selector', function () {
    config([
        'chief.teams'                => false,
        'chief.shell.variant'        => 'modern',
        'chief.shell.theme_selector' => false,
    ]);

    auth()->setUser(new User([
        'name'  => 'Alex',
        'email' => 'alex@example.com',
    ]));
    request()->attributes->set('team_hint', (new Team)->forceFill([
        'name' => 'Current team',
        'slug' => 'current',
    ]));

    $html = view('chief::partial.menu', [
        'logoRedirect' => '/',
        'menuItems'    => [],
    ])->render();

    $text = strip_tags($html);

    expect($text)
        ->toContain('Open account menu')
        ->not->toContain('Switch to light theme')
        ->not->toContain('Switch to dark theme')
        ->not->toContain('Use system theme');
});

test('the modern team menu only offers team search when the user has many teams', function (int $otherTeamCount, bool $expectsSearch) {
    config([
        'chief.teams'         => true,
        'chief.shell.variant' => 'modern',
    ]);

    $currentTeam = (new Team)->forceFill([
        'id'   => 1,
        'name' => 'Current team',
        'slug' => 'current',
    ]);

    $otherTeams = collect(range(2, $otherTeamCount + 1))->map(static fn (int $id): Team => (new Team)->forceFill([
        'id'   => $id,
        'name' => "Other team {$id}",
        'slug' => "other-{$id}",
    ]));

    $user = new User([
        'name'  => 'Alex',
        'email' => 'alex@example.com',
    ]);
    $user->setRelation('teams', $otherTeams->prepend($currentTeam));

    auth()->setUser($user);
    request()->attributes->set('team_hint', $currentTeam);

    $html = view('chief::partial.team.dropdown_items')->render();

    expect(substr_count($html, '>Other team '))->toBe($otherTeamCount);

    if ($expectsSearch) {
        expect($html)->toContain('x-ref="teamSearch"');
    } else {
        expect($html)->not->toContain('x-ref="teamSearch"');
    }
})->with([
    'few teams'  => [6, false],
    'many teams' => [7, true],
]);

test('the modern shell renders a menu item badge with its label for screen readers', function () {
    if (!Route::has('chief.shell.commands.search')) {
        Route::get('chief/ui/commands/search', static fn (): array => [])->name('chief.shell.commands.search');
    }

    config(['chief.shell.variant' => 'modern']);

    $html = view('chief::partial.menu', [
        'logoRedirect' => '/',
        'menuItems'    => [
            ['href' => '/alerts', 'text' => 'Alerts', 'badge' => 3, 'badge_tone' => 'danger', 'badge_label' => '3 alerts firing'],
            ['href' => '/servers', 'text' => 'Servers', 'badge' => 0],
        ],
    ])->render();

    // The desktop menu and the mobile menu each show the badge once; a zero shows nothing
    expect(substr_count($html, '>3</span><span class="sr-only">3 alerts firing</span>'))->toBe(2)
        ->and(substr_count($html, 'rounded-full px-1.5'))->toBe(2)
        ->and($html)->toContain('bg-red-500/15');
});

test('the sidebar layout puts the menu in a sidebar with its groups, nested items and pinned items', function () {
    config([
        'chief.shell.variant' => 'modern',
        'chief.shell.layout'  => 'sidebar',
    ]);

    auth()->setUser(new User([
        'name'  => 'Alex',
        'email' => 'alex@example.com',
    ]));
    request()->attributes->set('team_hint', (new Team)->forceFill([
        'name' => 'Current team',
        'slug' => 'current',
    ]));

    $html = view('chief::partial.menu', [
        'logoRedirect' => '/',
        'shellTool'    => ['name' => 'Server Chief'],
        'menuItems'    => [
            ['href' => '/dashboard', 'icon' => 'fad fa-dashboard', 'text' => 'Dashboard', 'group' => 'overview'],
            ['href' => '/servers', 'icon' => 'fad fa-server', 'text' => 'Servers', 'group' => 'fleet'],
            [
                'href'     => '/metrics',
                'icon'     => 'fad fa-chart-line',
                'text'     => 'Metrics',
                'active'   => true,
                'group'    => 'fleet',
                'children' => [
                    ['href' => '/metrics', 'text' => 'Overview', 'active' => false],
                    ['href' => '/alerts', 'text' => 'Alert history', 'active' => true],
                ],
            ],
            ['href' => '/sites', 'icon' => 'fad fa-globe', 'text' => 'Sites', 'group' => 'web', 'group_label' => 'Web'],
            ['href' => '/settings', 'icon' => 'fad fa-sliders', 'text' => 'Settings', 'pinned' => true],
        ],
    ])->render();

    preg_match('/x-ref="shellSidebar".*?<\/nav>/s', $html, $sidebar);
    preg_match('/<header.*?<\/header>/s', $html, $header);

    // The header names the app, not the page the user is on
    expect($header[0] ?? '')
        ->toContain('Server Chief')
        ->not->toContain('Metrics')
        ->not->toContain('Alert history');

    expect($html)
        ->toContain('data-shell-layout="sidebar"')
        ->not->toContain('x-ref="shellMenu"')
        ->toContain('x-on:click="toggleSidebar()"')
        // The palette finds nested items under their parent, with its icon
        ->toContain('Metrics &gt; Alert history')
        ->toMatch('/href="\/alerts"[^>]*data-shell-command.*?fa-chart-line.*?Alert history<\/span>/s');

    // A line between the overview and fleet groups, a heading above the labelled one, and the active child marked
    expect($sidebar[0] ?? '')
        ->toContain('Dashboard')
        ->toContain('<div class="mx-3 my-2 border-t border-line group-data-[shell-sidebar=collapsed]/chief:mx-1"></div>')
        ->toContain('Web</div>')
        ->toMatch('/href="\/alerts"[^>]*aria-current="page"/')
        ->not->toContain('Settings');
});

test('the top bar stays the layout unless an app opts in to the sidebar', function () {
    config([
        'chief.shell.variant' => 'modern',
    ]);

    $html = view('chief::partial.menu', [
        'logoRedirect' => '/',
        'menuItems'    => [
            ['href' => '/dashboard', 'icon' => 'fad fa-dashboard', 'text' => 'Dashboard', 'active' => true],
        ],
    ])->render();

    expect($html)
        ->toContain('data-shell-layout="topbar"')
        ->toContain('x-ref="shellMenu"')
        ->not->toContain('x-ref="shellSidebar"');
});

test('users choose the layout only where the app lets them', function () {
    config([
        'chief.shell.variant' => 'modern',
        'chief.shell.layout'  => 'sidebar',
    ]);

    auth()->setUser((new User)->forceFill(['preferences' => ['sidebar_layout' => false]]));

    expect(ChiefTools\SDK\Chief::shellLayout())->toBe('sidebar');

    config(['chief.shell.layout_switcher' => true]);

    expect(ChiefTools\SDK\Chief::shellLayout())->toBe('topbar');

    // Visitors who are not signed in always get the top bar
    auth()->forgetUser();

    expect(ChiefTools\SDK\Chief::shellLayout())->toBe('topbar');

    auth()->setUser((new User)->forceFill(['preferences' => []]));

    config(['chief.shell.variant' => 'legacy']);

    expect(ChiefTools\SDK\Chief::shellLayout())->toBe('topbar');
});

test('apps that let users choose the layout get a preference, a switch and a palette command for it', function () {
    if (!Route::has('account.preferences.toggle')) {
        Route::post('account/preference/toggle', static fn (): array => [])->name('account.preferences.toggle');
    }

    config([
        'chief.shell.variant'         => 'modern',
        'chief.shell.layout'          => 'sidebar',
        'chief.shell.layout_switcher' => true,
        'chief.preferences'           => [],
        'chief.preference_categories' => [],
    ]);

    (fn () => $this->registerShellLayoutPreference())->call(new ChiefTools\SDK\ServiceProvider(app()));

    expect(config('chief.preferences.sidebar_layout'))->toMatchArray([0 => 'Use the sidebar layout', 3 => true, 4 => 'ui'])
        ->and(config('chief.preference_categories.ui.name'))->toBe('Interface');

    auth()->setUser(new User([
        'name'  => 'Alex',
        'email' => 'alex@example.com',
    ]));
    request()->attributes->set('team_hint', (new Team)->forceFill([
        'name' => 'Current team',
        'slug' => 'current',
    ]));

    $html = view('chief::partial.menu', [
        'logoRedirect' => '/',
        'menuItems'    => [],
    ])->render();

    expect($html)
        ->toContain('data-layout-update-url="/account/preference/toggle"')
        ->toContain('data-layout-preference="sidebar_layout"')
        ->toContain("setLayout('topbar')")
        ->toContain('Switch to top bar layout')
        ->not->toContain('Switch to sidebar layout');
});

test('the menu button points out menu items that need attention on small screens', function () {
    config([
        'chief.shell.variant' => 'modern',
    ]);

    $render = static fn (array $item): string => view('chief::partial.menu', [
        'logoRedirect' => '/',
        'menuItems'    => [
            ['href' => '/dashboard', 'icon' => 'fad fa-dashboard', 'text' => 'Dashboard', 'badge' => 2],
            $item,
        ],
    ])->render();

    $attention = $render(['href' => '/alerts', 'icon' => 'fad fa-bell', 'text' => 'Alerts', 'badge' => 3, 'badge_tone' => 'danger', 'badge_label' => '3 alerts firing']);
    $quiet     = $render(['href' => '/alerts', 'icon' => 'fad fa-bell', 'text' => 'Alerts', 'badge' => 0, 'badge_tone' => 'danger']);

    expect($attention)
        ->toContain('Toggle main menu, 3 alerts firing</span>')
        ->toContain('ring-2 ring-surface dark:bg-red-400" x-show="!menuOpen"');

    // Neither an ordinary badge nor an empty one counts
    expect($quiet)
        ->toContain('Toggle main menu</span>')
        ->not->toContain('ring-2 ring-surface dark:bg-red-400');
});

test('marketing pages keep the top bar and leave out the layout switch for signed-in users', function () {
    if (!Route::has('account.preferences.toggle')) {
        Route::post('account/preference/toggle', static fn (): array => [])->name('account.preferences.toggle');
    }

    config([
        'chief.shell.variant'         => 'modern',
        'chief.shell.layout'          => 'sidebar',
        'chief.shell.layout_switcher' => true,
    ]);

    auth()->setUser(new User([
        'name'  => 'Alex',
        'email' => 'alex@example.com',
    ]));
    request()->attributes->set('team_hint', (new Team)->forceFill([
        'name' => 'Current team',
        'slug' => 'current',
    ]));

    $html = view('chief::partial.menu', [
        'logoRedirect' => '/',
        'minimalMenu'  => true,
        'menuItems'    => [
            ['href' => '/pricing', 'text' => 'Pricing'],
        ],
    ])->render();

    expect($html)
        ->toContain('data-shell-layout="topbar"')
        ->toContain('x-ref="shellMenu"')
        ->not->toContain('x-ref="shellSidebar"')
        ->not->toContain('data-layout-update-url=')
        ->not->toContain('setLayout(')
        ->not->toContain('Switch to top bar layout');
});
