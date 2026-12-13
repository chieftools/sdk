<?php

namespace ChiefTools\SDK\GraphQL\Resolvers;

use ChiefTools\SDK\Entities\User;
use ChiefTools\SDK\GraphQL\QueryResolver;

/**
 * @extends \ChiefTools\SDK\GraphQL\QueryResolver<\ChiefTools\SDK\Entities\User|null>
 */
class UserPreferences extends QueryResolver
{
    public function execute(): ?array
    {
        if ($this->root === null) {
            return null;
        }

        $settings = collect();

        foreach (User::getPreferences() as $key => $definition) {
            $settings->push(self::preference($this->root, $key, $definition));
        }

        if ($this->filled('only')) {
            $settings = $settings->whereIn('key', $this->input('only'));
        }

        if ($this->filled('categories')) {
            $settings = $settings->whereIn('category.key', $this->input('categories'));
        }

        return $settings->all();
    }

    /** @param array{string, string, string, bool, string} $definition */
    public static function preference(User $user, string $key, array $definition): array
    {
        [$name, $description, $icon, $default, $categoryKey] = $definition;

        $value           = $user->getPreference($key, -1);
        $changed         = $value !== -1;
        $category        = config("chief.preference_categories.{$categoryKey}");
        $category['key'] = $categoryKey;
        $description     = strip_tags($description);

        if (!$changed) {
            $value = $default;
        }

        return compact('key', 'name', 'description', 'default', 'value', 'changed', 'icon', 'category');
    }
}
