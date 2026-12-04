<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL;

use Closure;
use GraphQL\GraphQL;
use GraphQL\Error\Error;
use GraphQL\Type\Schema;
use GraphQL\Language\Parser;
use GraphQL\Error\SyntaxError;
use GraphQL\Type\SchemaConfig;
use Illuminate\Auth\AuthManager;
use ChiefTools\SDK\Entities\Team;
use Illuminate\Auth\RequestGuard;
use ChiefTools\SDK\GraphQL\Context;
use GraphQL\Language\AST\DocumentNode;
use GraphQL\Type\Definition\ObjectType;
use GraphQL\Validator\DocumentValidator;
use Nuwave\Lighthouse\Execution\ErrorPool;
use Nuwave\Lighthouse\Schema\SchemaBuilder;
use Nuwave\Lighthouse\Schema\Values\FieldValue;
use GraphQL\Language\AST\FragmentDefinitionNode;
use GraphQL\Language\AST\OperationDefinitionNode;
use Nuwave\Lighthouse\Execution\BatchLoader\BatchLoaderRegistry;
use ChiefTools\SDK\Webhook\Outbound\Contracts\GraphQLWebhookEventType;
use ChiefTools\SDK\Webhook\Outbound\Exceptions\WebhookPayloadException;

/**
 * Builds a webhook payload's `data` with GraphQL: the result of a fragment on a type of the app's Lighthouse schema,
 * resolved with a root value as that type's object, as the team (like a web session of the team, without token scopes).
 *
 * The fragment runs on a schema whose query root is the payload type, sharing the app's types and their resolvers,
 * so the payload is exactly what querying those fields returns. Code that reads the authenticated team, like
 * `authenticated_team()`, sees the team while the payload is built.
 */
class PayloadRenderer
{
    /** The guard that holds the team while a payload is built. */
    public const string GUARD = 'chief-webhook-payload';

    /** @var array<string, \GraphQL\Type\Schema> */
    private array $schemas = [];

    public function __construct(
        private readonly SchemaBuilder $schemaBuilder,
        private readonly AuthManager $auth,
    ) {}

    /**
     * The `data` of the event's payload, the result of its fragment with the root as the payload type's object.
     *
     * @throws \ChiefTools\SDK\Webhook\Outbound\Exceptions\WebhookPayloadException when the fragment is invalid or resolving it failed
     *
     * @return array<string, mixed>
     */
    public function renderEvent(Team $team, GraphQLWebhookEventType $type, mixed $root): array
    {
        return $this->render($team, $type->payloadType(), $type->payloadDocument(), $root);
    }

    /**
     * The result of the fragment on the payload type with the root as its object.
     *
     * @throws \ChiefTools\SDK\Webhook\Outbound\Exceptions\WebhookPayloadException when the fragment is invalid or resolving it failed
     *
     * @return array<string, mixed>
     */
    public function render(Team $team, string $payloadType, string $document, mixed $root): array
    {
        $query  = $this->query($payloadType, $document);
        $schema = $this->schema($payloadType);

        $errors = DocumentValidator::validate($schema, $query);

        if ($errors !== []) {
            throw WebhookPayloadException::invalidDocument($payloadType, self::messages($errors));
        }

        $context = new Context(null);
        $context->setUser($team);

        $result = $this->asTeam($team, static function () use ($schema, $query, $root, $context) {
            // Lighthouse keeps resolved arguments and batch loaders per field path for one execution, start clean
            self::forgetExecutionState();

            try {
                return GraphQL::executeQuery($schema, $query, $root, $context);
            } finally {
                self::forgetExecutionState();
            }
        });

        if ($result->errors !== []) {
            throw WebhookPayloadException::failed($payloadType, self::messages($result->errors), $result->errors[0]->getPrevious());
        }

        /** @var array<string, mixed> */
        return $result->data ?? [];
    }

