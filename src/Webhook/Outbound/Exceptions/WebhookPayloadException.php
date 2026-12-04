<?php

namespace ChiefTools\SDK\Webhook\Outbound\Exceptions;

use Throwable;
use RuntimeException;

/**
 * A webhook payload could not be built with GraphQL: its fragment does not fit the schema, or resolving it failed.
 */
final class WebhookPayloadException extends RuntimeException
{
    /** @param list<string> $messages */
    public static function invalidDocument(string $payloadType, array $messages): self
    {
        return new self("The webhook payload fragment on [{$payloadType}] is invalid: " . implode(' ', $messages));
    }

    /** @param list<string> $messages */
    public static function failed(string $payloadType, array $messages, ?Throwable $previous = null): self
    {
        return new self("Building the webhook payload on [{$payloadType}] failed: " . implode(' ', $messages), previous: $previous);
    }
}
