<?php

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use ChiefTools\SDK\Http\Middleware\MoveAccessTokenFromURLToHeader;

it('moves a string access token from the URL to the authorization header', function () {
    $request = Request::create('/export', 'GET', ['access_token' => 'ctp_token']);

    app(MoveAccessTokenFromURLToHeader::class)->handle($request, static fn (): Response => new Response);

    expect($request->bearerToken())->toBe('ctp_token');
});

it('ignores an access token given as an array', function () {
    $request = Request::create('/export', 'GET', ['access_token' => ['ctp_token']]);

    app(MoveAccessTokenFromURLToHeader::class)->handle($request, static fn (): Response => new Response);

    expect($request->headers->has('Authorization'))->toBeFalse();
});
