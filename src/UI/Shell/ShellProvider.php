<?php

namespace ChiefTools\SDK\UI\Shell;

use Illuminate\Http\Request;

/**
 * Defines what the shell of an app shows, in PHP instead of in the app's menu partial.
 *
 * Register the implementation in `chief.shell.provider`. The Blade shell gets the same variables when the app's menu
 * partial includes `chief::partial.menu` with `ShellData::providedViewData()` as its data.
 */
interface ShellProvider
{
    /**
     * The variables of the shell for the request, the keys `ShellData::fromViewData()` takes.
     *
     * Menu items can have a `match` with one or more `Request::is()` patterns instead of an `active` flag, so the shell
     * can also mark the active item after a single page app inside it navigated.
     *
     * @return array<string, mixed>
     */
    public function shell(Request $request): array;
}
