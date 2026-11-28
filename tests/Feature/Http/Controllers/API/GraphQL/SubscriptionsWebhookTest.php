<?php

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Nuwave\Lighthouse\Subscriptions\BroadcastDriverManager;
use ChiefTools\SDK\Http\Controllers\API\GraphQL\SubscriptionsWebhook;

beforeEach(function () {
    config()->set('chief.graphql.subscriptions.webhook_secret', 'webhook-secret');
});

it('passes a request with the configured secret to the broadcaster', function () {
    $broadcastManager = Mockery::mock(BroadcastDriverManager::class);
    $broadcastManager->shouldReceive('hook')->once()->andReturn(new Response('hooked'));

    $response = (new SubscriptionsWebhook($broadcastManager))(Request::create('/webhook', 'POST', ['secret' => 'webhook-secret']));

    expect($response->getContent())->toBe('hooked');
});

it('rejects a request with an invalid secret', function (mixed $secret) {
    $broadcastManager = Mockery::mock(BroadcastDriverManager::class);
    $broadcastManager->shouldNotReceive('hook');

    expect(fn () => (new SubscriptionsWebhook($broadcastManager))(Request::create('/webhook', 'POST', ['secret' => $secret])))
        ->toThrow(fn (HttpException $exception) => expect($exception->getStatusCode())->toBe(401));
})->with([
    'wrong secret'   => ['other-secret'],
    'array secret'   => [['webhook-secret']],
    'missing secret' => [null],
]);
