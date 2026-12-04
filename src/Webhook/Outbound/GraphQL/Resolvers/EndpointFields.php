<?php

namespace ChiefTools\SDK\Webhook\Outbound\GraphQL\Resolvers;

use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use ChiefTools\SDK\Webhook\Outbound\Models\Delivery;
use ChiefTools\SDK\Webhook\Outbound\Models\Endpoint;
use ChiefTools\SDK\Webhook\Outbound\Stats\EndpointStats;
use ChiefTools\SDK\Webhook\Outbound\Enums\DeliveryStatus;

/**
 * The computed fields of `WebhookEndpoint`.
 */
final class EndpointFields
{
    public function __construct(
        private readonly EndpointStats $stats,
    ) {}

    public function previousSecretExpiresAt(Endpoint $endpoint): ?CarbonInterface
    {
        return $endpoint->hasActivePreviousSecret() ? $endpoint->previous_secret_expires_at : null;
    }

    /**
     * @param array{range?: string} $args
     *
     * @return array{attempts: int, succeeded: int, failed: int, successRate: float|null, averageMs: int|null, buckets: list<array{startsAt: \Carbon\CarbonImmutable, attempts: int, succeeded: int, failed: int, averageMs: int|null, maxMs: int|null}>}
     */
    public function stats(Endpoint $endpoint, array $args): array
    {
        $range  = array_key_exists($args['range'] ?? '', EndpointStats::RANGES) ? $args['range'] : '24h';
        $series = $this->stats->series($endpoint, $range);

        $attempts  = array_sum(array_column($series, 'attempts'));
        $succeeded = array_sum(array_column($series, 'succeeded'));
        // Only measured response times count, an attempt without a response has none to average
        $timed     = array_sum(array_column($series, 'timed'));
        $durations = array_sum(array_column($series, 'duration_sum'));

        return [
            'attempts'    => $attempts,
            'succeeded'   => $succeeded,
            'failed'      => $attempts - $succeeded,
            'successRate' => $attempts > 0 ? round($succeeded / $attempts * 100, 1) : null,
            'averageMs'   => $timed > 0 ? (int)round($durations / $timed) : null,
            'buckets'     => array_map(static fn (array $bucket): array => [
                'startsAt'  => $bucket['date'],
                'attempts'  => $bucket['attempts'],
                'succeeded' => $bucket['succeeded'],
                'failed'    => $bucket['failed'],
                'averageMs' => $bucket['avg_ms'],
                'maxMs'     => $bucket['max_ms'],
            ], $series),
        ];
    }

    /**
     * @param array{status?: string|null, eventType?: string|null} $args
     *
     * @return \Illuminate\Database\Eloquent\Builder<\ChiefTools\SDK\Webhook\Outbound\Models\Delivery>
     */
    public function deliveries(Endpoint $endpoint, array $args): Builder
    {
        return Delivery::query()
            ->where('endpoint_id', $endpoint->getKey())
            ->with('event:id,type,created_at')
            ->when(DeliveryStatus::tryFrom((string)($args['status'] ?? '')), static fn (Builder $query, DeliveryStatus $status) => $query->where('status', $status))
            ->when($args['eventType'] ?? null, static fn (Builder $query, string $type) => $query->whereHas('event', static fn (Builder $query) => $query->where('type', $type)))
            ->latest()
            ->orderByDesc('id');
    }
}
