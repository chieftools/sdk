<?php

it('returns the host of the CDN without a path', function () {
    expect(static_asset())->toBe('https://static.assets.chief.tools');
});

it('adds a version to icons', function (string $path) {
    expect(static_asset($path))->toBe('https://static.assets.chief.tools/icons/tny.svg?v=2');
})->with(['icons/tny.svg', '/icons/tny.svg']);

it('does not add a version to other files', function () {
    expect(static_asset('fonts/plex.woff2'))->toBe('https://static.assets.chief.tools/fonts/plex.woff2')
        ->and(static_asset('/og/tny/params/title.png?signature=abc'))->toBe('https://static.assets.chief.tools/og/tny/params/title.png?signature=abc');
});
