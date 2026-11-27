<?php

use Illuminate\Http\Request;
use ChiefTools\SDK\UI\Shell\ShellData;
use Tests\Fixtures\Shell\ExampleShellProvider;
use ChiefTools\SDK\Http\Middleware\TeamUrlContext;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;

uses(LazilyRefreshDatabase::class);

beforeEach(function () {
    config(['chief.shell.variant' => 'modern', 'chief.teams' => true]);

    $this->user  = createTeamContextUser();
    $this->amber = createTeamContextTeam('amber-grove', $this->user);
    $this->birch = createTeamContextTeam('birch-hollow', $this->user);
});

it('serves the shell the app provides to shells rendered in the browser', function () {
    config(['chief.shell.provider' => ExampleShellProvider::class]);

    $this->actingAs($this->user)
        ->getJson(route('chief.shell.data'))
        ->assertOk()
        ->assertJsonPath('data.version', ShellData::VERSION)
        ->assertJsonPath('data.dataUrl', route('chief.shell.data', [], false))
        ->assertJsonPath('data.tool.name', 'Example Chief')
        ->assertJsonPath('data.menu.main.0.match', 'team/*/apps*')
        ->assertJsonPath('data.menu.pinned.0.text', 'Settings');
});

it('serves the shell of the team the page sends in its header', function () {
    config(['chief.shell.provider' => ExampleShellProvider::class]);

    // Apps run the team middleware for their web routes
    app('router')->pushMiddlewareToGroup('web', TeamUrlContext::class);

    $this->actingAs($this->user)
        ->withHeader('X-Chief-Team', 'birch-hollow')
        ->getJson(route('chief.shell.data'))
        ->assertOk()
        ->assertJsonPath('data.team.current.slug', 'birch-hollow')
        ->assertJsonPath('data.palette.commands.0.label', 'Team for Birch Hollow');
});

it('has no shell data for apps without a shell provider', function () {
    $this->actingAs($this->user)
        ->getJson(route('chief.shell.data'))
        ->assertNotFound();

    expect(ShellData::provided())->toBeNull()
        ->and(ShellData::providedViewData())->toBe([]);
});

it('does not serve the shell to guests', function () {
    config(['chief.shell.provider' => ExampleShellProvider::class]);

    $this->getJson(route('chief.shell.data'))->assertUnauthorized();
});

it('marks menu items active from their match patterns unless they say so themselves', function () {
    config(['chief.shell.provider' => ExampleShellProvider::class]);
    $this->actingAs($this->user);

    app()->instance('request', Request::create('/team/amber-grove/apps/123/edit'));

    $menu = ShellData::provided()->toArray()['menu'];

    expect(array_column($menu['main'], 'active', 'text'))->toBe(['Apps' => true, 'Scripts' => false])
        ->and($menu['pinned'][0]['active'])->toBeTrue();
});

it('embeds the provided shell as JSON in the page', function () {
    config(['chief.shell.provider' => ExampleShellProvider::class]);
    $this->actingAs($this->user);

    $html = view('chief::partial.shell.data')->render();

    preg_match('/<script type="application\/json" id="chief-shell-data">(.+)<\/script>/s', $html, $matches);

    expect(json_decode($matches[1] ?? 'null', true))
        ->toBeArray()
        ->toHaveKey('tool.name', 'Example Chief');
});

it('embeds nothing without a shell provider', function () {
    expect(trim(view('chief::partial.shell.data')->render()))->toBe('');
});

it('refuses a shell provider that does not implement the contract', function () {
    config(['chief.shell.provider' => stdClass::class]);

    ShellData::provided();
})->throws(RuntimeException::class);
