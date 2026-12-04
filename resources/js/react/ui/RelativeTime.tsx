import {Tooltip} from '@fluxui-dev/react';
import {differenceInDays, format, formatDistanceToNowStrict, isThisYear, parseISO} from 'date-fns';
import {useEffect, useState} from 'react';

/** `27 Nov 2026, 22:52`, unambiguous unlike `27-11`. */
export function formatFull(value: string): string {
    const date = parseISO(value);

    return format(date, isThisYear(date) ? 'd MMM, HH:mm' : 'd MMM yyyy, HH:mm');
}

/** Re-renders every minute, so relative times stay correct while a page stays open. */
function useMinuteTick() {
    const [, setTick] = useState(0);

    useEffect(() => {
        const interval = window.setInterval(() => setTick(tick => tick + 1), 60_000);

        return () => window.clearInterval(interval);
    }, []);
}

/** `5 minutes ago` for the last week and the date before that, with the full date and time on hover. */
export function RelativeTime({value}: {value: string}) {
    useMinuteTick();

    const date = parseISO(value);
    const text =
        Math.abs(differenceInDays(new Date(), date)) < 7 ? formatDistanceToNowStrict(date, {addSuffix: true}) : format(date, isThisYear(date) ? 'd MMM' : 'd MMM yyyy');

    return (
        <Tooltip content={formatFull(value)}>
            <time dateTime={value}>{text}</time>
        </Tooltip>
    );
}
