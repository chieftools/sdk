<?php

namespace ChiefTools\SDK\GraphQL\Mutations\User\Preference;

use Illuminate\Validation\Rule;
use ChiefTools\SDK\GraphQL\Mutations\Mutation;
use ChiefTools\SDK\GraphQL\Resolvers\UserPreferences;
use Nuwave\Lighthouse\Exceptions\AuthorizationException;

abstract class PreferenceMutation extends Mutation
{
    protected function execute(): array
    {
        if (!$this->context->request()?->routeIs('api.web') || $this->context->token() !== null || $this->guest()) {
            throw new AuthorizationException('Changing preferences requires an authenticated web session.');
        }

        return parent::execute();
    }

    public function rules(): array
    {
        return [
            'key' => ['required', Rule::in(array_keys($this->user()::getPreferences()))],
        ];
    }

    protected function savePreference(string $key, ?bool $value): array
    {
        $user = $this->user();

        if (($reason = $user->preferenceLockedReason($key)) !== null) {
            return $this->errorResponse(['key' => [$reason]]);
        }

        $user->setPreference($key, $value);
        $user->save();

        return ['preference' => UserPreferences::preference($user, $key, $user::getPreferences()[$key])];
    }
}
