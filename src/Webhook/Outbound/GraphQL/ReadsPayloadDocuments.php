<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL;

use RuntimeException;

/**
 * Reads the payload fragment of each case of a `\ChiefTools\SDK\Webhook\Outbound\Contracts\GraphQLWebhookEventType`
 * enum from `resources/graphql/webhooks/{type}.graphql`, like `resources/graphql/webhooks/certificate.changed.graphql`,
 * so the fragments are plain GraphQL files editors and tooling understand.
 *
 * @phpstan-require-implements \ChiefTools\SDK\Webhook\Outbound\Contracts\GraphQLWebhookEventType
 */
trait ReadsPayloadDocuments // @phpstan-ignore trait.unused (used by the event enums of apps)
{
    public function payloadDocument(): string
    {
        // Enums cannot have properties, so the documents read so far are kept here
        /** @var array<string, string> $documents */
        static $documents = [];

        $path = resource_path("graphql/webhooks/{$this->value}.graphql");

        if (!isset($documents[$path])) {
            $document = is_file($path) ? file_get_contents($path) : false;

            if ($document === false) {
                throw new RuntimeException("The payload fragment of the [{$this->value}] webhook event is missing, add it to [{$path}].");
            }

            $documents[$path] = $document;
        }

        return $documents[$path];
    }
}
