// 「[Opus 5.5] How long a chat took to open, from where it was opened: the page that opened it times it and」
// 「[Opus 5.5] tells the node, as one OpenTelemetry trace sent to the node's ix/otel (QNTX server/ix_otel.go).」
// 「[Opus 5.5] The node keeps each span as an attestation in the sender's store: subject qntx-web, predicate the span's name.」
//
// 「[Opus 5.5] One trace per opening:」
// 「[Opus 5.5]   chat.opened        from drawClaude being called to the transcript drawn at its newest line, and painted」
// 「[Opus 5.5]   chat.opened.asked  one per answer the node gave while it opened: path, status, this page's ms, the node's ms」
// 「[Opus 5.5] What the node took against what this page waited is the network and the phone, told apart by each answer.」

import { apiFetch, onAnswered, type Answered } from './client/http';
import { log, SEG } from './logger.ts';

/** How an opening ended: drawn at its newest line, or it failed, or the chat was left before either. */
export type Outcome = 'drawn' | 'failed' | 'left';

export interface Opening {
    /** Who answers was asked and the node said. */
    answered(): void;
    /** The transcript arrived. */
    read(): void;
    /** The transcript is drawn and the chat stands at its newest line: turns is how many it holds. */
    drawn(turns: number): void;
    /** The opening failed: why is what was said. */
    failed(why: string): void;
    /** The chat was left; an opening not yet ended ends here. */
    left(): void;
}

export const OTEL_TRACES = '/ix/otel/v1/traces';

/** An OTLP/JSON export, as the node's ix/otel reads it. */
export type Export = { resourceSpans: unknown[] };

function hexOf(bytes: number): string {
    const held = new Uint8Array(bytes);
    crypto.getRandomValues(held);
    // 「[Opus 5.5] A span is never all zero (the node refuses one).」
    if (held.every(b => b === 0)) held[0] = 1;
    return Array.from(held, b => b.toString(16).padStart(2, '0')).join('');
}

// 「[Opus 5.5] performance.now() as Unix nanoseconds, as OTLP/JSON writes them: a string.」
function nanosOf(at: number): string {
    return String(BigInt(Math.round((performance.timeOrigin + at) * 1e6)));
}

type Value = { stringValue: string } | { intValue: string } | { doubleValue: number };
const said = (key: string, value: string | number, whole = false): { key: string; value: Value } =>
    ({ key, value: typeof value === 'string' ? { stringValue: value } : whole ? { intValue: String(value) } : { doubleValue: value } });

const ms = (from: number, to: number | null) => (to === null ? -1 : Math.round((to - from) * 10) / 10);

/** Send an export to the node: what it answers that is not 200 is logged, never shown, never thrown. */
export function sendToNode(spans: Export): Promise<void> {
    return apiFetch(OTEL_TRACES, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(spans) })
        .then(async answer => {
            const body = await answer.text().catch(() => '');
            if (!answer.ok) log.warn(SEG.ELEMENT, `[chat opened] ix/otel answered ${answer.status}: ${body}`);
            else if (body.includes('rejected')) log.warn(SEG.ELEMENT, `[chat opened] ix/otel kept part of it: ${body}`);
        })
        .catch((err: unknown) => log.warn(SEG.ELEMENT, `[chat opened] ix/otel was not reached: ${err instanceof Error ? err.message : String(err)}`));
}

// 「[Opus 5.5] A paint after the frame that drew it: what the person sees, not what the page wrote.」
const painted = (then: () => void): void => {
    if (typeof requestAnimationFrame !== 'function') { then(); return; }
    requestAnimationFrame(() => requestAnimationFrame(() => then()));
};

/**
 * 「[Opus 5.5] Time the opening of the chat named chat: from now until it is drawn, failed or left.」
 * 「[Opus 5.5] Every answer the node gives meanwhile is part of it, whoever on the page asked.」
 */
export function timeOpening(chat: string | (() => string), send: (spans: Export) => Promise<void> = sendToNode, paint: (then: () => void) => void = painted): Opening {
    const started = performance.now();
    let answeredAt: number | null = null;
    let readAt: number | null = null;
    const asked: Answered[] = [];
    const stopHearing = onAnswered(answer => asked.push(answer));
    let ended = false;

    const end = (outcome: Outcome, at: number, extra: { key: string; value: Value }[]) => {
        if (ended) return;
        ended = true;
        stopHearing();
        const trace = hexOf(16);
        const root = hexOf(8);
        const spans = [{
            traceId: trace,
            spanId: root,
            name: 'chat.opened',
            kind: 1,
            startTimeUnixNano: nanosOf(started),
            endTimeUnixNano: nanosOf(at),
            attributes: [
                said('chat', typeof chat === 'function' ? chat() : chat),
                said('outcome', outcome),
                said('took.ms', ms(started, at)),
                said('who_answers.ms', ms(started, answeredAt)),
                said('transcript.ms', ms(started, readAt)),
                said('asked', asked.length, true),
                ...extra,
            ],
        }, ...asked.map(answer => ({
            traceId: trace,
            spanId: hexOf(8),
            parentSpanId: root,
            name: 'chat.opened.asked',
            kind: 3,
            startTimeUnixNano: nanosOf(answer.asked),
            endTimeUnixNano: nanosOf(answer.asked + answer.ms),
            attributes: [
                said('url.path', answer.path),
                said('http.response.status_code', answer.status, true),
                said('page.ms', Math.round(answer.ms * 10) / 10),
                said('node.ms', answer.node ?? -1),
            ],
        }))];
        const resource = {
            attributes: [
                said('service.name', 'qntx-web'),
                said('user_agent.original', typeof navigator === 'undefined' ? '' : navigator.userAgent),
            ],
        };
        void send({ resourceSpans: [{ resource, scopeSpans: [{ scope: { name: 'qntx-web/chat-opened' }, spans }] }] });
    };

    return {
        answered: () => { if (answeredAt === null) answeredAt = performance.now(); },
        read: () => { if (readAt === null) readAt = performance.now(); },
        drawn: (turns) => {
            const drawnAt = performance.now();
            paint(() => end('drawn', performance.now(), [said('turns', turns, true), said('drawn.ms', ms(started, drawnAt))]));
        },
        failed: (why) => end('failed', performance.now(), [said('why', why)]),
        left: () => end('left', performance.now(), []),
    };
}
