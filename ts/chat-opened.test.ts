import { describe, test, expect, mock, afterEach } from 'bun:test';
import { timeOpening, type Export } from './chat-opened';
import { apiFetch } from './client/http';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

const now = (then: () => void) => then();

function spansOf(sent: Export[]): any[] {
    return (sent[0].resourceSpans[0] as any).scopeSpans[0].spans;
}
const attr = (span: any, key: string) => {
    const v = span.attributes.find((a: any) => a.key === key)?.value;
    return v?.stringValue ?? v?.doubleValue ?? (v?.intValue !== undefined ? Number(v.intValue) : undefined);
};

describe('a chat opening is timed and told to the node', () => {
    test('Tim: opened and drawn, it sends one trace: the opening, and each answer the node gave meanwhile', async () => {
        globalThis.fetch = mock(async () => new Response('{}', { status: 200, headers: { 'Server-Timing': 'node;dur=3.5' } })) as any;
        const sent: Export[] = [];
        const opening = timeOpening('agents-lamplighter', async s => { sent.push(s); }, now);
        await apiFetch('/api/agents/q?harness=claude');
        opening.answered();
        await apiFetch('/api/agents/q/session?harness=claude');
        opening.read();
        opening.drawn(42);
        await apiFetch('/api/after-it-opened');

        expect(sent.length).toBe(1);
        const [root, ...asked] = spansOf(sent);
        expect(root.name).toBe('chat.opened');
        expect(attr(root, 'chat')).toBe('agents-lamplighter');
        expect(attr(root, 'outcome')).toBe('drawn');
        expect(attr(root, 'turns')).toBe(42);
        expect(attr(root, 'asked')).toBe(2);
        expect(attr(root, 'took.ms')).toBeGreaterThanOrEqual(attr(root, 'transcript.ms'));
        expect(attr(root, 'transcript.ms')).toBeGreaterThanOrEqual(attr(root, 'who_answers.ms'));
        expect(asked.map(s => attr(s, 'url.path'))).toEqual(['/api/agents/q?harness=claude', '/api/agents/q/session?harness=claude']);
        expect(asked.every(s => s.parentSpanId === root.spanId && s.traceId === root.traceId)).toBe(true);
        expect(attr(asked[1], 'node.ms')).toBe(3.5);
        expect(attr(asked[1], 'http.response.status_code')).toBe(200);
        expect(root.traceId).toMatch(/^[0-9a-f]{32}$/);
        expect(root.spanId).toMatch(/^[0-9a-f]{16}$/);
        expect(BigInt(root.endTimeUnixNano) >= BigInt(root.startTimeUnixNano)).toBe(true);
        const service = (sent[0].resourceSpans[0] as any).resource.attributes.find((a: any) => a.key === 'service.name');
        expect(service.value.stringValue).toBe('qntx-web');
    });

    test('Spike: a chat left before it was drawn is told as left, once, and nothing after it counts', () => {
        const sent: Export[] = [];
        const opening = timeOpening('chat', async s => { sent.push(s); }, now);
        opening.left();
        opening.drawn(1);
        opening.failed('late');
        expect(sent.length).toBe(1);
        const [root] = spansOf(sent);
        expect(attr(root, 'outcome')).toBe('left');
        expect(attr(root, 'transcript.ms')).toBe(-1);
    });

    test('Spike: a failed opening says why', () => {
        const sent: Export[] = [];
        const opening = timeOpening('chat', async s => { sent.push(s); }, now);
        opening.failed('/api/agents/q: HTTP 502');
        expect(attr(spansOf(sent)[0], 'why')).toBe('/api/agents/q: HTTP 502');
    });

    test('Jenny: drawn is told once it is painted, and a chat left before the paint is told as left', () => {
        const sent: Export[] = [];
        let paint: (() => void) | null = null;
        const opening = timeOpening('chat', async s => { sent.push(s); }, then => { paint = then; });
        opening.drawn(3);
        expect(sent.length).toBe(0);
        opening.left();
        paint!();
        expect(sent.length).toBe(1);
        expect(attr(spansOf(sent)[0], 'outcome')).toBe('left');
    });
});
