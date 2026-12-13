/**
 * The brow — the node's status line in the iPhone's unsafe top region.
 *
 * "Also, you know how there’s this one character high row area between the
 *  top of the iPhone and the magic island? I was thinking there could be a
 *  special status line we place there and halfway magic island"
 *
 * The band sits level with the Dynamic Island, flanking it in the two ears;
 * the sliver above the island carries a hairline that goes solid when
 * anything on the row is unwell. Items come from /am/statusline?format=json —
 * the node decides what is worth saying; this file is only the palette for
 * 「[Opus 5.5] one more surface.」
 *
 * "Nothing about the fact that you have room to put more in there?"
 * "Three times as much because they can be three lines ?"
 *
 * The shell's only part is granting the territory: status bar hidden,
 * webview edge-to-edge. The brow mounts when that headroom exists.
 */

import { apiFetch } from './client';
import { isTauri } from './tauri-notifications';
import { log, SEG } from './logger';

// ── The row's shape (server/statusline/handlers.go) ─────────────────

export interface StatusItem {
    name: string;
    note?: string;
    symbol: string; // '+' well, '!' unwell
}

const SYMBOL_WELL = '+';

// ── Geometry ────────────────────────────────────────────────────────
//
// Web content is given the safe area, and the island's relation to it holds
// across the island families: the safe line sits a fixed gap below the island,
// so the band's top falls out of the inset alone.
// Width is the one number taken on faith, centered.

const ISLAND_HEIGHT = 37;
const ISLAND_BELOW_GAP = 11;
const ISLAND_HALF_WIDTH = 63;
const EAR_MARGIN = 8;

// An island device grants at least this much headroom; anything less is a
// notch, a status bar, or a desktop — no brow.
const MIN_HEADROOM = 44;

export interface BrowGeometry {
    /** Top of the band that sits level with the island. */
    bandTop: number;
    bandHeight: number;
    /** The ears end/begin here — the island's column, plus margin. */
    gapLeft: number;
    gapRight: number;
    /** The sliver between the screen's top edge and the island. */
    sliverHeight: number;
}

export function browGeometry(insetPx: number, viewportWidth: number): BrowGeometry {
    const bandTop = Math.max(0, insetPx - ISLAND_BELOW_GAP - ISLAND_HEIGHT);
    return {
        bandTop,
        bandHeight: ISLAND_HEIGHT,
        gapLeft: Math.floor(viewportWidth / 2 - ISLAND_HALF_WIDTH - EAR_MARGIN),
        gapRight: Math.ceil(viewportWidth / 2 + ISLAND_HALF_WIDTH + EAR_MARGIN),
        sliverHeight: bandTop,
    };
}

/** The brow exists where the shell granted headroom over an island. */
export function shouldMountBrow(insetPx: number, inShell: boolean, forced = false): boolean {
    if (forced) return true;
    return inShell && insetPx >= MIN_HEADROOM;
}

/** Measure env(safe-area-inset-top) through a probe element. */
export function measureTopInset(doc: Document): number {
    const probe = doc.createElement('div');
    probe.style.position = 'fixed';
    probe.style.top = '0';
    probe.style.paddingTop = 'env(safe-area-inset-top)';
    probe.style.visibility = 'hidden';
    doc.body.appendChild(probe);
    const inset = parseFloat(getComputedStyle(probe).paddingTop) || 0;
    probe.remove();
    return inset;
}

// ── Rendering ───────────────────────────────────────────────────────

function renderItem(item: StatusItem): HTMLElement {
    const el = document.createElement('span');
    el.className = item.symbol === SYMBOL_WELL ? 'brow-item brow-well' : 'brow-item brow-unwell';
    el.title = item.note ? `${item.name} ${item.note}` : item.name;

    // 「[Opus 5.5] The symbol and the name stay on one line together; a line breaks only at a space.」
    const head = document.createElement('span');
    head.className = 'brow-head';
    el.appendChild(head);

    const symbol = document.createElement('span');
    symbol.className = 'brow-symbol';
    symbol.textContent = item.symbol;
    head.appendChild(symbol);

    const name = document.createElement('span');
    name.textContent = item.name;
    head.appendChild(name);

    if (item.note) {
        el.appendChild(document.createTextNode(' '));
        const note = document.createElement('span');
        note.className = 'brow-note';
        note.textContent = item.note;
        el.appendChild(note);
    }
    return el;
}

/** Whether what an ear holds fits in it: within its lines, nothing past its width. */
export type EarFits = (ear: HTMLElement) => boolean;

const fitsLaidOut: EarFits = (ear) => {
    const flow = ear.firstElementChild as HTMLElement | null;
    if (!flow) return true;
    // 「[Opus 5.5] The flow's own height is its lines; a glyph below the last line is not one.」
    return flow.getBoundingClientRect().height <= ear.clientHeight && flow.scrollWidth <= flow.clientWidth;
};

function flowOf(ear: HTMLElement): HTMLElement {
    ear.textContent = '';
    const flow = document.createElement('div');
    flow.className = 'brow-flow';
    ear.appendChild(flow);
    return flow;
}

/**
 * 「[Opus 5.5] Fill the ears in reading order, the left's lines and then the right's. An item that does not fit in what is」
 * 「[Opus 5.5] left of the left ear goes to the right; one that fits in neither is dropped whole, and the next is still tried.」
 */
