import { describe, test, expect } from 'bun:test';
import { openedSaid } from './opened-said';

describe('how long an opening took, as the person reads it', () => {
    test('Tim: the whole, then each step in seconds', () => {
        expect(openedSaid({ id: 'chat:node', title: 'Node Agent', at: '2026-12-10T08:00:00Z', tookMs: 41234, over: true, steps: [
            { what: 'morph', fromMs: 0, toMs: 300 },
            { what: 'who answers', fromMs: 300, toMs: 600 },
            { what: 'transcript', fromMs: 600, toMs: 41234 },
        ] })).toBe('opened in 41.2 s · morph 0.3 s · who answers 0.3 s · transcript 40.6 s');
    });
    test('Spike: an opening with no steps says only how long it took', () => {
        expect(openedSaid({ id: 'x', title: 'x', at: '', tookMs: 80, over: false, steps: [] })).toBe('opened in 0.1 s');
    });
});
