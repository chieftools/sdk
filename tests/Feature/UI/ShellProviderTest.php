<?php

use Illuminate\Http\Request;
use ChiefTools\SDK\UI\Shell\ShellData;
use Tests\Fixtures\Shell\ExampleShellProvider;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;

uses(LazilyRefreshDatabase::class);

beforeEach(function () {
    config(['chief.shell.variant' => 'modern', 'chief.teams' => true]);

    $this->user  = createTeamContextUser();
    $this->amber = createTeamContextTeam('amber-grove', $this->user);

    $this->actingAs($this->user);
});

it('gives the Blade shell the variables of the app\'s shell provider', function () {
    config(['chief.shell.provider' => ExampleShellProvider::class]);

    $variables = ShellData::providedViewData();

    expect($variables['shellTool'])->toBe(['name' => 'Example Chief'])
        ->and(array_column($variables['menuItems'], 'text'))->toBe(['Apps', 'Scripts', 'Settings']);
});

it('has no variables without a shell provider', function () {
    expect(ShellData::providedViewData())->toBe([]);
});

it('refuses a shell provider that does not implement the contract', function () {
    config(['chief.shell.provider' => stdClass::class]);

    ShellData::providedViewData();
})->throws(RuntimeException::class);

it('marks menu items active from their match patterns unless they say so themselves', function () {
    config(['chief.shell.provider' => ExampleShellProvider::class]);

    app()->instance('request', Request::create('/team/amber-grove/apps/123/edit'));

    $data = ShellData::fromViewData(ShellData::providedViewData());

    expect($data->mainMenuItems->pluck('active', 'text')->all())->toBe(['Apps' => true, 'Scripts' => false])
        ->and($data->pinnedMenuItems->first()['active'])->toBeTrue();
});

it('renders what the shell needs to mark items active after a single page app navigated', function () {
    config(['chief.shell.provider' => ExampleShellProvider::class]);

    app()->instance('request', Request::create('/team/amber-grove/apps'));

    $html = view('chief::partial.menu', ShellData::providedViewData())->render();

    preg_match('/<a href="\/team\/amber-grove\/scripts"[^>]*>/', $html, $scripts);
    preg_match('/<a href="\/team\/amber-grove\/apps"[^>]*>/', $html, $apps);

    expect($scripts[0] ?? '')->toContain('data-shell-match="[&quot;team/*/scripts*&quot;]"')
        // The classes that differ between an active and an inactive item, as the server renders them
        ->toContain('data-shell-on="border-accent text-fg"')
        ->toContain('data-shell-off="border-transparent text-fg-muted hover:text-fg"')
        ->not->toContain('aria-current')
        ->and($apps[0] ?? '')->toContain('aria-current="page"')
        // Items without patterns render as before
        ->and($html)->not->toMatch('/href="\/team\/amber-grove\/settings"[^>]*data-shell-match/');
});
