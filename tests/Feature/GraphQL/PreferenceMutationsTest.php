<?php

use Tests\Fixtures\Models\User;
use ChiefTools\SDK\GraphQL\ContextFactory;
use ChiefTools\SDK\Auth\ChiefRemoteAccessToken;
use Nuwave\Lighthouse\Support\Contracts\CreatesContext;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;

uses(LazilyRefreshDatabase::class);

beforeEach(function () {
    useLighthouseSchema('payloads.graphql');
    $this->app->singleton(CreatesContext::class, ContextFactory::class);
    config([
        'chief.preferences'           => [
            'show_badges' => ['Show badges', 'Display <b>badges</b>.', 'star', true, 'display'],
        ],
        'chief.preference_categories' => [
            'display' => ['name' => 'Display'],
        ],
    ]);

    $this->user = createTeamContextUser();
    createTeamContextTeam('oak-studio', $this->user);
});

afterEach(function () {
    User::$lockedPreferenceReasons = [];
});

it('stores a false preference from the input object and returns the saved preference', function () {
    $this->actingAs($this->user)->postJson(route('api.web'), ['query' => <<<'GRAPHQL'
        mutation {
            preferenceSet(input: {key: "show_badges", value: false}) {
                status { success }
                preference { key name description value default changed category { key name } }
            }
        }
        GRAPHQL])
        ->assertJsonMissingPath('errors')
        ->assertJsonPath('data.preferenceSet.status.success', true)
        ->assertJsonPath('data.preferenceSet.preference', [
            'key'         => 'show_badges',
            'name'        => 'Show badges',
            'description' => 'Display badges.',
            'value'       => false,
            'default'     => true,
            'changed'     => true,
            'category'    => ['key' => 'display', 'name' => 'Display'],
        ]);

    expect($this->user->fresh()->preferences)->toBe(['show_badges' => false]);
});

it('removes the stored override and returns the default on reset', function () {
    $this->user->setPreference('show_badges', false);
    $this->user->save();

    $this->actingAs($this->user)->postJson(route('api.web'), ['query' => <<<'GRAPHQL'
        mutation {
            preferenceReset(input: {key: "show_badges"}) {
                status { success }
                preference { key value changed }
            }
        }
        GRAPHQL])
        ->assertJsonMissingPath('errors')
        ->assertJsonPath('data.preferenceReset.status.success', true)
        ->assertJsonPath('data.preferenceReset.preference', ['key' => 'show_badges', 'value' => true, 'changed' => false]);

    expect($this->user->fresh()->preferences)->toBe([]);
});

dataset('preference writes', [
    'set'   => 'preferenceSet(input: {key: "show_badges", value: true})',
    'reset' => 'preferenceReset(input: {key: "show_badges"})',
]);

it('respects preference locks when changing or resetting a value', function (string $mutation) {
    $this->user->setPreference('show_badges', false);
    $this->user->save();
    User::$lockedPreferenceReasons = ['show_badges' => 'Managed by the workspace.'];

    $this->actingAs($this->user)->postJson(route('api.web'), [
        'query' => "mutation { result: {$mutation} { status { success errors { name messages } } } }",
    ])->assertJsonPath('data.result.status.success', false)
        ->assertJsonPath('data.result.status.errors.0.name', 'key')
        ->assertJsonPath('data.result.status.errors.0.messages', ['Managed by the workspace.']);

    expect($this->user->fresh()->preferences)->toBe(['show_badges' => false]);
})->with('preference writes');

it('rejects preference writes with an explicit web session error for tokens', function (string $mutation, array $scopes) {
    $this->user->setPreference('show_badges', false);
    $this->user->save();
    $this->user->withChiefRemoteAccessToken(new ChiefRemoteAccessToken(
        id: 'synthetic-profile',
        name: 'Badge viewer',
        prefix: 'cto',
        scopes: $scopes,
        userId: $this->user->chief_id,
        teamId: null,
        expiresAt: null,
    ));

    $this->actingAs($this->user, 'chief')
        ->postJson(route('api'), [
            'query' => "mutation { result: {$mutation} { status { success } } }",
        ])
        ->assertJsonPath('errors.0.path', ['result'])
        ->assertJsonPath('errors.0.message', 'Changing preferences requires an authenticated web session.');

    expect($this->user->fresh()->preferences)->toBe(['show_badges' => false]);
})->with('preference writes')->with([
    'profile'   => [['profile']],
    'no scopes' => [[]],
]);

it('rejects an unknown preference before saving', function () {
    $this->actingAs($this->user)->postJson(route('api.web'), [
        'query' => 'mutation { preferenceSet(input: {key: "missing_option", value: true}) { status { success errors { name } } } }',
    ])->assertJsonPath('data.preferenceSet.status.success', false)
        ->assertJsonPath('data.preferenceSet.status.errors.0.name', 'key');

    expect($this->user->fresh()->preferences)->toBeNull();
});
