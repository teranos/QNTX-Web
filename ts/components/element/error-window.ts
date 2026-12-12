/**
 * 「[Opus 5.5] An error as a window: a title bar of what went wrong and its presses, over a body that lets what it is over show through.」
 */

// "a nice transparent sacred error window element, like the canvas placed one"
// "Bonus if you can make it into a cohered refactor since the canvas placed error is exemplary"
// 「[Opus 5.5] The canvas's error element (error-element.ts) and a chat's slow opening (claude-element.ts) are drawn here, once.」

import { gapAt } from '@teranos/elements';

/** A press in the window's title bar, between its copy and its dismiss. */
export interface ErrorWindowPress {
    glyph: string;
    title: string;
    does: (press: HTMLButtonElement) => void | Promise<void>;
}

export interface ErrorWindowOf {
    /** error is drawn in sacred-error's error colour, warn in its warn colour. */
    severity: 'error' | 'warn';
    title: string;
    /** What went wrong, whole: what the copy press copies. */
    text: string;
    presses?: ErrorWindowPress[];
    dismiss: { title: string; does: () => void };
}

export interface ErrorWindow {
    element: HTMLElement;
    bar: HTMLElement;
    body: HTMLElement;
}

function part<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
}

function pressOf(glyph: string, title: string, does: (press: HTMLButtonElement) => void | Promise<void>): HTMLButtonElement {
    const press = part('button', 'titlebar-btn', glyph);
    press.type = 'button';
    press.title = title;
    press.setAttribute('aria-label', title);
    press.addEventListener('click', (e) => {
        // 「[Opus 5.5] A press of the window is the window's: nothing it is in is pressed with it.」
        e.stopPropagation();
        void does(press);
    });
    return press;
}

/** An error window: its symbol, title and presses in a title bar, what went wrong under it. */
export function errorWindow(of: ErrorWindowOf): ErrorWindow {
    const element = part('div', 'error-window');
    element.dataset.severity = of.severity;
    // 「[Opus 5.5] Its title bar and what went wrong are one window: they touch.」
    gapAt(element, 'none');

    const bar = part('div', 'title-bar error-window-bar');
    bar.append(part('span', 'symbol error-window-symbol', of.severity === 'warn' ? '⚠' : '✕'), part('span', 'error-window-title', of.title));

    const body = part('div', 'error-window-body error-element-content', of.text);

    const presses = part('span', 'title-bar-presses');
    presses.append(pressOf('📋', 'Copy error details', () => navigator.clipboard.writeText(body.textContent ?? '')));
    for (const press of of.presses ?? []) presses.append(pressOf(press.glyph, press.title, press.does));
    presses.append(pressOf('✕', of.dismiss.title, of.dismiss.does));
    bar.append(presses);

    element.append(bar, body);
    return { element, bar, body };
}
