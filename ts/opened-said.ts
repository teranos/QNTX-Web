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

// "Hide if everything is lower than 1s, otherwise show but able to dismiss"
/** Whether an opening is said at all: it took a second, or something it waited on did. */
export function openedSlow(opening: Opening): boolean {
    return opening.tookMs >= 1000 || opening.steps.some(step => step.toMs - step.fromMs >= 1000);
}

/** Each thing an opening waited on and how long it took, a line each. */
export function openedSteps(opening: Opening): string {
    return opening.steps.map(step => `${step.what} ${seconds(step.toMs - step.fromMs)}`).join('\n');
}

/** How long an opening took, as its window's title says it. */
export function openedTook(opening: Opening): string {
    return `opened in ${seconds(opening.tookMs)}`;
}

// 「[Opus 5.5] The openings a person dismissed: the chat drawn again in the same element does not bring one back.」
const dismissed = new WeakSet<Opening>();
export function dismissOpening(opening: Opening): void { dismissed.add(opening); }
export function openingDismissed(opening: Opening): boolean { return dismissed.has(opening); }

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
