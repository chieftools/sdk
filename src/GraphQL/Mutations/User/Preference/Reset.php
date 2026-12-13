<?php

namespace ChiefTools\SDK\GraphQL\Mutations\User\Preference;

class Reset extends PreferenceMutation
{
    public function mutate(): array
    {
        return $this->savePreference($this->nestedInput('key'), null);
    }
}
