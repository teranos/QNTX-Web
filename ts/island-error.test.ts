// "and pressing it sould open up the bigger one on the laye app. the bigger expanded full callchain error , ready for me to take a screenshot of"
//
// 「[Opus 5.5] What a tap on the island opens: the Error it kept, received whole with the page's line after」
// 「[Opus 5.5] every hop's, and what is no Error the page's own finding with what came kept.」

import { describe, test, expect, afterEach } from 'bun:test';
import { tray } from '@teranos/elements';
import { islandErrorIn, openIslandError, ISLAND_ERROR } from './island-error';

afterEach(() => { if (tray.has(`error-${sent.id}`)) tray.remove(`error-${sent.id}`); document.body.innerHTML = ''; });

const sent = {
    id: 'qntx-1795000000000-1', severity: 'warn', context: { surface: 'collected/did:key:zA' },
    title: 'the island pressed an option the node did not say', why: 'merge',
    trace: ['the node took the island\'s merge on collected/did:key:zA', 'the app pressed /api/phones/action and was answered 400'],
    at: '2026-11-29T00:00:00Z', source: 'qntx', code: { domain: 'a2ui.org', reason: 'VALIDATION_FAILED' },
};

const link = (said: string) => `${ISLAND_ERROR}?e=${btoa(said).split('+').join('-').split('/').join('_').split('=').join('')}`;

describe('Tim: a press not done opens whole', () => {
    test('the island\'s Error is received as it was made, with the page\'s line after every hop\'s', () => {
        const error = islandErrorIn(['qntx://door?x=1', link(JSON.stringify(sent))]);
        expect(error?.title).toBe(sent.title);
        expect(error?.source).toBe('qntx');
        expect(error?.code).toEqual(sent.code);
        expect(error?.trace).toEqual([...sent.trace, 'the app opened it from the island']);
    });

    // "This "error" isnt a real element."
    test('opened, it is the one error element, its chain in it', async () => {
        const error = islandErrorIn([link(JSON.stringify(sent))]);
        expect(error).not.toBeNull();
        if (error) openIslandError(error);
        await new Promise(r => setTimeout(r, 50));
        const shown = document.querySelectorAll<HTMLElement>(`[data-element-id="error-${sent.id}"]`);
        expect(shown.length).toBe(1);
        expect(shown[0]!.classList.contains('error-element')).toBe(true);
        expect(shown[0]!.dataset.form).toBe('window');
        expect(shown[0]!.dataset.severity).toBe('warn');
        expect(shown[0]!.querySelector('.error-window-title')?.textContent).toBe(sent.title);
        const body = shown[0]!.querySelector('.error-window-body')?.textContent ?? '';
        expect(body).toContain(`error: ${sent.title}`);
        expect(body).toContain('  the app opened it from the island');
        expect(document.querySelector('.island-error')).toBeNull();
        if (error) openIslandError(error);
        expect(document.querySelectorAll(`[data-element-id="error-${sent.id}"]`).length).toBe(1);
    });
});

describe('Spike: what is no Error is the page\'s finding, kept', () => {
    test('a link that carries no Error is said to be none, with what it carried', () => {
        const error = islandErrorIn([link('not an error')]);
        expect(error?.title).toBe('the island did not answer with an Error');
        expect(error?.raw).toBe('not an error');
        expect(error?.source).toBe('qntx-web');
    });

    test('a link that is no qntx://error opens nothing', () => {
        expect(islandErrorIn(['qntx://mcp?state=s', 'qntx://door'])).toBeNull();
    });
});
