/**
 * 「[Opus 5.5] Sentry day element — each Sentry project's day, +10 of one full, and the errors firing most.」
 */

// "I said the +10 ui should be in QNTX WEB"
// "One row per violating project and a link to the App and an element for it in Web"
// "With rows of most frequently firing errors and able to press an error and be brought to that element error with full error detail and callchain"
// "Make sentry day dark redder"

import type { Element } from '@teranos/elements';
import { declareScroller, pressFrom } from '@teranos/elements';
import type { SacredError } from 'sacred-error';
import { openElement } from './sidebar.ts';
import { apiJson } from './client/http';
import { log, SEG } from './logger';
import { SentryDay } from './sym';
import { chainOf } from './components/sacred';
import { openErrorElement } from './components/element/error-window';
import { relative } from './span';
import type { Kept } from './sacred-error-element';

export const ELEMENT_ID = 'sentry-day-element';

// 「[Opus 5.5] Where the island's link opens: <scheme>://sentry-day (QNTX server/phones_sentry.go sentryDayLink).」
export const SENTRY_DAY_LINK = 'qntx://sentry-day';

// 「[Opus 5.5] How many of the errors firing today are drawn, the most fired today first.」
const ERRORS_SHOWN = 25;

/** 「[Opus 5.5] One capped project's day, as GET /api/sentry/day says it (QNTX HandleSentryDay).」 */
export interface ProjectDay {
    project: string;
    took: number;
    per_day: number;
    counted_by: string;
    full: boolean;
}

export interface SentryDayRead {
    day: string;
    raised_by: number;
    projects: ProjectDay[];
}

/** 「[Opus 5.5] The month with Sentry, as GET /api/errors says it beside the errors.」 */
export interface SentryMonth {
    shade: number;
    sent: number;
    per_month: number;
    projected: number[];
}

// "With rows of most frequently firing errors"
/** 「[Opus 5.5] Whether the node said how often each fired today; a node before errors_kept_days says no count of a day.」 */
export function countsToday(rows: Kept[]): boolean {
    return rows.length > 0 && rows.every(row => typeof row.today === 'number');
}

/** 「[Opus 5.5] The errors that fired on day (UTC, 2006-01-02), the most fired today first. A node that counts no day:」
 *  「[Opus 5.5] those last seen on day, the most counted since first seen first, and the list says so.」 */
export function firingOn(day: string, rows: Kept[]): Kept[] {
    if (countsToday(rows)) {
        return rows.filter(row => (row.today ?? 0) > 0).sort((a, b) => (b.today ?? 0) - (a.today ?? 0) || b.count - a.count);
    }
    return rows.filter(row => row.last_seen.slice(0, 10) === day).sort((a, b) => b.count - a.count);
}

function text(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

// 「[Opus 5.5] The kept Error as sacred-error's own, so chainOf says it whole: what it lacks is said empty.」
function errorOf(row: Kept): SacredError {
    const e = row.error;
    const context = (e.context ?? {}) as Record<string, unknown>;
    return {
        ...e,
        id: text(e.id) || row.key,
        severity: text(e.severity) || 'error',
        title: text(e.title),
        why: text(e.why),
        context: { surface: text(context.surface), region: text(context.region) },
    } as unknown as SacredError;
}

function severityOf(row: Kept): 'error' | 'warn' {
    const plain = text(row.error.severity).toLowerCase().replace(/^severity_/, '');
    return plain === 'warn' || plain === 'info' ? 'warn' : 'error';
}

/** 「[Opus 5.5] What the error element says of a row: the chain whole, then what the node counted of it.」 */
export function detailOf(row: Kept): string {
    const error = errorOf(row);
    return [
        chainOf(error),
        `source: ${text(row.error.source)}`,
        `seen:  ${row.count.toLocaleString('en')} times, first ${row.first_seen}, last ${row.last_seen}`,
        ...(typeof row.today === 'number' ? [`today: ${row.today.toLocaleString('en')} times`] : []),
    ].join('\n');
}

/** 「[Opus 5.5] A row pressed: brought to that error as the one error element, whole.」 */
export function openFiring(row: Kept): HTMLElement | null {
    const error = errorOf(row);
    return openErrorElement({ id: `error-${error.id}`, severity: severityOf(row), title: error.title, text: detailOf(row) });
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, said = ''): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (said) el.textContent = said;
    return el;
}

/** What the element is handed. */
export interface SentryDayDrawn {
    day(read: SentryDayRead): void;
    undone(why: string): void;
    errors(rows: Kept[], month: SentryMonth | null): void;
    unkept(why: string): void;
}

