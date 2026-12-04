<?php

namespace ChiefTools\SDK\GraphQL\Directives;

use ChiefTools\SDK\GraphQL\Context;
use GraphQL\Type\Definition\ResolveInfo;
use Nuwave\Lighthouse\Schema\Values\FieldValue;
use ChiefTools\SDK\Webhook\Outbound\WebhookConfig;
use Nuwave\Lighthouse\Exceptions\DefinitionException;
use Nuwave\Lighthouse\Schema\Directives\BaseDirective;
use Nuwave\Lighthouse\Support\Contracts\FieldMiddleware;
use ChiefTools\SDK\GraphQL\Exceptions\MissingScopeException;

/**
 * Limits a field of the webhooks GraphQL API to tokens with the app's webhooks scope for that access, like
 * `certchief:webhooks:read`, see `WebhookConfig::scope()`. Sessions, which have no token, have every scope.
 */
class WebhookScopeDirective extends BaseDirective implements FieldMiddleware
{
    public function handleField(FieldValue $fieldValue): void
    {
        $access = $this->directiveArgValue('access');

        if (!in_array($access, ['read', 'write'], true)) {
            throw new DefinitionException("The 'access' argument of '@webhookScope' must be 'read' or 'write'.");
        }

        $fieldValue->wrapResolver(
            static fn (callable $resolver) => static function (mixed $root, array $args, Context $context, ResolveInfo $resolveInfo) use ($resolver, $access) {
                if (!$context->isAuthenticated()) {
                    return null;
                }

                $token = $context->token();
                $scope = WebhookConfig::scope() . ':' . $access;

                // Without a token the request is authenticated another way, like a session, which may do everything
                if ($token !== null && $token->cant($scope)) {
                    throw new MissingScopeException($resolveInfo->fieldName, [$scope], $token->scopes, allScopesRequired: true);
                }

                return $resolver($root, $args, $context, $resolveInfo);
            },
        );
    }

    public static function definition(): string
    {
        return /* @lang GraphQL */ <<<'SDL'
        """
        Limit field access to tokens with the app's webhooks scope for the given access, `{chief.webhooks.scope}:read` or
        `{chief.webhooks.scope}:write`, when authenticated with an access token.
        """
        directive @webhookScope(
            """
            The access the field needs: `read` or `write`.
            """
            access: String!
        ) on FIELD_DEFINITION
        SDL;
    }
}
