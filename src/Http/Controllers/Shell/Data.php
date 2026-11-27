<?php

namespace ChiefTools\SDK\Http\Controllers\Shell;

use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use ChiefTools\SDK\UI\Shell\ShellData;

/**
 * The shell of the app for shells rendered in the browser, such as after switching teams in a single page app.
 */
class Data
{
    public function __invoke(Request $request): JsonResponse
    {
        $shell = ShellData::provided($request) ?? abort(404);

        return response()->json(['data' => $shell->toArray()]);
    }
}
