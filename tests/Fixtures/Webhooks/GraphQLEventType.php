<?php

namespace Tests\Fixtures\Webhooks;

use ChiefTools\SDK\Webhook\Outbound\Contracts\GraphQLWebhookEventType;

enum GraphQLEventType: string implements GraphQLWebhookEventType
{
    case LANTERN_LIT = 'lantern.lit';

    public function group(): string
    {
        return 'Lanterns';
    }

    public function description(): string
    {
        return 'A lantern was lit.';
    }

    public function payloadType(): string
    {
        return 'LanternLitWebhookEvent';
    }

    public function payloadDocument(): string
    {
        return <<<'GRAPHQL'
            fragment LanternLit on LanternLitWebhookEvent {
                lantern {
                    ...LanternFields
                }
                litBy
            }

            fragment LanternFields on Lantern {
                id
                color
                team
            }
            GRAPHQL;
    }
}
