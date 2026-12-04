<?php

namespace ChiefTools\SDK\Webhook\Outbound\Contracts;

/**
 * An event whose payload `data` is built with GraphQL: the result of a fragment on a type in the app's schema, sent
 * with `\ChiefTools\SDK\Webhook\Outbound\Webhooks::dispatchGraphQL()`. Receivers find what the payload holds in the
 * schema they already query, and the webhooks API lists each event's type and fragment.
 *
 * `\ChiefTools\SDK\Webhook\Outbound\GraphQL\ReadsPayloadDocuments` reads the fragments from `resources/graphql/webhooks`.
 */
interface GraphQLWebhookEventType extends WebhookEventType
{
    /** The object type in the app's schema the payload's `data` is a result of, like `CertificateChangedWebhookEvent`. */
    public function payloadType(): string;

    /**
     * The GraphQL fragment on `payloadType()` whose result is the payload's `data`, like
     * `fragment CertificateChanged on CertificateChangedWebhookEvent { domain { id } }`. More fragments may follow
     * for the main one to spread.
     */
    public function payloadDocument(): string;
}
