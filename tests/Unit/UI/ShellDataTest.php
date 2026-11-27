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

test('the shell data gives browser shells the menu, tool, team, apps and palette', function () {
    signInWithTeam();

    $data = ShellData::fromViewData([
        'logoRedirect'        => '/dashboard',
        'shellTool'           => ['name' => 'Deploy Chief'],
        'menuItems'           => [
            ['href' => '/apps', 'icon' => 'fad fa-satellite', 'text' => 'Apps', 'active' => true, 'vue-href' => '{"name": "apps"}'],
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
    ])->toArray();

    expect($data['version'])->toBe(ShellData::VERSION)
        ->and($data['layout'])->toMatchArray(['current' => 'topbar', 'switchable' => false, 'minimal' => false])
        ->and($data['theme'])->toMatchArray(['preference' => 'system', 'current' => 'light'])
        ->and($data['tool'])->toMatchArray(['id' => 'deploychief', 'name' => 'Deploy Chief', 'href' => '/dashboard', 'color' => '#e67e22'])
        ->and(array_column($data['menu']['main'], 'text'))->toBe(['Apps'])
        ->and(array_column($data['menu']['pinned'], 'text'))->toBe(['Settings'])
        ->and($data['team'])->toMatchArray(['visible' => true, 'label' => 'Current team'])
        ->and($data['team']['current'])->toMatchArray(['slug' => 'current', 'name' => 'Current team'])
        ->and($data['account'])->toMatchArray(['name' => 'Alex', 'email' => 'alex@example.com'])
        ->and(array_column($data['account']['links'], 'label'))->toContain('Documentation', 'Roadmap', 'Changelog')
        ->and($data['apps']['items'][0])->toMatchArray(['id' => 'certchief', 'href' => 'https://cert.chief.app/team/current', 'description' => 'Certificates'])
        // The menu already offers Apps, so the palette leaves out the duplicate command
        ->and(array_column($data['palette']['commands'], 'label'))->toBe(['Profile'])
        ->and($data['palette']['context']['label'])->toBe('My app')
        ->and(array_column($data['palette']['context']['commands'], 'label'))->toBe(['Deploy'])
        ->and(array_column($data['palette']['theme'], 'theme'))->toBe(['light', 'dark', 'system'])
        ->and($data['palette']['layout'])->toBeNull();

    expect(json_encode($data, JSON_THROW_ON_ERROR))->toBeString();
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
    ])->toArray();

    expect($data['palette']['menu'])->toHaveCount(2)
        ->and($data['palette']['menu'][1])->toMatchArray(['text' => 'CPU', 'parent' => 'Metrics', 'icon' => 'fad fa-chart-line']);
});

test('the shell data marks menu items that need attention', function () {
    signInWithTeam();

    $data = ShellData::fromViewData([
        'menuItems' => [
            ['href' => '/alerts', 'text' => 'Alerts', 'badge' => 3, 'badge_tone' => 'danger'],
            ['href' => '/servers', 'text' => 'Servers', 'badge' => 12],
        ],
    ])->toArray();

    expect($data['menu']['attention'])->toBe(['Alerts: 3']);
});

test('marketing pages and guests get the minimal top bar without a team menu', function () {
    config(['chief.shell.layout' => 'sidebar']);

    $data = ShellData::fromViewData(['minimalMenu' => true])->toArray();

    expect($data['layout'])->toMatchArray(['current' => 'topbar', 'minimal' => true, 'fullwidth' => true])
        ->and($data['team'])->toMatchArray(['visible' => false, 'current' => null, 'others' => []])
        ->and($data['account'])->toBeNull()
        ->and($data['palette']['searchUrl'])->toBeNull();
});
