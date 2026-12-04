<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Resolvers;

use stdClass;
use ChiefTools\SDK\Webhook\Outbound\Models\Attempt;

/**
 * The request and response fields of `WebhookAttempt`.
 */
final class AttemptFields
{
    /** The headers as an object, so no headers is `{}` and not `[]`. */
    public function requestHeaders(Attempt $attempt): stdClass
    {
        return (object)($attempt->request_headers ?? []);
    }

    /** @return array{status: int, headers: \stdClass, body: string|null, truncated: bool}|null */
    public function response(Attempt $attempt): ?array
    {
        if ($attempt->response_status === null) {
            return null;
        }

        return [
            'status'    => $attempt->response_status,
            'headers'   => (object)($attempt->response_headers ?? []),
            'body'      => $attempt->response_body,
            'truncated' => $attempt->response_truncated,
        ];
    }
}
