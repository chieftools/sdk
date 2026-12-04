import {useMutation} from '@apollo/client/react';
import {Badge, Button, Checkbox, Heading, Input, Radio, Text} from '@fluxui-dev/react';
import {useState} from 'react';

import {MutationForm, useMutationForm, useLoadOnce} from '../ui/Form';
import {ModalCard, ModalCloseButton} from '../ui/ModalCard';
import {FooterActions, Section} from '../ui/Section';

import {CREATE_ENDPOINT, UPDATE_ENDPOINT, type Endpoint, type EventType, type MutationStatus} from './graphql';

const ALL_EVENTS = '*';

/** Errors of single events (`events.0`) belong to the events field. */
function withEventErrors(status: MutationStatus | null | undefined): MutationStatus | null | undefined {
    return status && {...status, errors: status.errors?.map(error => (error.name.startsWith('events.') ? {...error, name: 'events'} : error))};
}

/** The event types by their heading, in the order the app lists them. */
function groupEventTypes(types: EventType[]): Array<[string, EventType[]]> {
    const groups = new Map<string, EventType[]>();

    for (const type of types) {
        groups.set(type.group, [...(groups.get(type.group) ?? []), type]);
    }

    return [...groups.entries()];
}

export type EndpointFormProps = {
    open: boolean;
    onClose: () => void;
    eventTypes: EventType[];
    /** The endpoint to edit, a new one is added without it. */
    endpoint?: Endpoint | null;
    /** After saving, with the saved endpoint. */
    onSaved: (endpoint: Endpoint) => void;
};

/** Adds an endpoint or edits one: its URL, description and the events it receives, all or a selection. */
export function EndpointForm({open, onClose, eventTypes, endpoint, onSaved}: EndpointFormProps) {
    const form = useMutationForm();
    const [url, setUrl] = useState('');
    const [description, setDescription] = useState('');
    const [mode, setMode] = useState<'all' | 'selected'>('all');
    const [events, setEvents] = useState<string[]>([]);
    const [create] = useMutation(CREATE_ENDPOINT);
    const [update] = useMutation(UPDATE_ENDPOINT);

    // The saved values when the modal opens, a new endpoint starts empty
    useLoadOnce(open ? (endpoint ?? {}) : null, open ? (endpoint?.id ?? 'new') : null, () => {
        setUrl(endpoint?.url ?? '');
        setDescription(endpoint?.description ?? '');
        setMode(!endpoint || endpoint.receivesAllEvents ? 'all' : 'selected');
        setEvents(endpoint && !endpoint.receivesAllEvents ? endpoint.events : []);
    });

    const save = async () => {
        let saved: Endpoint | null = null;
        const input = {url: url.trim(), description: description.trim() || null, events: mode === 'all' ? [ALL_EVENTS] : events};

        const ok = await form.submit(async () => {
            const response = endpoint
                ? (await update({variables: {input: {id: endpoint.id, ...input}}})).data?.response
                : (await create({variables: {input}, refetchQueries: ['chiefWebhookEndpoints']})).data?.response;

            saved = response?.endpoint ?? null;

            return withEventErrors(response?.status);
        });

        if (ok && saved) {
            onSaved(saved);
        }
    };

    return (
        <ModalCard open={open} onOpenChange={next => !next && onClose()} className="w-full max-w-2xl">
            <MutationForm form={form} fields={['url', 'description', 'events']} onSubmit={() => void save()}>
                <Section
                    heading={endpoint ? 'Edit endpoint' : 'Add endpoint'}
                    subheading={endpoint ? undefined : 'Its signing secret is shown right after you add it, and can be revealed again on its page.'}
                    actions={<ModalCloseButton onClick={onClose} />}
                    footer={
                        <FooterActions>
                            <Button variant="ghost" onClick={onClose}>
                                Cancel
                            </Button>
                            <Button type="submit" variant="primary">
                                {endpoint ? 'Save' : 'Add endpoint'}
                            </Button>
                        </FooterActions>
                    }
                >
                    <div className="space-y-5">
                        <Input
                            name="url"
                            type="url"
                            label="Endpoint URL"
                            description="Must use HTTPS and be reachable from the internet. Deliveries are POST requests with a JSON body."
                            placeholder="https://example.com/webhooks/chief"
                            className="font-mono"
                            autoComplete="off"
                            required
                            autoFocus
                            value={url}
                            onChange={event => setUrl(event.target.value)}
                            disabled={form.processing}
                        />
                        <Input
                            name="description"
                            label={
                                <>
                                    Description{' '}
                                    <Badge size="sm" className="ms-1">
                                        Optional
                                    </Badge>
                                </>
                            }
                            placeholder="What receives these events"
                            value={description}
                            onChange={event => setDescription(event.target.value)}
                            disabled={form.processing}
                        />
                        <div className="space-y-3">
                            <Radio.Group
                                name="events"
                                label="Events"
                                variant="segmented"
                                value={mode}
                                onValueChange={value => setMode(value === 'selected' ? 'selected' : 'all')}
                                description={mode === 'all' ? 'Every event, including ones added later.' : undefined}
                                disabled={form.processing}
                            >
                                <Radio value="all" label="All events" />
                                <Radio value="selected" label="Selected events" />
                            </Radio.Group>
                            {mode === 'selected' && (
                                // One group for every event, so choosing under one heading keeps the choices under the others
                                <Checkbox.Group
                                    aria-label="Events to receive"
                                    value={events}
                                    onValueChange={value => setEvents(value as string[])}
                                    disabled={form.processing}
                                    className="border-line max-h-80 space-y-4 overflow-y-auto rounded-lg border p-4"
                                >
                                    {groupEventTypes(eventTypes).map(([group, types]) => (
                                        <div key={group} className="space-y-2">
                                            <Heading size="base" level={3}>
                                                {group}
                                            </Heading>
                                            {types.map(type => (
                                                <Checkbox
                                                    key={type.type}
                                                    value={type.type}
                                                    label={<span className="font-mono">{type.type}</span>}
                                                    description={type.description}
                                                />
                                            ))}
                                        </div>
                                    ))}
                                    {eventTypes.length === 0 && <Text size="sm">There are no events to choose from.</Text>}
                                </Checkbox.Group>
                            )}
                        </div>
                    </div>
                </Section>
            </MutationForm>
        </ModalCard>
    );
}
