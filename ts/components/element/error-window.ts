/**
 * 「[Opus 5.5] An error as a window: a title bar of what went wrong and its presses, over a body that lets what it is over show through.」
 */

// "a nice transparent sacred error window element, like the canvas placed one"
// "Bonus if you can make it into a cohered refactor since the canvas placed error is exemplary"
// 「[Opus 5.5] The canvas's error element (error-element.ts) and a chat's slow opening (claude-element.ts) are drawn here, once.」

import type { Element } from '@teranos/elements';
import { gapAt, preventDrag, tray } from '@teranos/elements';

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

// "This "error" isnt a real element."
// "There are more places where something is pretending to be the true error element that can be minimised and moved around, and tapped to copy, held to open an Agent and so on."
//
// 「[Opus 5.5] The error element in the tray: an element, so the window form gives it its minimise, close and」
// 「[Opus 5.5] drag, and ROOT SHAKE's hold reaches it by its symbol (shake.ts elementOfSymbol). Its title bar and」
// 「[Opus 5.5] body are the error window's; its id is the failure's, so one failure is one element.」

/** What an error element says, and what its dismiss does besides taking it away. */
export interface ErrorElementOf {
    /** The failure's own id: the same failure opened again is this element. */
    id: string;
    severity: 'error' | 'warn';
    title: string;
    /** What went wrong, whole: what the copy press copies. */
    text: string;
    onDismiss?: () => void;
}

const ERROR_ELEMENT = 'error-element';

/** The error element as the tray takes it. */
export function errorElement(of: ErrorElementOf): Element {
    const symbol = of.severity === 'warn' ? '⚠' : '✕';
    return {
        id: of.id,
        title: of.title,
        symbol,
        // 「[Opus 5.5] What it wears is data on the element (@teranos/elements VISION.md): the error window's red.」
        color: 'rgba(36, 18, 18, 0.85)',
        textColor: '#ff8282',
        border: '1px solid #ff6060',
        onClose: () => {
            tray.remove(of.id);
            of.onDismiss?.();
        },
        renderTitleBar: () => {
            const bar = part('div', 'title-bar error-window-bar');
            const copy = pressOf('📋', 'Copy error details', () => navigator.clipboard.writeText(of.text));
            preventDrag(copy);
            bar.append(part('span', 'symbol error-window-symbol', symbol), part('span', 'error-window-title', of.title), copy);
            return bar;
        },
        renderContent: () => part('div', 'error-window-body', of.text),
    };
}

/** Opens the error element of a failure: added to the tray once, opened from it; one already there is not opened again. */
export function openErrorElement(of: ErrorElementOf): HTMLElement | null {
    const shown = (): HTMLElement | null => document.querySelector<HTMLElement>(`[data-element-id="${CSS.escape(of.id)}"]`);
    if (tray.has(of.id)) return shown();
    tray.add(errorElement(of));
    const element = shown();
    if (element) {
        element.classList.add(ERROR_ELEMENT);
        element.dataset.severity = of.severity;
    }
    tray.open(of.id);
    return element;
}
