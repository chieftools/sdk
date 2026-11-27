<?php

namespace ChiefTools\SDK\UI\Shell;

use Closure;
use Illuminate\Support\Arr;

/**
 * The attributes that let the shell mark a menu item active in the browser, after a single page app navigated (see
 * `resources/js/shell/navigation.js`). Only items with a `match` get them, so other menus render exactly as before:
 * the attributes start with a space, so templates put them right after another attribute.
 */
final class MenuItemAttributes
{
    /**
     * The `data-shell-match` patterns of the item, and the classes its element swaps when it becomes (in)active.
     *
     * @param array<string, mixed>                    $item
     * @param \Closure(bool): array<array-key, mixed> $classes the element's `@class` array for an active and an inactive item
     */
    public static function link(array $item, Closure $classes): string
    {
        if (empty($item['match'])) {
            return '';
        }

        return ' data-shell-match="' . e(json_encode(Arr::wrap($item['match']), JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES)) . '"' . self::swap($item, $classes);
    }

    /**
     * The classes an element inside the item, such as its icon, swaps when the item becomes (in)active.
     *
     * @param array<string, mixed>                    $item
     * @param \Closure(bool): array<array-key, mixed> $classes
     */
    public static function swap(array $item, Closure $classes): string
    {
        if (empty($item['match'])) {
            return '';
        }

        $active   = explode(' ', Arr::toCssClasses($classes(true)));
        $inactive = explode(' ', Arr::toCssClasses($classes(false)));

        return ' data-shell-on="' . e(implode(' ', array_values(array_diff($active, $inactive)))) . '" data-shell-off="' . e(implode(' ', array_values(array_diff($inactive, $active)))) . '"';
    }
}
