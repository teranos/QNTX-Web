/**
 * 「[Opus 5.5] Sacred Error element — what failed, each one whole, in an element of its own.」
 *
 * 「[Opus 5.5] Personas: Tim (happy path), Spike (edge cases), Jenny (complex scenarios).」
 */

import { describe, test, expect } from 'bun:test';
import { drawErrors } from './sacred-error-element';
import type { Does } from './ground-element';
import type { TranscriptRead, Turn } from './components/element/transcript-element';

let nth = 0;

function turn(speaker: string, text: string, of = ''): Turn {
    nth++;
    return { at: `2026-10-03T12:00:${String(nth % 60).padStart(2, '0')}Z`, speaker, text, of: of || `a-${nth}` };
}

function session(id: string, subjects: string[], turns: Turn[]): TranscriptRead {
    return {
        session: id, subjects, turns, folded: 0, model: 'claude-opus-5-5', effort: 'xhigh',
        started: '2026-10-03T12:00:00Z', ended: '2026-10-03T13:00:00Z',
    };
}

const held = session('s-1', ['user/QNTX:main'], [
    turn('human', 'Build QNTX here'),
    turn('assistant', 'QNTX builds here.'),
]);

const said = 'API Error: Unable to connect to API (ENOTFOUND)\n\nRequest ID: req-1';
const failing = session('s-9', ['grove', 'user/QNTX:main'], [
    turn('human', 'Performing ritual grove, rite 1 of 3: built. Nothing is asked of you'),
    turn('rite', 'built halt 2', 'ritual:rite:grove-2:built:9'),
    turn('error', `server_error: ${said}`, 'ground:payload:StopFailure:9'),
]);

const does: Does = {
    started: '2026-10-03T21:58:00Z',
    left: 3,
    watches: [],
    news: [
        { id: 'p-2:watching', name: 'ci', note: 'watching main 9f3c1aa 2 runs', symbol: '+', waiting: true, at: '2026-10-03T22:10:00Z', on_row: true },
        { id: 'p-1:162d82f', name: 'ci', note: 'failure main 162d82f 1/4', symbol: '!', waiting: false, at: '2026-10-03T22:05:00Z', on_row: false },
    ],
    failed: [],
};

function drawn() {
    const body = document.createElement('div');
    return { body, errors: drawErrors(body) };
}

// 「[Opus 5.5] What the one render drew of each failure: its title, and every line it says why and where in.」
const blocks = (body: HTMLElement) => [...body.querySelectorAll<HTMLElement>('.gr-core sacred-error')];
const titles = (body: HTMLElement) => blocks(body).map(block => block.shadowRoot?.querySelector('.title')?.textContent);
const whys = (body: HTMLElement) => blocks(body).flatMap(block => [...(block.shadowRoot?.querySelectorAll('.why') ?? [])].map(why => why.textContent));

describe('Sacred Error - Tim', () => {
    // "BUT ITS SACRED"
    test('what failed is said whole, through the one render', () => {
        const { body, errors } = drawn();
        const chosen: string[] = [];
        errors.read([held, failing], id => chosen.push(id));
        errors.does({ ...does, failed: [{ at: '2026-10-03T22:00:00Z', error: 'ci.watch: stopped waiting on main@162d82f: context canceled', execution_id: 'rearm:p-0' }] });

        expect(titles(body)).toContain('server_error');
        expect(titles(body)).toContain('rite built halted');
        expect(titles(body)).toContain('ci.watch failed');
        expect(titles(body)).toContain('ci failure main 162d82f 1/4');
        expect(whys(body)).toContain(said);
        expect(whys(body)).toContain('code 2');
        expect(whys(body)).toContain('ci.watch: stopped waiting on main@162d82f: context canceled');

        const opens = [...body.querySelectorAll<HTMLElement>('.gr-core .gr-err-open')];
        expect(opens.map(open => open.textContent)).toEqual(['open session s-9', 'open session s-9']);
        opens[0].click();
        expect(chosen).toEqual(['s-9']);
    });

    // "YES, TAKE SACRED-ERROR'S OWN RENDER"
    test('a failure dismissed is hidden, and brought back', () => {
        const { body, errors } = drawn();
        errors.read([failing], () => {});
        const block = blocks(body)[0];
        const back = block.parentElement!.querySelector<HTMLElement>('.sacred-back')!;
        expect(back.hidden).toBe(true);

        block.shadowRoot!.querySelector<HTMLElement>('.dismiss')!.click();
        expect(block.hidden).toBe(true);
        expect(back.hidden).toBe(false);

        back.click();
        expect(block.hidden).toBe(false);
        expect(back.hidden).toBe(true);
    });
});

describe('Sacred Error - Spike', () => {
    // 「[Opus 5.5] Spike: nothing failing is said, not left as an empty fire.」
    test('nothing failed is said', () => {
        const { body, errors } = drawn();
        errors.read([held], () => {});
        errors.does({ ...does, news: [does.news[0]] });
        expect(blocks(body)).toHaveLength(0);
        expect(body.querySelector('.gr-core')?.textContent).toContain('Nothing read here failed');
    });

    // 「[Opus 5.5] Spike: the core is drawn and carries its limitations before anything is read.」
    test('the core has its plate and says what it cannot', () => {
        const { body } = drawn();
        expect(body.querySelector('.gr-core svg.gr-plate')).not.toBeNull();
        expect(body.querySelectorAll('.gr-core .gr-limit')).toHaveLength(2);
    });

    // 「[Opus 5.5] Spike: a node that did not answer leaves no failure of its last answer burning.」
    test('no failure outlives the answer it came from', () => {
        const { body, errors } = drawn();
        errors.does(does);
        expect(titles(body)).toEqual(['ci failure main 162d82f 1/4']);
        errors.undone('/am/ground: HTTP 404');
        expect(blocks(body)).toHaveLength(0);
    });
});

describe('Sacred Error - Jenny', () => {
    // 「[Opus 5.5] Jenny: a failure read again is the node it already was.」
    test('what failed is not drawn again while nothing new fails', () => {
        const { body, errors } = drawn();
        errors.read([failing], () => {});
        const before = [...body.querySelectorAll('.gr-core .sacred-entry')];
        errors.does({ ...does, news: [does.news[0]] });
        const after = [...body.querySelectorAll('.gr-core .sacred-entry')];
        expect(after).toHaveLength(2);
        after.forEach((entry, i) => expect(entry).toBe(before[i]));
    });
});
