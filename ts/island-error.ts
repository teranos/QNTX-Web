// "and pressing it sould open up the bigger one on the laye app. the bigger expanded full callchain error , ready for me to take a screenshot of"
// "observability doesnt start at sentry, or OTEL, it starts at the user experience that is the observability that needs to be there and correct, it is the floor"
//
// 「[Opus 5.5] A press the island did not do, opened in the app: the island keeps its whole Error and a tap」
// 「[Opus 5.5] opens qntx://error?e=<the Error, base64url> (teranos/ios-common island/widget/IslandWidget.swift,」
// 「[Opus 5.5] errorURL). It is received as every layer receives one, passed on with the page's one line, and」
// 「[Opus 5.5] drawn whole by sacred-error's own render, over the page, ready to be read and taken a screenshot of.」

import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { pass, type SacredError } from 'sacred-error';
import { inApp } from './app-door';
import { here, chainOf } from './components/sacred';
import { openErrorElement } from './components/element/error-window';
import { usageLinkIn, openUsageElement } from './usage-element';
import { log, SEG } from './logger';

/** Where the island opens a press not done. */
export const ISLAND_ERROR = 'qntx://error';

// 「[Opus 5.5] The Error a link opens, received from the island, or null when the link is no qntx://error.」
// 「[Opus 5.5] What is no Error, or no base64url, is the page's own finding, with what came kept as its raw.」
export function islandErrorIn(urls: string[]): SacredError | null {
    for (const raw of urls) {
        const cut = raw.indexOf('?');
        if (cut === -1 || raw.slice(0, cut) !== ISLAND_ERROR) continue;
        const said = new URLSearchParams(raw.slice(cut + 1)).get('e') ?? '';
        let answered = said;
        const base64 = said.split('-').join('+').split('_').join('/');
        try {
            const bytes = Uint8Array.from(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4)), (c) => c.charCodeAt(0));
            answered = new TextDecoder().decode(bytes);
        } catch (err: unknown) {
            answered = `${said} (not base64url: ${String(err)})`;
        }
        return pass(here.receive('the island', answered), 'the app opened it from the island');
    }
    return null;
}

// "This "error" isnt a real element."
// 「[Opus 5.5] The Error opened as the error element, whole: its id is the Error's, so the same press tapped again is」
// 「[Opus 5.5] the same element. It is no overlay: the tray holds it, and it is minimised, moved, copied and held as one.」
export function openIslandError(error: SacredError): HTMLElement | null {
    return openErrorElement({
        id: `error-${error.id}`,
        severity: error.severity === 'warn' || error.severity === 'info' ? 'warn' : 'error',
        title: error.title,
        text: chainOf(error),
    });
}

// 「[Opus 5.5] Takes every press not done the app is handed: the one that opened it, and each after. A deep」
// 「[Opus 5.5] link that cannot be read or listened for is said in the page's log, as qntx://mcp's is.」
export function receiveIslandErrors(): void {
    if (!inApp()) return;
    invoke<string[] | null>('plugin:deep-link|get_current').then((urls) => {
        const error = urls ? islandErrorIn(urls) : null;
        if (error) openIslandError(error);
        // "One row per violating project and a link to the App and an element for it in Web"
        const usage = urls ? usageLinkIn(urls) : null;
        if (usage) openUsageElement(usage);
    }, (err: unknown) => log.warn(SEG.UI, '[island] could not read the deep link the app was opened by:', err));
    listen<string[]>('deep-link://new-url', (event) => {
        const error = islandErrorIn(event.payload);
        if (error) openIslandError(error);
        const usage = usageLinkIn(event.payload);
        if (usage) openUsageElement(usage);
    }).catch((err: unknown) => log.warn(SEG.UI, '[island] could not listen for deep links:', err));
}
