<?php

namespace ChiefTools\SDK\UI\Shell;

use Illuminate\Http\Request;

/**
 * Defines what the shell of an app shows, in PHP, so the Blade shell and shells rendered in the browser (which get it
 * from the `chief.shell.data` route or the `chief::partial.shell.data` view) show the same thing.
 *
 * Register the implementation in `chief.shell.provider`. The Blade shell gets the same variables when the app's menu
 * partial includes `chief::partial.menu` with `ShellData::providedViewData()` as its data.
 */
interface ShellProvider
{
    /**
     * The variables of the shell for the request, the keys `ShellData::fromViewData()` takes.
     *
     * Menu items can have a `match` with one or more `Request::is()` patterns instead of an `active` flag, so shells
     * rendered in the browser can tell the active item from the URL as they navigate.
     *
     * @return array<string, mixed>
     */
    public function shell(Request $request): array;
}
