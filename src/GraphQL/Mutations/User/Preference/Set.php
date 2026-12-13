<?php

namespace ChiefTools\SDK\GraphQL\Mutations\User\Preference;

class Set extends PreferenceMutation
{
    public function rules(): array
    {
        return [
            ...parent::rules(),
            'value' => 'required|bool',
        ];
    }

    public function mutate(): array
    {
        return $this->savePreference($this->nestedInput('key'), $this->nestedInput('value'));
    }
}
