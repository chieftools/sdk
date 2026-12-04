import {Tooltip} from '@fluxui-dev/react';
import {formatDistanceToNowStrict, parseISO} from 'date-fns';
import {useEffect, useState, type ReactNode} from 'react';

import {formatFull} from './RelativeTime';

/** Re-renders every minute, so relative times stay correct while a page stays open. */
function useMinuteTick() {
    const [, setTick] = useState(0);

    useEffect(() => {
        const interval = window.setInterval(() => setTick(tick => tick + 1), 60_000);

        return () => window.clearInterval(interval);
    }, []);
}

/**
 * A moment as `in 3 months` / `5 days ago` with the full date and time on hover, or as the full date when the member
 * prefers absolute dates. Unlike `RelativeTime` it stays relative further away, which is what matters for expiry dates.
 * `label` goes before the date in the tooltip, such as "Expires".
 */
export function Timestamp({value, absolute = false, label, className}: {value: string; absolute?: boolean; label?: ReactNode; className?: string}) {
    useMinuteTick();

    const full = formatFull(value);

    if (absolute) {
        const time = (
            <time dateTime={value} className={className}>
                {full}
            </time>
        );

        return label ? <Tooltip content={label}>{time}</Tooltip> : time;
    }

    return (
        <Tooltip
            content={
                label ? (
                    <>
                        {label}: {full}
                    </>
                ) : (
                    full
                )
            }
        >
            <time dateTime={value} className={className}>
                {formatDistanceToNowStrict(parseISO(value), {addSuffix: true})}
            </time>
        </Tooltip>
    );
}
