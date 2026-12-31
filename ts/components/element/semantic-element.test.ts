/**
 * 「[Opus 5.6] The search element's threshold is elements' slider, on a line of its own.」
 *
 * "QNTX is making checkboxes by hand and we are creating a checkbox in Elements. QNTX is using Elements."
 *
 * Personas:
 * - Tim: Happy path user, normal workflows
 * - Spike: Tries to break things, edge cases
 */

import { describe, test, expect, beforeEach, mock } from 'bun:test';
import type { Element } from '@teranos/elements';
import { SE } from '../../sym';

globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
} as any;

let info: Record<string, unknown> = { available: true };

// 「[Opus 5.6] Process-global too: every name client.ts has, the ones that ask nothing of a node as they are.」
const url = await import('../../client/url');
const http = await import('../../http-utils');
mock.module('../../client', () => ({
    backendUrl: url.backendUrl, backendWsUrl: url.backendWsUrl, backendPath: url.backendPath,
    assertOk: http.assertOk, jsonBody: http.jsonBody, stripProtocol: http.stripProtocol, extractHttpStatus: http.extractHttpStatus,
    connectWebSocket: () => {}, registerHandler: () => {}, unregisterHandler: () => {}, validateBackendURL: (said: string) => said, routeMessage: () => false, ownSocket: () => null,
    connectivity: {
        get state() { return 'offline'; },
        subscribe(cb: (s: 'offline') => void) { cb('offline'); return () => {}; },
        subscribeAuth: () => () => {},
    },
    sendMessage: () => false,
    apiFetch: (path: string) => Promise.resolve(new Response(JSON.stringify(path.endsWith('/info') ? info : []))),
    apiJson: async (path: string) => (path.endsWith('/info') ? info : []),
}));

// 「[Opus 5.6] Process-global, so superset-complete (see test/mock-ui-state.ts).」
import { createMockUiState } from '../../test/mock-ui-state';
const { uiState, elements: canvas } = createMockUiState();
mock.module('../../state/ui', () => ({ uiState }));

mock.module('../../state/sync-state', () => ({
    syncStateManager: { subscribe() { return () => {}; }, setState() {}, clearState() {} },
}));

const { createSemanticElement } = await import('./semantic-element');

function search(id: string, saved?: Record<string, unknown>): HTMLElement {
    if (saved) canvas.push({ id, symbol: SE, x: 0, y: 0, content: JSON.stringify(saved) });
    const element = createSemanticElement({ id, title: 'Semantic Search', symbol: SE, x: 0, y: 0, renderContent: () => document.createElement('div') } as Element);
    document.body.appendChild(element);
    return element;
}
const range = (element: HTMLElement) => element.querySelector<HTMLInputElement>('[data-slider] input[type="range"]')!;
const number = (element: HTMLElement) => element.querySelector('[data-slider-value]')!.textContent;

beforeEach(() => {
    document.body.innerHTML = '';
    canvas.length = 0;
    info = { available: true };
});

describe('Search threshold - Tim (Happy Path)', () => {
    test('Tim sees which number it is, where it was left', () => {
        const element = search('se-tim-1', { query: 'what grows in the garden', threshold: 0.65, clusterId: null });
        expect(element.querySelector('[data-slider] label')!.textContent).toBe('threshold');
        expect(range(element).value).toBe('0.65');
        expect(number(element)).toBe('0.65');
    });

    test('Tim sees it under the title bar, which is left to the query', () => {
        const element = search('se-tim-2');
        expect(element.querySelector('.title-bar input[type="range"]')).toBeNull();
        expect(element.querySelector('.title-bar .se-query-input')).toBeTruthy();
        const standing = Array.from(element.children);
        const at = (what: string) => standing.findIndex((one) => one.matches(what) || one.querySelector(what));
        expect(at('.title-bar')).toBeLessThan(at('[data-slider]'));
        expect(at('[data-slider]')).toBeLessThan(at('.se-element-results'));
    });

    test('Tim moves it, and what he moved it to is kept', async () => {
        const element = search('se-tim-3', { query: 'what grows in the garden', threshold: 0.5, clusterId: null });
        range(element).value = '0.8';
        range(element).dispatchEvent(new Event('input', { bubbles: true }));
        expect(number(element)).toBe('0.80');
        await new Promise((done) => setTimeout(done, 560));
        expect(JSON.parse(canvas[0].content).threshold).toBe(0.8);
    });
});

describe('Search threshold - Spike (Edge Cases)', () => {
    test('Spike opens one saved past either end, and it stands at that end', () => {
        expect(number(search('se-spike-1', { query: 'x', threshold: 0, clusterId: null }))).toBe('0.10');
        expect(number(search('se-spike-2', { query: 'x', threshold: 7, clusterId: null }))).toBe('1.00');
    });

    test('Spike opens one saved with no number, and it stands where a new one does', () => {
        expect(number(search('se-spike-3', { query: 'x', threshold: 'high', clusterId: null }))).toBe('0.50');
    });

    test('Spike has no embeddings: there is nothing to set', async () => {
        info = { available: false };
        const element = search('se-spike-4');
        await new Promise((done) => setTimeout(done, 20));
        expect(range(element).disabled).toBe(true);
        expect(element.querySelector<HTMLElement>('.se-threshold')!.hidden).toBe(true);
    });
});