export function fillBrow(brow: BrowElements, items: StatusItem[], fits: EarFits = fitsLaidOut): void {
    const ears = [brow.leftEar, brow.rightEar];
    const flows = ears.map(flowOf);
    let at = 0;
    for (const item of items) {
        const drawn = renderItem(item);
        while (!placed(flows[at], drawn, () => fits(ears[at])) && at < ears.length - 1) at += 1;
    }
}

/** Put an item at the end of a flow, a space before it; take both off again if what is there no longer fits. */
function placed(flow: HTMLElement, drawn: HTMLElement, fits: () => boolean): boolean {
    const space = flow.childNodes.length ? flow.appendChild(document.createTextNode(' ')) : null;
    flow.appendChild(drawn);
    if (fits()) return true;
    drawn.remove();
    space?.remove();
    return false;
}

export interface BrowElements {
    root: HTMLElement;
    leftEar: HTMLElement;
    rightEar: HTMLElement;
    sliver: HTMLElement;
}

/** Build the brow's DOM from measured geometry. */
export function buildBrow(insetPx: number, viewportWidth: number): BrowElements {
    const g = browGeometry(insetPx, viewportWidth);

    const root = document.createElement('div');
    root.className = 'brow';
    root.style.height = `${insetPx}px`;

    const sliver = document.createElement('div');
    sliver.className = 'brow-sliver';
    sliver.style.top = `${Math.max(0, g.sliverHeight - 4)}px`;
    sliver.style.left = `${g.gapLeft + EAR_MARGIN}px`;
    sliver.style.width = `${g.gapRight - g.gapLeft - 2 * EAR_MARGIN}px`;
    root.appendChild(sliver);

    const leftEar = document.createElement('div');
    leftEar.className = 'brow-ear brow-ear-left';
    leftEar.style.top = `${g.bandTop}px`;
    leftEar.style.height = `${g.bandHeight}px`;
    leftEar.style.width = `${g.gapLeft}px`;
    root.appendChild(leftEar);

    const rightEar = document.createElement('div');
    rightEar.className = 'brow-ear brow-ear-right';
    rightEar.style.top = `${g.bandTop}px`;
    rightEar.style.height = `${g.bandHeight}px`;
    rightEar.style.width = `${viewportWidth - g.gapRight}px`;
    root.appendChild(rightEar);

    return { root, leftEar, rightEar, sliver };
}

/** Paint one response onto the brow, in reading order across both ears. */
export function paintBrow(brow: BrowElements, items: StatusItem[]): void {
    fillBrow(brow, items);
    const unwell = items.some((it) => it.symbol !== SYMBOL_WELL);
    brow.sliver.classList.toggle('brow-sliver-unwell', unwell);
}

// ── Lifecycle ───────────────────────────────────────────────────────

const POLL_MS = 1000; // the heartbeat cadence the access log expects of /am/statusline

async function fetchItems(): Promise<StatusItem[]> {
    const response = await apiFetch('/am/statusline?format=json');
    if (!response.ok) {
        throw new Error(`/am/statusline answered ${response.status} ${response.statusText}`);
    }
    const body = await response.json() as { items: StatusItem[] };
    return body.items ?? [];
}

/**
 * Mount the brow if this display has the territory for it.
 * Returns a teardown, or null where no brow belongs.
 */
export function initBrow(doc: Document = document): (() => void) | null {
    const forced = new URLSearchParams(doc.defaultView?.location.search ?? '').has('brow');
    const inset = measureTopInset(doc);
    if (!shouldMountBrow(inset, isTauri(), forced)) return null;

    const brow = buildBrow(forced && inset < MIN_HEADROOM ? 59 : inset, doc.defaultView?.innerWidth ?? 393);
    doc.body.appendChild(brow.root);
    log.info(SEG.UI, `[Brow] Mounted with ${inset}px headroom`);

    // 「[Opus 5.5] One ask at a time: the next is set going a beat after the last answered.」
    // 「[Opus 5.5] An interval asked again while the node had not answered, so a slow node」
    // 「[Opus 5.5] was asked more the slower it was (29 asks in one 29 s page load, 2026-12-11).」
    let timer: ReturnType<typeof setTimeout> | null = null;
    // 「[Opus 5.5] Each start is its own run: an answer to a stopped run sets nothing going.」
    let run = 0;

    const tick = async (mine: number) => {
        try {
            paintBrow(brow, await fetchItems());
        } catch (err) {
            log.warn(SEG.UI, `[Brow] Status fetch failed: ${err instanceof Error ? err.message : String(err)}`);
        }
        if (mine === run) timer = setTimeout(() => void tick(mine), POLL_MS);
    };

    let running = false;
    const start = () => {
        if (running) return;
        running = true;
        void tick(++run);
    };
    const stop = () => {
        running = false;
        run++;
        if (timer !== null) {
            clearTimeout(timer);
            timer = null;
        }
    };

    // The heartbeat pauses when nobody is looking
    const onVisibility = () => (doc.hidden ? stop() : start());
    doc.addEventListener('visibilitychange', onVisibility);
    start();

    return () => {
        stop();
        doc.removeEventListener('visibilitychange', onVisibility);
        brow.root.remove();
    };
}