    /**
     * Why the fragment does not fit the schema, nothing when it does.
     *
     * @return list<string>
     */
    public function validate(string $payloadType, string $document): array
    {
        try {
            return self::messages(DocumentValidator::validate($this->schema($payloadType), $this->query($payloadType, $document)));
        } catch (WebhookPayloadException $e) {
            return [$e->getMessage()];
        }
    }

    /**
     * An operation that spreads the fragment on the payload type, with the document's fragments after it.
     *
     * @throws \ChiefTools\SDK\Webhook\Outbound\Exceptions\WebhookPayloadException
     */
    private function query(string $payloadType, string $document): DocumentNode
    {
        try {
            $parsed = Parser::parse($document);
        } catch (SyntaxError $e) {
            throw WebhookPayloadException::invalidDocument($payloadType, [$e->getMessage()]);
        }

        $fragments = [];

        foreach ($parsed->definitions as $definition) {
            if ($definition instanceof OperationDefinitionNode) {
                throw WebhookPayloadException::invalidDocument($payloadType, ['It must only contain fragments, not operations.']);
            }

            if ($definition instanceof FragmentDefinitionNode && $definition->typeCondition->name->value === $payloadType) {
                $fragments[] = $definition->name->value;
            }
        }

        if (count($fragments) !== 1) {
            throw WebhookPayloadException::invalidDocument($payloadType, ["It must contain exactly one fragment on {$payloadType}."]);
        }

        try {
            return Parser::parse("{ ...{$fragments[0]} }\n{$document}");
        } catch (SyntaxError $e) {
            throw WebhookPayloadException::invalidDocument($payloadType, [$e->getMessage()]);
        }
    }

    /**
     * The app's schema with the payload type as its query root, built once per type.
     *
     * @throws \ChiefTools\SDK\Webhook\Outbound\Exceptions\WebhookPayloadException
     */
    private function schema(string $payloadType): Schema
    {
        if (isset($this->schemas[$payloadType])) {
            return $this->schemas[$payloadType];
        }

        $app = $this->schemaBuilder->schema();

        $root = $app->hasType($payloadType) ? $app->getType($payloadType) : null;

        if (!$root instanceof ObjectType) {
            throw WebhookPayloadException::invalidDocument($payloadType, ["The schema has no object type {$payloadType}."]);
        }

        return $this->schemas[$payloadType] = new Schema(
            (new SchemaConfig)
                ->setQuery($root)
                ->setDirectives($app->getDirectives())
                ->setTypeLoader(static fn (string $name) => $app->hasType($name) ? $app->getType($name) : null)
                // Every type, for the implementations of interfaces and members of unions the root does not reach
                ->setTypes(static fn (): array => array_values($app->getTypeMap())),
        );
    }

    /**
     * Runs the callback with the team as the authenticated user of the default guard, without the events of a login.
     *
     * @template T
     *
     * @param \Closure(): T $callback
     *
     * @return T
     */
    private function asTeam(Team $team, Closure $callback): mixed
    {
        if (config('auth.guards.' . self::GUARD) === null) {
            config(['auth.guards.' . self::GUARD => ['driver' => self::GUARD]]);

            // Holds only the user it is given, `setUser()` below, and fires no login events
            $this->auth->extend(self::GUARD, static fn (): RequestGuard => new RequestGuard(static fn () => null, request()));
        }

        $previous = $this->auth->getDefaultDriver();

        /** @var \Illuminate\Auth\RequestGuard $guard */
        $guard = $this->auth->guard(self::GUARD);
        $guard->setUser($team);

        $this->auth->shouldUse(self::GUARD);

        try {
            return $callback();
        } finally {
            $guard->forgetUser();

            $this->auth->shouldUse($previous);
        }
    }

    private static function forgetExecutionState(): void
    {
        BatchLoaderRegistry::forgetInstances();
        FieldValue::clear();
        app(ErrorPool::class)->clear();
    }

    /**
     * @param array<\GraphQL\Error\Error> $errors
     *
     * @return list<string>
     */
    private static function messages(array $errors): array
    {
        return array_values(array_map(static fn (Error $error): string => $error->getMessage(), $errors));
    }
}
