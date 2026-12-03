import { describe, expect, test } from 'bun:test';
import type { Opening } from '@teranos/elements';
import { keepOpening, type Kept } from './openings';

// "App knows about battery usage and reports it. Live"
// 「[Opus 5.5] Every opening of an element leaves, as the phone's power does: how long it took, and each step.」
// 「[Opus 5.5] One over the limit is an issue, so it is in the list of what is wrong without anyone being embarrassed first.」

function kept(): { said: Kept[]; sink: (kept: Kept) => void } {
    const said: Kept[] = [];
    return { said, sink: (k) => { said.push(k); } };
}

// 「[Opus 5.5] What the phone showed, as the element would have said it: 6s with no tabs, 10s more on "Asking the node who answers…".」
const PHONE: Opening = {
    id: 'chat:node-agent', title: 'Node Agent', at: '2026-11-28T13:19:35.000Z', tookMs: 16180, over: true,
    steps: [
        { what: 'morph', fromMs: 0, toMs: 470 },
        { what: 'body', fromMs: 470, toMs: 471 },
        { what: 'harnesses', fromMs: 2, toMs: 6012 },
        { what: 'who answers', fromMs: 6013, toMs: 6100 },
        { what: 'transcript', fromMs: 6101, toMs: 16180 },
    ],
};

describe('Tim', () => {
    test('an opening is how long it took, under the element it was', () => {
        const { said, sink } = kept();
        keepOpening({ ...PHONE, tookMs: 900, over: false }, sink);
        expect(said[0]).toEqual({ kind: 'distribution', name: 'element.opening', value: 900, unit: 'millisecond', attributes: { 'element.id': 'chat:node-agent', 'element.title': 'Node Agent', 'opening.over': false } });
    });

    test('each step is how long it took, under its name', () => {
        const { said, sink } = kept();
        keepOpening(PHONE, sink);
        const steps = said.filter(k => k.kind === 'distribution' && k.name === 'element.opening.step');
        expect(steps.map(k => k.kind === 'distribution' && [k.attributes['opening.step'], k.value])).toEqual([
            ['morph', 470], ['body', 1], ['harnesses', 6010], ['who answers', 87], ['transcript', 10079],
        ]);
    });
});

describe('Spike', () => {
    test('an opening within the limit is no issue', () => {
        const { said, sink } = kept();
        keepOpening({ ...PHONE, tookMs: 900, over: false }, sink);
        expect(said.some(k => k.kind === 'issue')).toBe(false);
    });
});

describe('Jenny', () => {
    test('an opening over the limit is an issue of its element, saying each step', () => {
        const { said, sink } = kept();
        keepOpening(PHONE, sink);
        const issue = said.find(k => k.kind === 'issue')!;
        expect(issue).toEqual({
            kind: 'issue',
            message: 'Node Agent took 16180ms to open',
            // 「[Opus 5.5] One issue per element, however many times it was slow.」
            fingerprint: ['element.opening.over', 'chat:node-agent'],
            extra: { at: PHONE.at, steps: 'morph 0–470, body 470–471, harnesses 2–6012, who answers 6013–6100, transcript 6101–16180' },
        });
    });
});