/** Exported for tests: the day, drawn into body. raise is +10 of a project. */
export function drawSentryDay(body: HTMLElement, raise: (project: string) => Promise<void>, now: () => number = Date.now): SentryDayDrawn {
    let read: SentryDayRead | null = null;
    let rows: Kept[] = [];
    let month: SentryMonth | null = null;
    let dayWhy = '';
    let errorsWhy = '';

    // 「[Opus 5.5] Drawn again only when what it shows changed, so a row being pressed is not drawn from under it.」
    let drawn = '';
    const draw = () => {
        const day = read?.day ?? new Date(now()).toISOString().slice(0, 10);
        const byToday = countsToday(rows);
        const firing = firingOn(day, rows).slice(0, ERRORS_SHOWN);
        const shown = JSON.stringify([read, firing.map(row => [row.key, row.count, row.today, row.last_seen]), month, dayWhy, errorsWhy]);
        if (shown === drawn) return;
        drawn = shown;
        const view = make('div', 'sd-view');

        view.appendChild(make('div', 'sd-section', `Projects, ${day} UTC`));
        const projects = make('div', 'sd-projects');
        const ordered = [...(read?.projects ?? [])].sort((a, b) => Number(b.full) - Number(a.full) || a.project.localeCompare(b.project));
        for (const one of ordered) {
            const row = make('div', one.full ? 'sd-project sd-full' : 'sd-project');
            row.append(
                make('span', 'sd-name', one.project),
                make('span', 'sd-took', `${one.took} of ${one.per_day}`),
                make('span', 'sd-by', `counted by ${one.counted_by}`),
            );
            if (one.full) {
                const press = pressFrom({ id: `sentry-raise-${one.project}`, title: `+${read?.raised_by ?? 10}`, does: () => raise(one.project) });
                press.element.classList.add('sd-raise');
                row.appendChild(press.element);
            }
            projects.appendChild(row);
        }
        view.appendChild(projects);
        if (month) {
            view.appendChild(make('div', 'sd-month', `This month: ${month.sent} of ${month.per_month} sent to Sentry; at this pace, ${month.projected[0] ?? month.sent} by its end.`));
        }

        view.appendChild(make('div', 'sd-section', byToday
            ? 'Errors firing today, most fired today first'
            : 'Errors seen today, most counted since first seen: this node counts no day'));
        const list = make('div', 'sd-errors');
        for (const one of firing) {
            const row = make('button', `sd-error sd-sev-${severityOf(one)}`);
            row.type = 'button';
            // 「[Opus 5.5] A row of the list that is pressed, as wide as the list: its box is its own (elements fit.ts).」
            row.dataset.ownBox = '';
            row.dataset.key = one.key;
            row.append(
                make('span', 'sd-count', (byToday ? one.today ?? 0 : one.count).toLocaleString('en')),
                make('span', 'sd-title', text(one.error.title)),
                make('span', 'sd-when', `${text(one.error.source)} · ${relative(Date.parse(one.last_seen), now())}`),
            );
            row.addEventListener('click', () => { openFiring(one); });
            list.appendChild(row);
        }
        view.appendChild(list);
        if (firing.length === 0 && !errorsWhy) view.appendChild(make('div', 'sd-said', 'No error seen today.'));
        for (const why of [dayWhy && `The projects' day was not read: ${dayWhy}`, errorsWhy && `The node's errors were not read: ${errorsWhy}`]) {
            if (why) view.appendChild(make('div', 'sd-said', why));
        }
        body.replaceChildren(view);
    };

    draw();
    return {
        day: (said) => { read = said; dayWhy = ''; draw(); },
        undone: (why) => { dayWhy = why; draw(); },
        errors: (said, of) => { rows = said; month = of; errorsWhy = ''; draw(); },
        unkept: (why) => { errorsWhy = why; draw(); },
    };
}

// 「[Opus 5.5] As often as the Sacred Error element asks the node for its errors.」
const ASK_EVERY_MS = 5000;

// 「[Opus 5.5] One Sentry day element, so one follower of the node.」
let following: ReturnType<typeof setInterval> | null = null;

function followNode(body: HTMLElement, drawn: SentryDayDrawn): () => void {
    const ask = () => {
        apiJson<SentryDayRead>('/api/sentry/day')
            .then(said => drawn.day(said))
            .catch((err: unknown) => {
                log.warn(SEG.UI, '[SentryDay] the node did not say its projects\' day', err);
                drawn.undone(err instanceof Error ? err.message : String(err));
            });
        apiJson<{ errors: Kept[]; sentry?: SentryMonth }>('/api/errors')
            .then(said => drawn.errors(said.errors, said.sentry ?? null))
            .catch((err: unknown) => {
                log.warn(SEG.UI, '[SentryDay] the node did not say its errors', err);
                drawn.unkept(err instanceof Error ? err.message : String(err));
            });
    };
    if (following !== null) clearInterval(following);
    ask();
    following = setInterval(() => { if (body.isConnected && !document.hidden) ask(); }, ASK_EVERY_MS);
    return ask;
}

// 「[Opus 5.5] Who this is for: whoever reaches these (audience.ts).」
export const needs = ['/api/sentry/day', '/api/sentry/raise', '/api/errors'] as const;

export function createSentryDayElement(): Element {
    return {
        id: ELEMENT_ID,
        title: 'Sentry day',
        symbol: SentryDay,
        // "Make sentry day dark redder"
        color: '#1a0808',
        renderContent: () => {
            const body = document.createElement('div');
            body.className = 'sentry-day';
            declareScroller(body);
            let ask = () => {};
            // 「[Opus 5.5] +10 asks the node; what it did not do is thrown, and said beside the press.」
            const drawn = drawSentryDay(body, async (project) => {
                await apiJson('/api/sentry/raise', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project }) });
                ask();
            });
            ask = followNode(body, drawn);
            return body;
        },
    };
}

/** Opens the Sentry day element. */
export function openSentryDayElement(): void {
    openElement(ELEMENT_ID);
}

/** 「[Opus 5.5] Whether a link the app was handed is the island's link to this element.」 */
export function isSentryDayLink(urls: string[]): boolean {
    return urls.some(url => url === SENTRY_DAY_LINK || url.startsWith(`${SENTRY_DAY_LINK}?`) || url.startsWith(`${SENTRY_DAY_LINK}/`));
}
