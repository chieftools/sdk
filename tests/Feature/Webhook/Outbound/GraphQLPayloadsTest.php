<?php

use Illuminate\Support\Facades\Queue;
use ChiefTools\SDK\Webhook\Outbound\Webhooks;
use Tests\Fixtures\Webhooks\GraphQLEventType;
use ChiefTools\SDK\Webhook\Outbound\Models\Event;
use ChiefTools\SDK\Webhook\Outbound\Models\Delivery;
use ChiefTools\SDK\Webhook\Outbound\Jobs\SendDelivery;
use ChiefTools\SDK\Webhook\Outbound\Enums\RecordResult;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use ChiefTools\SDK\Webhook\Outbound\GraphQL\PayloadRenderer;
use ChiefTools\SDK\Webhook\Outbound\Exceptions\WebhookPayloadException;

uses(LazilyRefreshDatabase::class);

beforeEach(function () {
    config(['chief.webhooks.events' => GraphQLEventType::class]);

    useLighthouseSchema('payloads.graphql');
});

const LANTERN_ROOT = ['lantern' => ['id' => 'lan_1', 'color' => 'amber'], 'litBy' => 'Robin'];

it('builds the data from the fragment, as the team', function () {
    $team = createTeamContextTeam('lanterns');

    expect(app(PayloadRenderer::class)->renderEvent($team, GraphQLEventType::LANTERN_LIT, LANTERN_ROOT))->toBe([
        'lantern' => ['id' => 'lan_1', 'color' => 'amber', 'team' => 'Lanterns'],
        'litBy'   => 'Robin',
    ]);
});

it('leaves the authenticated user as it was after building the data', function () {
    $user = createTeamContextUser();
    createTeamContextTeam('home', $user);
    $this->actingAs($user);

    app(PayloadRenderer::class)->renderEvent(createTeamContextTeam('lanterns'), GraphQLEventType::LANTERN_LIT, LANTERN_ROOT);

    expect(auth()->user()?->is($user))->toBeTrue()
        ->and(config('auth.defaults.guard'))->toBe('web');
});

it('refuses a fragment that does not fit the schema', function (string $document, string $message, string $payloadType = 'LanternLitWebhookEvent') {
    expect(fn () => app(PayloadRenderer::class)->render(createTeamContextTeam('lanterns'), $payloadType, $document, LANTERN_ROOT))
        ->toThrow(WebhookPayloadException::class, $message);
})->with([
    'unknown field'        => ['fragment F on LanternLitWebhookEvent { brightness }', 'Cannot query field "brightness"'],
    'no fragment on type'  => ['fragment F on Lantern { id }', 'exactly one fragment on LanternLitWebhookEvent'],
    'an operation'         => ['query { ping }', 'only contain fragments'],
    'invalid syntax'       => ['fragment F on LanternLitWebhookEvent {', 'Syntax Error'],
    'unknown payload type' => ['fragment F on Harbor { id }', 'no object type Harbor', 'Harbor'],
]);

it('lists why a fragment does not fit the schema', function () {
    expect(app(PayloadRenderer::class)->validate('LanternLitWebhookEvent', 'fragment F on LanternLitWebhookEvent { litBy }'))->toBe([])
        ->and(app(PayloadRenderer::class)->validate('LanternLitWebhookEvent', 'fragment F on LanternLitWebhookEvent { brightness }'))->toHaveCount(1);
});

it('throws when resolving the data fails instead of sending part of it', function (string $document, mixed $root, string $message) {
    expect(fn () => app(PayloadRenderer::class)->render(createTeamContextTeam('lanterns'), 'LanternLitWebhookEvent', $document, $root))
        ->toThrow(WebhookPayloadException::class, $message);
})->with([
    'a failing resolver'      => ['fragment F on LanternLitWebhookEvent { lantern { id broken } }', LANTERN_ROOT, 'The lantern is broken.'],
    'a missing non-null part' => ['fragment F on LanternLitWebhookEvent { lantern { id } }', ['litBy' => 'Robin'], 'Cannot return null for non-nullable field'],
]);

it('stores the rendered data as the payload data for the subscribed endpoints', function () {
    $this->travelTo(Carbon\CarbonImmutable::parse('2026-12-04 10:00:00.125'));
    Queue::fake([SendDelivery::class]);
    $team     = createTeamContextTeam('lanterns');
    $endpoint = createWebhookEndpoint($team);

    app(Webhooks::class)->dispatchGraphQL($team, GraphQLEventType::LANTERN_LIT, LANTERN_ROOT);

    $event = Event::query()->sole();
    expect($event->decodedPayload())->toBe([
        'id'          => 'event_' . $event->id,
        'type'        => 'lantern.lit',
        'timestamp'   => '2026-12-04T10:00:00.125Z',
        'api_version' => 'v1',
        'data'        => [
            'lantern' => ['id' => 'lan_1', 'color' => 'amber', 'team' => 'Lanterns'],
            'litBy'   => 'Robin',
        ],
    ]);
    expect(Delivery::query()->sole()->endpoint_id)->toBe($endpoint->id);
    Queue::assertPushed(SendDelivery::class, 1);
});

it('does not build the data when no endpoint receives the event', function () {
    Queue::fake([SendDelivery::class]);
    $renderer = Mockery::mock(PayloadRenderer::class);
    $renderer->shouldNotReceive('renderEvent');
    app()->instance(PayloadRenderer::class, $renderer);

    app(Webhooks::class)->dispatchGraphQL(createTeamContextTeam('lanterns'), GraphQLEventType::LANTERN_LIT, LANTERN_ROOT);

    expect(Event::query()->count())->toBe(0);
});

it('reports a payload that cannot be built instead of throwing at the caller', function () {
    Queue::fake([SendDelivery::class]);
    $team     = createTeamContextTeam('lanterns');
    createWebhookEndpoint($team);
    $reported = [];
    app(Illuminate\Contracts\Debug\ExceptionHandler::class)->reportable(function (WebhookPayloadException $e) use (&$reported) {
        $reported[] = $e->getMessage();

        return false;
    });

    app(Webhooks::class)->dispatchGraphQL($team, GraphQLEventType::LANTERN_LIT, ['litBy' => 'Robin']);

    expect(Event::query()->count())->toBe(0)
        ->and($reported)->toHaveCount(1);
});

it('records the rendered data within the transaction', function () {
    Queue::fake([SendDelivery::class]);
    $team = createTeamContextTeam('lanterns');
    createWebhookEndpoint($team);

    expect(app(Webhooks::class)->recordGraphQL($team, GraphQLEventType::LANTERN_LIT, LANTERN_ROOT))->toBe(RecordResult::RECORDED)
        ->and(Event::query()->sole()->decodedPayload()['data']['litBy'])->toBe('Robin');
});

it('validates the fragments of every event type', function () {
    $this->artisan('chief:webhooks:validate-documents')->assertSuccessful();
});

it('fails validating when a fragment does not fit the schema', function () {
    $this->mock(PayloadRenderer::class)->shouldReceive('validate')->andReturn(['Cannot query field "brightness".']);

    $this->artisan('chief:webhooks:validate-documents')->assertFailed()->expectsOutputToContain('lantern.lit');
});
