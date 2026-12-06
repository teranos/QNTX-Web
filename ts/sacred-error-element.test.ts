/**
 * 「[Opus 5.5] Sacred Error element — what failed, by who sent it, each one opened whole.」
 *
 * 「[Opus 5.5] Personas: Tim (happy path), Spike (edge cases), Jenny (complex scenarios).」
 */

import { describe, test, expect } from 'bun:test';
import { drawErrors, fromKept, type Kept } from './sacred-error-element';
import type { Does } from './ground-element';
import type { TranscriptRead, Turn } from './components/element/transcript-element';

const NOW = Date.parse('2026-12-05T01:30:00Z');

function kept(key: string, source: string, title: string, last: string, count = 1, hours: Record<string, number> = { [last.slice(0, 13)]: count }): Kept {
    return { key, count, first_seen: last, last_seen: last, hours, error: { id: key, severity: 'warn', context: { surface: 'qntx' }, title, why: `why ${title}`, at: last, source, location: `${source}.go:1` } };
}

const fromQntx = kept('k1', 'qntx', 'no live grant', '2026-12-05T01:00:00Z', 3015, { '2026-12-04T23': 1000, '2026-12-05T00': 2000, '2026-12-05T01': 15 });
const fromQntxToo = kept('k2', 'qntx', 'no installation', '2026-12-04T20:00:00Z', 2);
// 「[Opus 5.5] The Error as error.proto shapes it: who sent it is the first link of its chain.」
const fromLaye: Kept = {
    key: 'k3', count: 4, first_seen: '2026-12-04T22:00:00Z', last_seen: '2026-12-04T22:00:00Z', hours: { '2026-12-04T22': 4 },
    error: { id: 'laye-1', severity: 'SEVERITY_ERROR', title: 'the peer did not answer', surface: 'laye', chain: [{ source: 'laye', location: 'etcd.rs:211', message: 'i/o timeout' }] },
};

const does: Does = {
    started: '2026-12-04T21:58:00Z', left: 0, watches: [], news: [],
    failed: [{ at: '2026-12-04T21:00:00Z', error: 'ci.watch: stopped waiting on main', execution_id: 'rearm:p-0' }],
};

function turn(speaker: string, text: string, of: string): Turn {
    return { at: '2026-12-04T19:00:00Z', speaker, text, of };
}

const failing: TranscriptRead = {
    session: 's-9-of-a-session', subjects: ['user/QNTX:main'], folded: 0, model: '', effort: '',
    started: '2026-12-04T18:00:00Z', ended: '2026-12-04T19:30:00Z',
    turns: [turn('error', 'server_error: API Error: Unable to connect', 'ground:payload:StopFailure:9')],
};

function drawn() {
    const body = document.createElement('div');
    return { body, errors: drawErrors(body, () => NOW) };
}

const texts = (body: HTMLElement, selector: string) => [...body.querySelectorAll(selector)].map(el => el.textContent ?? '');

