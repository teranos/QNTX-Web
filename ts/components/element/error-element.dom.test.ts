/**
 * "There are more places where something is pretending to be the true error element that can be minimised and moved
 * around, and tapped to copy, held to open an Agent and so on."
 *
 * 「[Opus 5.5] Personas:」
 * 「[Opus 5.5] - Tim: Happy path — opened, it is an element in a window, its symbol where the hold finds it」
 * 「[Opus 5.5] - Spike: Edge cases — the same failure opened again is the same element」
 * 「[Opus 5.5] - Jenny: Complex scenarios — closed, it is gone and its dismiss is told」
 */

import { describe, test, expect, afterEach } from 'bun:test';

// 「[Opus 5.5] The window form's animate and getComputedStyle are stubbed for every file in test-setup.ts.」
const morphed = () => new Promise(resolve => setTimeout(resolve, 50));
import { tray } from '@teranos/elements';
import { openErrorElement } from './error-window';
import { elementOfSymbol } from '../../shake';

const opened: string[] = [];
afterEach(() => {
    for (const id of opened.splice(0)) if (tray.has(id)) tray.remove(id);
    document.querySelectorAll('[data-element-id^="test-error-"]').forEach(e => e.remove());
});

const of = (id: string, onDismiss?: () => void) => {
    opened.push(id);
    return { id, severity: 'error' as const, title: 'GetRepositoryContent: GitHub GET answered 404', text: 'error: GetRepositoryContent\ntrace:\n  the app opened it from the island', onDismiss };
};

describe('Tim: an error opened is the error element', () => {
    test('it is an element in a window, with its symbol, title and copy in its title bar and what went wrong under it', async () => {
        const element = openErrorElement(of('test-error-1'))!;
        await morphed();
        expect(element).not.toBeNull();
        expect(element.dataset.elementId).toBe('test-error-1');
        expect(element.dataset.form).toBe('window');
        expect(element.classList.contains('error-element')).toBe(true);
        expect(element.dataset.severity).toBe('error');
        expect(element.querySelector('.error-window-title')?.textContent).toBe('GetRepositoryContent: GitHub GET answered 404');
        expect(element.querySelector('button[title="Copy error details"]')).not.toBeNull();
        expect(element.querySelector('.error-window-body')?.textContent).toBe('error: GetRepositoryContent\ntrace:\n  the app opened it from the island');
        expect(document.querySelectorAll('.island-error').length).toBe(0);
    });

    test('a hold on its symbol names it, as ROOT SHAKE asks', async () => {
        const element = openErrorElement(of('test-error-2'))!;
        await morphed();
        const symbol = element.querySelector('.symbol')!;
        expect(elementOfSymbol(symbol)).toEqual({ id: 'test-error-2', symbol: '✕' });
    });
});

describe('Spike: one failure is one element', () => {
    test('opened again, it is the same element, not another', async () => {
        const first = openErrorElement(of('test-error-3'));
        await morphed();
        const again = openErrorElement(of('test-error-3'));
        expect(again).toBe(first);
        expect(document.querySelectorAll('[data-element-id="test-error-3"]').length).toBe(1);
    });
});

describe('Jenny: closed, it is gone and its dismiss is told', () => {
    test('its close takes it out of the tray and tells the dismiss', async () => {
        let told = 0;
        const element = openErrorElement(of('test-error-4', () => { told++; }))!;
        await morphed();
        const close = element.querySelector<HTMLButtonElement>('button[title="Close"]');
        expect(close).not.toBeNull();
        close!.click();
        expect(told).toBe(1);
        expect(tray.has('test-error-4')).toBe(false);
    });
});
