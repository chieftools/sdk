<?php

namespace ChiefTools\SDK\Webhook\Outbound\Console;

use Illuminate\Console\Command;
use ChiefTools\SDK\Webhook\Outbound\Webhooks;
use ChiefTools\SDK\Webhook\Outbound\WebhookConfig;
use ChiefTools\SDK\Webhook\Outbound\Actions\SendTestEvent;
use ChiefTools\SDK\Webhook\Outbound\GraphQL\PayloadRenderer;
use ChiefTools\SDK\Webhook\Outbound\Contracts\GraphQLWebhookEventType;

/**
 * Checks that the GraphQL fragment of every webhook event fits the app's schema, so a renamed field breaks a test or
 * a CI run instead of a payload. Apps run it in a test: `$this->artisan('chief:webhooks:validate-documents')->assertSuccessful()`.
 */
class ValidatePayloadDocuments extends Command
{
    protected $signature   = 'chief:webhooks:validate-documents';
    protected $description = 'Check that the GraphQL fragments of the webhook payloads fit the schema.';

    public function handle(Webhooks $webhooks, PayloadRenderer $renderer): int
    {
        $problems = [];
        $checked  = 0;

        foreach ($webhooks->eventTypes() as $type) {
            if (!$type instanceof GraphQLWebhookEventType) {
                if (WebhookConfig::graphqlPayloads()) {
                    $problems[$type->value] = ['It does not implement ' . GraphQLWebhookEventType::class . ', while `chief.webhooks.payloads` is `graphql`.'];
                }

                continue;
            }

            $checked++;

            if (($errors = $renderer->validate($type->payloadType(), $type->payloadDocument())) !== []) {
                $problems[$type->value] = $errors;
            }
        }

        if (WebhookConfig::graphqlPayloads()) {
            $checked++;

            if (($errors = $renderer->validate(SendTestEvent::GRAPHQL_PAYLOAD_TYPE, SendTestEvent::graphqlDocument())) !== []) {
                $problems['webhook_endpoint.test'] = $errors;
            }
        }

        foreach ($problems as $type => $errors) {
            $this->components->error($type);
            $this->components->bulletList($errors);
        }

        if ($problems !== []) {
            return self::FAILURE;
        }

        $this->components->info("The payload fragments of {$checked} webhook " . str('event')->plural($checked) . ' fit the schema.');

        return self::SUCCESS;
    }
}