describe('Sacred Error - Tim', () => {
    // "i care about where an error came from in the same way i do projects in sentry"
    test('each sender is a line at the top, with how often it failed', () => {
        const { body, errors } = drawn();
        errors.kept([fromQntx, fromQntxToo, fromLaye]);
        expect(texts(body, '.se-project-name')).toEqual(['laye', 'qntx']);
        expect(texts(body, '.se-project .se-count')).toEqual(['4×', '3,017×']);
        expect(body.querySelectorAll('.se-project .se-spark svg')).toHaveLength(2);
    });

    // "i do not believe we need to say error, why, where, at, a million times."
    test('a row is what failed and why, with no labels', () => {
        const { body, errors } = drawn();
        errors.kept([fromQntx]);
        expect(texts(body, '.se-title')).toEqual(['no live grant']);
        expect(texts(body, '.se-why')).toEqual(['why no live grant']);
        expect(texts(body, '.se-when')).toEqual(['3,015× · 30m ago']);
        expect(body.textContent).not.toContain('error:');
        expect(body.textContent).not.toContain('qntx.go:1');
    });

    // "clicking on an error should open it up inside of the view, it becomes the whole element inside of it."
    // "when opened i want to see the event timeline (as a wide sparkline)"
    test('an error pressed is the whole element, with its timeline, and goes back', () => {
        const { body, errors } = drawn();
        errors.kept([fromQntx, fromLaye]);
        body.querySelector<HTMLElement>('.se-row')!.click();
        expect(body.querySelector('.se-open-title')?.textContent).toBe('no live grant');
        expect(body.querySelector('.se-timeline svg')).not.toBeNull();
        expect(body.querySelectorAll('.se-row')).toHaveLength(0);
        expect(body.textContent).toContain('qntx.go:1');
        body.querySelector<HTMLElement>('.se-back')!.click();
        expect(body.querySelectorAll('.se-row')).toHaveLength(2);
    });

    // "and a big one is being able to filter per dsn sender"
    test('a sender pressed shows only its errors, and pressed again shows all', () => {
        const { body, errors } = drawn();
        errors.kept([fromQntx, fromQntxToo, fromLaye]);
        const laye = () => [...body.querySelectorAll<HTMLElement>('.se-project')].find(p => p.textContent?.startsWith('laye'))!;
        laye().click();
        expect(texts(body, '.se-title')).toEqual(['the peer did not answer']);
        laye().click();
        expect(body.querySelectorAll('.se-row')).toHaveLength(3);
    });
});

describe('Sacred Error - Spike', () => {
    // "yes, that i what i am saying why cant they be goverened by the same css essentially?"
    test('a title is drawn in its severity, read from either shape', () => {
        const { body, errors } = drawn();
        errors.kept([fromQntx, fromLaye]);
        expect([...body.querySelectorAll('.se-title')].map(t => t.className)).toEqual(['se-title se-warn', 'se-title se-error']);
    });

    // 「[Opus 5.5] Spike: an Error in the shape before error.proto, and in the shape of it, both name their sender.」
    test('the sender is read from either shape', () => {
        expect(fromKept(fromQntx).project).toBe('qntx');
        expect(fromKept(fromLaye).project).toBe('laye');
        expect(fromKept(fromLaye).why).toBe('i/o timeout');
    });

    test('nothing failed is said', () => {
        const { body, errors } = drawn();
        errors.kept([]);
        expect(body.textContent).toContain('Nothing failed.');
    });

    // 「[Opus 5.5] Spike: what the node did not answer is said, and nothing of it is drawn.」
    test('an unread answer is said', () => {
        const { body, errors } = drawn();
        errors.unkept('/api/errors: HTTP 404');
        expect(body.textContent).toContain('/api/errors: HTTP 404');
    });
});

describe('Sacred Error - Jenny', () => {
    // 「[Opus 5.5] Jenny: what Ground found is its own sender, at the time it failed, and opens its session.」
    test('what Ground found is the ground sender', () => {
        const { body, errors } = drawn();
        const chosen: string[] = [];
        errors.does(does);
        errors.read([failing], id => chosen.push(id));
        expect(texts(body, '.se-project-name')).toEqual(['ground']);
        expect(texts(body, '.se-title')).toEqual(['ci.watch failed', 'server_error']);
        expect(texts(body, '.se-when')[0]).toContain('4h');
        [...body.querySelectorAll<HTMLElement>('.se-row')][1].click();
        body.querySelectorAll<HTMLElement>('.se-back')[1].click();
        expect(chosen).toEqual(['s-9-of-a-session']);
    });

    // 「[Opus 5.5] Jenny: the same answer again draws nothing again, so a line being read stays.」
    test('an answer that changed nothing is not drawn again', () => {
        const { body, errors } = drawn();
        errors.kept([fromQntx]);
        const before = body.querySelector('.se-row');
        errors.kept([fromQntx]);
        expect(body.querySelector('.se-row')).toBe(before);
    });
});
