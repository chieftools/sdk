import {format, parseISO} from 'date-fns';

import type {StatsBucket} from './graphql';

const HEIGHT = 20;

/** Attempts per hour over the last day, on the endpoint's own scale: failed stacked on succeeded, a faint tick for an hour without any. */
export function Sparkline({buckets, className = ''}: {buckets: Array<Pick<StatsBucket, 'startsAt' | 'succeeded' | 'failed'>>; className?: string}) {
    const peak = Math.max(1, ...buckets.map(bucket => bucket.succeeded + bucket.failed));

    return (
        <svg
            viewBox={`0 0 ${Math.max(1, buckets.length)} ${HEIGHT}`}
            preserveAspectRatio="none"
            className={`block h-5 w-24 shrink-0 ${className}`}
            role="img"
            aria-label="Delivery attempts per hour over the last 24 hours"
        >
            {buckets.map((bucket, index) => {
                const succeeded = (bucket.succeeded / peak) * (HEIGHT - 1);
                const failed = (bucket.failed / peak) * (HEIGHT - 1);
                const total = bucket.succeeded + bucket.failed;

                return (
                    <g key={bucket.startsAt}>
                        <title>{`${format(parseISO(bucket.startsAt), 'HH:00')} · ${total === 0 ? 'no attempts' : `${bucket.succeeded} succeeded, ${bucket.failed} failed`}`}</title>
                        {/* The full column takes the hover, so thin bars still show their tooltip */}
                        <rect x={index} y={0} width={1} height={HEIGHT} fill="transparent" />
                        {total === 0 ? (
                            <rect x={index + 0.2} y={HEIGHT - 1} width={0.6} height={1} className="fill-zinc-300 dark:fill-white/15" />
                        ) : (
                            <>
                                {bucket.succeeded > 0 && (
                                    <rect x={index + 0.2} y={HEIGHT - succeeded} width={0.6} height={succeeded} className="fill-green-500 dark:fill-green-400" />
                                )}
                                {bucket.failed > 0 && (
                                    <rect x={index + 0.2} y={HEIGHT - succeeded - failed} width={0.6} height={failed} className="fill-red-500 dark:fill-red-400" />
                                )}
                            </>
                        )}
                    </g>
                );
            })}
        </svg>
    );
}

export type BarSeries = {
    /** The bucket's value of the series. */
    value: (bucket: StatsBucket) => number;
    label: string;
    /** The fill and the legend's swatch, such as `fill-green-500 dark:fill-green-400` and `bg-green-500 dark:bg-green-400`. */
    fill: string;
    swatch: string;
};

const CHART_HEIGHT = 120;

/**
 * Bars per time bucket, like the Livewire pages' charts: stacked series on top of each other (succeeded and failed), or
 * grouped series next to each other (average and slowest). Every bucket has a tooltip with its values, the axis shows
 * the first, middle and last bucket and the scale's top.
 */
export function BarChart({
    buckets,
    series,
    stacked = false,
    days = false,
    unit = '',
    label,
}: {
    buckets: StatsBucket[];
    series: BarSeries[];
    stacked?: boolean;
    days?: boolean;
    unit?: string;
    label: string;
}) {
    const totals = buckets.map(bucket => (stacked ? series.reduce((sum, item) => sum + item.value(bucket), 0) : Math.max(0, ...series.map(item => item.value(bucket)))));
    const peak = Math.max(1, ...totals);
    const width = 10;
    const bar = stacked ? 7 : 7 / series.length;
    const time = (bucket: StatsBucket) => format(parseISO(bucket.startsAt), days ? 'd MMM' : 'HH:mm');
    const tooltip = (bucket: StatsBucket) =>
        `${format(parseISO(bucket.startsAt), days ? 'd MMM' : 'd MMM, HH:mm')} · ${series.map(item => `${item.label} ${item.value(bucket).toLocaleString()}${unit}`).join(', ')}`;
    const ticks = buckets.length > 2 ? [0, Math.floor((buckets.length - 1) / 2), buckets.length - 1] : buckets.map((_, index) => index);

    return (
        <figure>
            <div className="flex gap-2">
                <div className="text-fg-subtle flex w-10 shrink-0 flex-col justify-between text-end text-[0.6875rem] leading-none tabular-nums" aria-hidden="true">
                    <span>
                        {Intl.NumberFormat(undefined, {notation: 'compact', maximumFractionDigits: 0}).format(peak)}
                        {unit}
                    </span>
                    <span>0</span>
                </div>
                <svg
                    viewBox={`0 0 ${Math.max(1, buckets.length) * width} ${CHART_HEIGHT}`}
                    preserveAspectRatio="none"
                    className="border-line block h-32 w-full border-b"
                    role="img"
                    aria-label={label}
                >
                    {[0.25, 0.5, 0.75].map(line => (
                        <line
                            key={line}
                            x1={0}
                            x2={buckets.length * width}
                            y1={CHART_HEIGHT * line}
                            y2={CHART_HEIGHT * line}
                            className="stroke-zinc-900/5 dark:stroke-white/5"
                            vectorEffect="non-scaling-stroke"
                        />
                    ))}
                    {buckets.map((bucket, index) => {
                        let offset = 0;

                        return (
                            <g key={bucket.startsAt}>
                                <title>{tooltip(bucket)}</title>
                                <rect x={index * width} y={0} width={width} height={CHART_HEIGHT} fill="transparent" />
                                {series.map((item, seriesIndex) => {
                                    const height = (item.value(bucket) / peak) * CHART_HEIGHT;
                                    const y = CHART_HEIGHT - height - (stacked ? offset : 0);
                                    const x = index * width + 1.5 + (stacked ? 0 : seriesIndex * bar);

                                    if (stacked) {
                                        offset += height;
                                    }

                                    return height > 0 ? <rect key={item.label} x={x} y={y} width={bar} height={height} className={item.fill} /> : null;
                                })}
                            </g>
                        );
                    })}
                </svg>
            </div>
            <div className="text-fg-subtle ms-12 mt-1 flex justify-between text-[0.6875rem]" aria-hidden="true">
                {ticks.map(index => (
                    <span key={index}>{buckets[index] ? time(buckets[index]) : ''}</span>
                ))}
            </div>
            <figcaption className="text-fg-muted mt-3 flex justify-center gap-4 text-xs">
                {series.map(item => (
                    <span key={item.label} className="inline-flex items-center gap-1.5">
                        <span className={`size-2.5 rounded-sm ${item.swatch}`} aria-hidden="true" />
                        {item.label}
                    </span>
                ))}
            </figcaption>
        </figure>
    );
}
