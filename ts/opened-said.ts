// 「[Opus 5.5] How long an element took to open, said where the person sees it: on their phone, in the element.」
// 「[Opus 5.5] The package times each opening (@teranos/elements content/opening.ts) and gives it to the host (onOpened);」
// 「[Opus 5.5] the host hands it to the element it is of, as an event on that element, and the element draws it.」

import type { Opening } from '@teranos/elements';

export const OPENED_EVENT = 'qntx-opened';

const seconds = (ms: number) => `${(Math.max(0, ms) / 1000).toFixed(1)} s`;

/** An opening as the person reads it: how long it took, then each thing it waited on and how long each took. */
export function openedSaid(opening: Opening): string {
    return [`opened in ${seconds(opening.tookMs)}`, ...opening.steps.map(step => `${step.what} ${seconds(step.toMs - step.fromMs)}`)].join(' · ');
}

// 「[Opus 5.5] Each element's last opening: what it draws anew (a harness pressed) opens no more, and still says it.」
const told = new WeakMap<Element, Opening>();

/** Give an opening to the element it is of, if it is on the page. */
export function tellElement(opening: Opening, page: Document = document): void {
    const element = page.querySelector(`[data-element-id="${CSS.escape(opening.id)}"]`);
    if (!element) return;
    told.set(element, opening);
    element.dispatchEvent(new CustomEvent<Opening>(OPENED_EVENT, { detail: opening }));
}

/** The last opening of the element node is in, if it was told one. */
export function openingOf(node: Element): Opening | undefined {
    const element = node.closest('[data-element-id]');
    return element ? told.get(element) : undefined;
}
