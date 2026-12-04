<?php

use Illuminate\Http\Request;
use Nuwave\Lighthouse\GraphQL;
use ChiefTools\SDK\Entities\Team;
use ChiefTools\SDK\Entities\User;
use ChiefTools\SDK\GraphQL\Context;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Queue;
use Tests\Fixtures\Webhooks\GraphQLEventType;
use ChiefTools\SDK\Auth\ChiefRemoteAccessToken;
use ChiefTools\SDK\Webhook\Outbound\Models\Endpoint;
use ChiefTools\SDK\Webhook\Outbound\Jobs\SendDelivery;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;

uses(LazilyRefreshDatabase::class);

beforeEach(function () {
    config(['chief.id' => 'lanternchief', 'chief.webhooks.events' => GraphQLEventType::class]);
    useLighthouseSchema('webhooks.graphql');
    resolveWebhookHostsTo();
    Queue::fake([SendDelivery::class]);

    $this->team = createTeamContextTeam('lanterns');
});

/**
 * Executes a GraphQL operation of the webhooks API as the team with a token of the given scopes, or as the user
 * without one (like a session).
 *
 * @param array<string, mixed> $variables
 * @param list<string>|null    $scopes
 *
 * @return array<string, mixed>
 */
function webhooksApi(string $query, array $variables = [], Team|User|null $as = null, ?array $scopes = ['lanternchief:webhooks:write']): array
{
    $as ??= test()->team;

    if ($as instanceof Team && $scopes !== null) {
        $as->withChiefRemoteAccessToken(new ChiefRemoteAccessToken(
            id: 'synthetic-token',
            name: 'Synthetic token',
            prefix: 'ctt',
            scopes: $scopes,
            userId: null,
            teamId: $as->getKey(),
            expiresAt: now()->addDay(),
        ));
    }

    auth()->setUser($as);

    $request = Request::create('/api/graphql');
    $request->setUserResolver(static fn () => $as);

    return app(GraphQL::class)->executeQueryString($query, new Context($request), $variables);
}

it('lists the event types with the type and fragment their payload data is built with', function () {
    $types = webhooksApi('{ webhookEventTypes { type group description payloadType document } webhookRetentionDays }', scopes: [])['data'];

    expect($types['webhookEventTypes'])->toHaveCount(1)
        ->and($types['webhookEventTypes'][0])->toMatchArray([
            'type'        => 'lantern.lit',
            'group'       => 'Lanterns',
            'description' => 'A lantern was lit.',
            'payloadType' => 'LanternLitWebhookEvent',
        ])
        ->and($types['webhookEventTypes'][0]['document'])->toStartWith('fragment LanternLit on LanternLitWebhookEvent')
        ->and($types['webhookRetentionDays'])->toBe(30);
});

it('limits reading to the read scope of the app and changes to its write scope', function () {
    createWebhookEndpoint($this->team);

    expect(webhooksApi('{ team { webhookEndpoints { url } } }', scopes: ['lanternchief:webhooks:read'])['data']['team']['webhookEndpoints'])
        ->toBe([['url' => 'https://hooks.example.com/chief']]);

    $refused = webhooksApi('{ team { webhookEndpoints { secret } } }', scopes: ['lanternchief:webhooks:read']);

    expect($refused['errors'][0]['extensions']['requiredScopes'])->toBe(['lanternchief:webhooks:write']);

    $refused = webhooksApi('{ team { webhookEndpoints { url } } }', scopes: ['lanternchief:domains:read']);

    expect($refused['errors'][0]['extensions']['requiredScopes'])->toBe(['lanternchief:webhooks:read']);
});

it('reads its scope prefix from the config', function () {
    config(['chief.webhooks.scope' => 'lanterns:hooks']);
    createWebhookEndpoint($this->team);

    expect(webhooksApi('{ team { webhookEndpoints { url } } }', scopes: ['lanterns:hooks:read'])['data']['team']['webhookEndpoints'])->toHaveCount(1);
});

it('lets a session do everything, within its current team only', function () {
    $user  = createTeamContextUser();
    $other = createTeamContextTeam('other-lanterns', $user);

    createWebhookEndpoint($this->team);
    $mine = createWebhookEndpoint($other, ['url' => 'https://hooks.example.com/mine']);

    $user->setRelation('team', $other);

    $data = webhooksApi('{ team { webhookEndpoints { id url secret } } }', as: $user, scopes: null)['data'];

    expect($data['team']['webhookEndpoints'])->toBe([['id' => $mine->formatted_id, 'url' => 'https://hooks.example.com/mine', 'secret' => $mine->secret]]);
});

it('adds an endpoint and returns validation errors by input field', function () {
    $create = 'mutation ($input: WebhookEndpointCreateInput!) { webhookEndpointCreate(input: $input) { endpoint { url events secret } status { success errors { name } } } }';

    $created = webhooksApi($create, ['input' => ['url' => 'https://hooks.example.com/in', 'events' => ['lantern.lit']]])['data']['webhookEndpointCreate'];

    expect($created['status']['success'])->toBeTrue()
        ->and($created['endpoint'])->toMatchArray(['url' => 'https://hooks.example.com/in', 'events' => ['lantern.lit']])
        ->and($created['endpoint']['secret'])->toStartWith('whsec_')
        ->and(Endpoint::query()->sole()->team_id)->toBe($this->team->getKey());

    $invalid = webhooksApi($create, ['input' => ['url' => 'ftp://nope', 'events' => ['lantern.unknown']]])['data']['webhookEndpointCreate'];

    expect($invalid['status']['success'])->toBeFalse()
        ->and($invalid['endpoint'])->toBeNull()
        ->and(collect($invalid['status']['errors'])->pluck('name')->all())->toContain('url', 'events.0');
});

it('does not find the endpoints of another team', function () {
    $other = createWebhookEndpoint(createTeamContextTeam('elsewhere'));

    $data = webhooksApi('query ($id: ID!) { team { webhookEndpoint(id: $id) { id } } }', ['id' => $other->formatted_id])['data'];

    expect($data['team']['webhookEndpoint'])->toBeNull();

    $deleted = webhooksApi('mutation ($input: WebhookEndpointInput!) { webhookEndpointDelete(input: $input) { status { success errors { name } } } }', ['input' => ['id' => $other->formatted_id]]);

    expect($deleted['data']['webhookEndpointDelete']['status'])->toBe(['success' => false, 'errors' => [['name' => 'id']]])
        ->and($other->fresh())->not->toBeNull();
});

it('asks the manageWebhooks gate for users', function () {
    Gate::define('manageWebhooks', static fn () => false);

    $user = createTeamContextUser();
    createTeamContextTeam('gated', $user);

    $result = webhooksApi('{ team { webhookEndpoints { id } } }', as: $user, scopes: null);

    expect($result['errors'][0]['message'])->toBe('This action is unauthorized.');
});

it('shows the statistics of an endpoint over a range', function () {
    $endpoint = createWebhookEndpoint($this->team);

    $stats = webhooksApi('query ($id: ID!) { team { webhookEndpoint(id: $id) { stats(range: LAST_30_DAYS) { attempts successRate averageMs buckets { startsAt attempts } } } } }', ['id' => $endpoint->formatted_id])['data']['team']['webhookEndpoint']['stats'];

    expect($stats)->toMatchArray(['attempts' => 0, 'successRate' => null, 'averageMs' => null])
        ->and($stats['buckets'])->toHaveCount(30);
});
