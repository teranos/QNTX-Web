/**
 * 「[Opus 5.5] The error window: the canvas's error element and a chat's slow opening are one.」
 *
 * 「[Opus 5] Personas:」
 * 「[Opus 5.5] - Tim: Happy path — a window says what, with its presses in its title bar」
 * 「[Opus 5.5] - Spike: Edge cases — a press does what it was given and nothing of the window's」
 * 「[Opus 5.5] - Jenny: Complex scenarios — dismissed, it is told」
 */

import { describe, test, expect } from 'bun:test';
import { errorWindow } from './error-window';

describe('Tim: an error window', () => {
    test('a title bar of its symbol, its title and its presses, the copy first and the dismiss last; under it what went wrong', () => {
        const shown = errorWindow({ severity: 'error', title: 'Element Rendering Error', text: 'Failed Element: result', presses: [{ glyph: '⟶', title: 'Convert', does: () => {} }], dismiss: { title: 'Dismiss', does: () => {} } });
        expect(shown.element.dataset.severity).toBe('error');
        expect(shown.bar.classList.contains('title-bar')).toBe(true);
        expect(shown.bar.querySelector('.error-window-title')?.textContent).toBe('Element Rendering Error');
        expect(Array.from(shown.bar.querySelectorAll('button')).map(b => b.title)).toEqual(['Copy error details', 'Convert', 'Dismiss']);
        expect(Array.from(shown.bar.querySelectorAll('button')).every(b => b.classList.contains('titlebar-btn'))).toBe(true);
        expect(shown.body.textContent).toBe('Failed Element: result');
    });
});

describe('Spike: its presses', () => {
    test('a press is given itself, and its press goes no further than the window', () => {
        const pressed: HTMLButtonElement[] = [];
        const shown = errorWindow({ severity: 'warn', title: 't', text: '', presses: [{ glyph: '!', title: 'Mine', does: (press) => { pressed.push(press); } }], dismiss: { title: 'Dismiss', does: () => {} } });
        let reached = 0;
        const holder = document.createElement('div');
        holder.addEventListener('click', () => { reached++; });
        holder.appendChild(shown.element);
        const mine = shown.bar.querySelector<HTMLButtonElement>('button[title="Mine"]')!;
        mine.click();
        expect(pressed).toEqual([mine]);
        expect(reached).toBe(0);
    });
});

describe('Jenny: dismissed', () => {
    test('the one who drew it is told', () => {
        let told = 0;
        const shown = errorWindow({ severity: 'warn', title: 't', text: '', dismiss: { title: 'Dismiss', does: () => { told++; } } });
        shown.bar.querySelector<HTMLButtonElement>('button[title="Dismiss"]')!.click();
        expect(told).toBe(1);
    });
});
