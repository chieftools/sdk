<?php

use Tests\TestCase;
use ChiefTools\SDK\Entities\Team;
use ChiefTools\SDK\Entities\User;
use ChiefTools\SDK\UI\Shell\ShellData;

uses(TestCase::class);

beforeEach(function () {
    request()->cookies->remove('chief_shell_theme');

    config([
        'chief.id'            => 'deploychief',
        'chief.shell.variant' => 'modern',
        'chief.brand.color'   => '#e67e22',
    ]);
});

function signInWithTeam(): void
{
    auth()->setUser(new User([
        'name'  => 'Alex',
        'email' => 'alex@example.com',
    ]));
    request()->attributes->set('team_hint', (new Team)->forceFill([
        'name' => 'Current team',
        'slug' => 'current',
    ]));
}

test('the shell data works out the menu, tool, team, apps and palette', function () {
    signInWithTeam();

    $data = ShellData::fromViewData([
        'logoRedirect'        => '/dashboard',
        'shellTool'           => ['name' => 'Deploy Chief'],
        'menuItems'           => [
            ['href' => '/apps', 'icon' => 'fad fa-satellite', 'text' => 'Apps', 'active' => true],
            ['href' => '/settings', 'icon' => 'fad fa-sliders', 'text' => 'Settings', 'pinned' => true],
        ],
        'shellApps'           => [
            ['id' => 'certchief', 'name' => 'Cert Chief', 'url_template' => 'https://cert.chief.app/team/{team}', 'description' => '<b>Certificates</b>'],
        ],
        'shellCommands'       => [
            ['label' => 'Apps', 'href' => '/apps', 'category' => 'Deploy Chief'],
            ['label' => 'Profile', 'href' => '/account/profile', 'category' => 'Account Chief'],
        ],
        'shellCommandContext' => [
            'label'    => 'My app',
            'commands' => [['label' => 'Deploy', 'href' => '/apps/1/deploy']],
        ],
    ]);

    expect($data->sidebarLayout)->toBeFalse()
        ->and($data->theme)->toBe('light')
        ->and($data->tool)->toMatchArray(['id' => 'deploychief', 'name' => 'Deploy Chief', 'href' => '/dashboard', 'color' => '#e67e22'])
        ->and($data->mainMenuItems->pluck('text')->all())->toBe(['Apps'])
        ->and($data->pinnedMenuItems->pluck('text')->all())->toBe(['Settings'])
        ->and($data->showTeamMenu)->toBeTrue()
        ->and($data->teamMenuLabel)->toBe('Current team')
        ->and($data->apps->first())->toMatchArray(['id' => 'certchief', 'href' => 'https://cert.chief.app/team/current', 'description' => 'Certificates'])
        // The menu already offers Apps, so the palette leaves out the duplicate command
        ->and($data->commands->pluck('label')->all())->toBe(['Profile'])
        ->and($data->commandContextLabel)->toBe('My app')
        ->and($data->contextCommands->pluck('label')->all())->toBe(['Deploy'])
        ->and($data->viewData())->toHaveKeys(['tool', 'mainMenuItems', 'pinnedMenuItems', 'commands', 'apps', 'theme']);
});

test('the shell data puts nested menu items in the palette under their parent', function () {
    signInWithTeam();

    $data = ShellData::fromViewData([
        'shellTool' => ['name' => 'Server Chief'],
        'menuItems' => [
            [
                'href'     => '/metrics',
                'icon'     => 'fad fa-chart-line',
                'text'     => 'Metrics',
                'children' => [
                    ['href' => '/metrics/cpu', 'text' => 'CPU'],
                ],
            ],
        ],
    ]);

    expect($data->commandMenuItems)->toHaveCount(2)
        ->and($data->commandMenuItems[1])->toMatchArray(['text' => 'CPU', 'parent' => 'Metrics', 'icon' => 'fad fa-chart-line']);
});

test('the shell data marks menu items that need attention', function () {
    signInWithTeam();

    $data = ShellData::fromViewData([
        'menuItems' => [
            ['href' => '/alerts', 'text' => 'Alerts', 'badge' => 3, 'badge_tone' => 'danger'],
            ['href' => '/servers', 'text' => 'Servers', 'badge' => 12],
        ],
    ]);

    expect($data->menuAttention->all())->toBe(['Alerts: 3']);
});

test('marketing pages get the minimal full width top bar', function () {
    config(['chief.shell.layout' => 'sidebar']);

    $data = ShellData::fromViewData(['minimalMenu' => true]);

    expect($data->sidebarLayout)->toBeFalse()
        ->and($data->minimalMenu)->toBeTrue()
        ->and($data->fullwidthMenu)->toBeTrue()
        ->and($data->commandPaletteSearchUrl)->toBeNull();
});

test('public pages have a brand menu for the logo', function (array $viewData, bool $signedIn, bool $expected) {
    if ($signedIn) {
        signInWithTeam();
    }

    $html = view('chief::partial.menu', $viewData)->render();

    expect(str_contains($html, 'x-on:contextmenu="openBrandMenu($event)"'))->toBe($expected)
        ->and(str_contains($html, static_asset('icons/deploychief.svg')))->toBe($expected)
        ->and(str_contains($html, static_asset('icons/deploychief_full.svg')))->toBe($expected)
        ->and(str_contains($html, 'https://chief.app/branding/deploychief?ref=deploychief-logo'))->toBe($expected);
})->with([
    'visitor'                     => [[], false, true],
    'visitor on a marketing page' => [['minimalMenu' => true], false, true],
    'user on a marketing page'    => [['minimalMenu' => true], true, true],
    'user in the app'             => [[], true, false],
]);

test('an app without an id has no brand menu', function () {
    config(['chief.id' => null]);

    expect(view('chief::partial.menu')->render())
        ->toContain('data-chief-shell')
        ->not->toContain('openBrandMenu');
});
