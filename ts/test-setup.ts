/**
 * Test setup - initializes DOM environment for tests
 *
 * Single DOM per mode: USE_JSDOM=1 creates JSDOM, otherwise happy-dom.
 * Per-file JSDOM setup is eliminated to prevent cross-DOM node rejection.
 */

// @ts-ignore — bun:test types not available during tsc --noEmit
import { mock } from 'bun:test';

// Base client mock — preloaded into every test file via bunfig.toml.
// Individual tests can override with mock.module() if they need custom behavior
// (e.g. tracking subscribers, simulating offline). Since mock.module is
// process-global, this ensures the client singleton is always stub-safe.
mock.module('./client', () => ({
    connectivity: {
        get state() { return 'online' as const; },
        get authenticated() { return true; },
        subscribe: () => () => {},
        subscribeAuth: () => () => {},
        subscribeFailures: () => () => {},
        failures: [],
        reportReachable: () => {},
        reportHttpFailure: () => {},
        reportWsFailure: () => {},
        reportUnauthenticated: () => {},
        reportAuthenticated: () => {},
        setWebSocketConnected: () => {},
    },
    apiFetch: () => Promise.resolve(new Response()),
    apiJson: () => Promise.resolve({}),
    backendUrl: () => 'http://localhost',
    backendWsUrl: () => 'ws://localhost',
    backendPath: (path: string) => 'http://localhost' + path,
    sendMessage: () => false,
    connectWebSocket: () => {},
    registerHandler: () => {},
    unregisterHandler: () => {},
    ownSocket: () => '',
}));

export {};

const USE_JSDOM = process.env.USE_JSDOM === '1';

if (USE_JSDOM) {
    const { JSDOM } = await import('jsdom');
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
        url: 'http://localhost',
        pretendToBeVisual: true,
    });
    const { window } = dom;

    // What a browser measures and jsdom does not: the width of a range's words. @teranos/elements measures a
    // button's words with it (fit.ts); thrown in an observer, Bun 1.3.9 runs nothing queued behind it.
    if (typeof window.Range.prototype.getBoundingClientRect !== 'function') {
        window.Range.prototype.getBoundingClientRect = () => window.document.body.getBoundingClientRect();
    }

    // Core globals
    // @ts-ignore
    globalThis.window = window;
    // @ts-ignore
    globalThis.document = window.document;
    // @ts-ignore
    globalThis.HTMLElement = window.HTMLElement;
    // @ts-ignore
    globalThis.Element = window.Element;
    // @ts-ignore
    globalThis.Event = window.Event;
    // @ts-ignore
    globalThis.MouseEvent = window.MouseEvent;
    // @ts-ignore
    globalThis.navigator = window.navigator;
    // @ts-ignore
    globalThis.localStorage = window.localStorage;
    // @ts-ignore
    globalThis.DOMParser = window.DOMParser;
    // @ts-ignore
    globalThis.getComputedStyle = window.getComputedStyle;
    // @ts-ignore
    globalThis.MutationObserver = window.MutationObserver;
    // A browser's, read bare by result-element.ts's canvas when it is fitted, even after its test.
    // @ts-ignore
    globalThis.devicePixelRatio = window.devicePixelRatio;
    // @ts-ignore
    globalThis.AbortController = window.AbortController;
    // @ts-ignore
    globalThis.AbortSignal = window.AbortSignal;
    // A custom element is defined on this window, and what it fires is this window's.
    // @ts-ignore
    globalThis.customElements = window.customElements;
    // @ts-ignore
    globalThis.CustomEvent = window.CustomEvent;

    // requestAnimationFrame — pretendToBeVisual provides it, but ensure globalThis has it
    if (!globalThis.requestAnimationFrame) {
        globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(cb, 0) as any;
        globalThis.cancelAnimationFrame = (id: number) => clearTimeout(id);
    }
    (window as any).requestAnimationFrame ??= globalThis.requestAnimationFrame;
    (window as any).cancelAnimationFrame ??= globalThis.cancelAnimationFrame;

    // ResizeObserver — not in JSDOM; stub with no-op
    // @ts-ignore
    globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
    };

    // CSS.escape — not in JSDOM
    if (!globalThis.CSS) {
        // @ts-ignore
        globalThis.CSS = { escape: (s: string) => s.replace(/([^\w-])/g, '\\$1') };
    }

    // crypto.randomUUID — not always present in JSDOM
    if (!globalThis.crypto?.randomUUID) {
        // @ts-ignore
        globalThis.crypto = {
            ...globalThis.crypto,
            randomUUID: () => 'test-uuid-' + Math.random() as `${string}-${string}-${string}-${string}-${string}`,
        };
    }

} else {
    // happy-dom path (unchanged)
    const { Window } = await import('happy-dom');
    const window = new Window();
    const document = window.document;

    // @ts-ignore
    globalThis.window = window;
    // @ts-ignore
    globalThis.document = document;
    // @ts-ignore
    globalThis.HTMLElement = window.HTMLElement;
    // @ts-ignore
    globalThis.localStorage = window.localStorage;
    // @ts-ignore
    globalThis.MutationObserver = window.MutationObserver;
    // @ts-ignore
    globalThis.customElements = window.customElements;
    // @ts-ignore
    globalThis.CustomEvent = window.CustomEvent;
    // @ts-ignore
    globalThis.ResizeObserver = window.ResizeObserver;
    // @ts-ignore
    globalThis.MouseEvent = window.MouseEvent;
    // @ts-ignore
    if (!globalThis.CSS) {
        // @ts-ignore
        globalThis.CSS = { escape: (s: string) => s.replace(/([^\w-])/g, '\\$1') };
    }
}

// 「[Opus 5.5] A window form morphs with element.animate and settles by getComputedStyle; neither test DOM has both.」
// 「[Opus 5.5] One stub for every file: an animation finishes at once. A file's own stub would win for the files after it.」
if (!HTMLElement.prototype.animate) {
    (HTMLElement.prototype as unknown as { animate: () => unknown }).animate = function () {
        const animation = {
            finished: Promise.resolve(), onfinish: null as null | (() => void),
            cancel: () => {}, finish: () => {}, play: () => {}, pause: () => {},
            addEventListener: (type: string, cb: () => void) => { if (type === 'finish') queueMicrotask(cb); },
            removeEventListener: () => {},
        };
        queueMicrotask(() => animation.onfinish?.());
        return animation;
    };
}
if (typeof globalThis.getComputedStyle !== 'function') globalThis.getComputedStyle = window.getComputedStyle.bind(window);

// Which kinds meld is QNTX's to say (main.ts); a test that melds is told the same.
const { configureElements } = await import('@teranos/elements');
const { MELDABILITY } = await import('./components/element/meld/meldability');
configureElements({ meldability: MELDABILITY });
