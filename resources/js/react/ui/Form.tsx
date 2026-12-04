import {Callout, FluxProvider} from '@fluxui-dev/react';
import {useCallback, useMemo, useState, type FormEvent, type ReactNode} from 'react';

/** The `status` our mutations return: whether it worked, and the validation errors by input name. */
export type MutationStatus = {success: boolean; errors?: Array<{name: string; messages?: string[] | null}> | null};

type Errors = Record<string, string[]>;

/** The messages of a mutation's validation errors as one sentence, empty when there are none. */
export function statusErrors(status: MutationStatus | null | undefined): string {
    return (status?.errors ?? []).flatMap(error => error.messages ?? []).join(' ');
}

/**
 * State for a form that saves with a mutation: `submit` runs it, and the `status.errors` it returns end up on the
 * Flux fields with the same `name` (through `<MutationForm>`). Errors without a field, such as `_`, show above the form.
 */
export function useMutationForm() {
    const [errors, setErrors] = useState<Errors>({});
    const [processing, setProcessing] = useState(false);

    const submit = useCallback(async (save: () => Promise<MutationStatus | null | undefined>): Promise<boolean> => {
        setProcessing(true);
        setErrors({});

        try {
            const status = await save();

            if (!status?.success) {
                setErrors(
                    Object.fromEntries(
                        (status?.errors ?? [{name: '_', messages: ['Something went wrong, please try again.']}]).map(error => [error.name, error.messages ?? []])
                    )
                );
            }

            return Boolean(status?.success);
        } catch {
            setErrors({_: ['Something went wrong, please try again.']});

            return false;
        } finally {
            setProcessing(false);
        }
    }, []);

    return {errors, processing, submit};
}

/**
 * Copies loaded data into a form's state once per item (`key`), so later cache updates (a subscription, a mutation that
 * returns the item, a refetch) don't wipe what the user typed. Runs while rendering, so the form never shows empty.
 */
export function useLoadOnce<T>(item: T | null | undefined, key: string | null | undefined, load: (item: T) => void): void {
    const [loaded, setLoaded] = useState<string | null>(null);

    if (item != null && key != null && loaded !== key) {
        setLoaded(key);
        load(item);
    }
}

export type MutationFormProps = {
    form: ReturnType<typeof useMutationForm>;
    onSubmit: () => void;
    /** The names of the form's fields; errors for other names show above the form. */
    fields: string[];
    children: ReactNode;
    className?: string;
};

/** A form whose Flux fields show the errors of `useMutationForm`, and whose submit button shows it is saving. */
export function MutationForm({form, onSubmit, fields, children, className}: MutationFormProps) {
    // FluxProvider takes hooks; new ones whenever the values change, which also re-renders the fields
    const useErrors = useMemo(() => () => form.errors, [form.errors]);
    const useProcessing = useMemo(() => () => form.processing, [form.processing]);
    const other = Object.entries(form.errors).filter(([name]) => !fields.includes(name));

    return (
        // Nested, so only these fields get the errors; the shell owns the theme, so no appearance handling here either
        <FluxProvider errors={useErrors} processing={useProcessing} appearance={false}>
            <form
                className={className}
                data-required-marks
                noValidate
                onSubmit={(event: FormEvent) => {
                    event.preventDefault();
                    onSubmit();
                }}
            >
                {other.length > 0 && <Callout variant="danger" heading="Could not save" text={other.flatMap(([, messages]) => messages).join(' ')} className="mb-4" />}
                {children}
            </form>
        </FluxProvider>
    );
}
