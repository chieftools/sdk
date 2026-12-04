<?php

use Illuminate\Support\Facades\Queue;
use ChiefTools\SDK\Webhook\Outbound\Models\Event;
use ChiefTools\SDK\Webhook\Outbound\Jobs\SendDelivery;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use ChiefTools\SDK\Webhook\Outbound\Actions\SendTestEvent;

uses(LazilyRefreshDatabase::class);

beforeEach(function () {
    Queue::fake([SendDelivery::class]);
});

it('sends the endpoint as the test event data in apps with GraphQL payloads', function () {
    config(['chief.webhooks.payloads' => 'graphql']);
    useLighthouseSchema('webhooks.graphql');
    $endpoint = createWebhookEndpoint(createTeamContextTeam('lanterns'), ['description' => 'Paging']);

    app(SendTestEvent::class)->handle($endpoint);

    expect(Event::query()->sole()->decodedPayload())
        ->type->toBe('webhook_endpoint.test')
        ->data->toBe([
            'endpoint' => [
                'id'          => $endpoint->formatted_id,
                'url'         => 'https://hooks.example.com/chief',
                'description' => 'Paging',
            ],
        ]);
});

it('sends the endpoint as the test event object by default', function () {
    $endpoint = createWebhookEndpoint(createTeamContextTeam('lanterns'));

    app(SendTestEvent::class)->handle($endpoint);

    expect(Event::query()->sole()->decodedPayload()['data'])->toBe([
        'object' => ['id' => $endpoint->formatted_id, 'url' => 'https://hooks.example.com/chief', 'description' => null],
    ]);
});

it('validates the test event fragment in apps with GraphQL payloads', function () {
    config(['chief.webhooks.payloads' => 'graphql', 'chief.webhooks.events' => Tests\Fixtures\Webhooks\GraphQLEventType::class]);
    useLighthouseSchema('webhooks.graphql');

    $this->artisan('chief:webhooks:validate-documents')->assertSuccessful()->expectsOutputToContain('2 webhook events');
});
