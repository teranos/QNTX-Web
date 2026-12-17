/**
 * 「[Opus 5.5] Sacred Error element — what failed, by who sent it, each one opened whole.」
 */

// "instead we should not want  it to be owned by the ground element all the way at the bottom, but by its own element"
// "and ground at the bottom can simply link to it"
// "I wish to see a sparkline by default at the top, it should contain per project breakdown of errors, or rather, different dsn sender if you get me"
// "i care about where an error came from in the same way i do projects in sentry"
// "clicking on an error should open it up inside of the view, it becomes the whole element inside of it."
// "when opened i want to see the event timeline (as a wide sparkline)"
// "and a big one is being able to filter per dsn sender"

import type { Element } from '@teranos/elements';
import { declareScroller, renderSparkline } from '@teranos/elements';
import { openElement } from './sidebar.ts';
import { apiJson } from './client/http';
import { log, SEG } from './logger';
import { SacredError as SacredErrorSym } from './sym';
import { openTranscriptElement, type TranscriptRead } from './components/element/transcript-element';
import { placeOf, walkOf, type Does } from './ground-element';
import { labelsOf, seenOver, seriesOf, type Window as Span } from './components/sparkline';
import { relative } from './span';

export const ELEMENT_ID = 'sacred-error-element';

// 「[Opus 5.5] How far back every line is drawn: as long as the node keeps an error.」
const KEPT_FOR_MS = 7 * 86_400_000;

/** One different error, as the element draws it. */
export interface Failure {
    key: string;
    /** Who sent it: the source the Error names, as Sentry names a project. */
    project: string;
    /** How bad it is: info, warn, error or panic, the colour it is drawn in. */
    severity: string;
    title: string;
    why: string;
    /** Where it happened, and the line of code that said so. */
    where: string;
    location: string;
    count: number;
    first: string;
    last: string;
    /** How often in each UTC hour, keyed `2026-12-05T01`. */
    hours: Record<string, number>;
    /** The session it happened in, when it happened in one. */
    session?: string;
}

// 「[Opus 5.5] One row of GET /api/errors (server/errors_kept.go errorKept).」
export interface Kept {
    key: string;
    count: number;
    first_seen: string;
    last_seen: string;
    hours?: Record<string, number>;
    // "With rows of most frequently firing errors"
    // 「[Opus 5.5] How often it fired on the UTC day the node read it (QNTX errors_kept_days); a node before it says none.」
    today?: number;
    // 「[Fable 5.2] The Sentry project it goes to (QNTX projectOf); a node before it says none.」
    project?: string;
    error: Record<string, unknown>;
}

type Link = { source?: string; location?: string; message?: string };

function text(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

// 「[Opus 5.5] The severity in either shape: `warn` before error.proto, `SEVERITY_WARN` in it.」
function severityOf(said: string): string {
    const plain = said.toLowerCase().replace(/^severity_/, '');
    return ['info', 'warn', 'error', 'panic'].includes(plain) ? plain : 'error';
}

// 「[Opus 5.5] The Error in either shape sacred-error writes: the one before error.proto, or the one of it.」
function linksOf(error: Record<string, unknown>): Link[] {
    return Array.isArray(error.chain) ? (error.chain as Link[]) : [];
}

/** A row the node kept, as a Failure. */
export function fromKept(kept: Kept): Failure {
    const e = kept.error;
    const chain = linksOf(e);
    const context = (e.context ?? {}) as Record<string, unknown>;
    return {
        key: kept.key,
        project: text(e.source) || text(chain[0]?.source) || 'unnamed',
        severity: severityOf(text(e.severity)),
        title: text(e.title),
        why: text(e.why) || chain.map(link => link.message ?? '').filter(Boolean).join(': '),
        where: [text(context.surface) || text(e.surface), text(context.region) || text(e.region)].filter(Boolean).join(' · '),
        location: text(e.location) || text(chain[0]?.location),
        count: kept.count,
        first: kept.first_seen,
        last: kept.last_seen,
        hours: kept.hours ?? {},
    };
}

// 「[Opus 5.5] The hour a moment falls in, as the node keys one.」
function hourOf(at: string): string {
    return new Date(Date.parse(at)).toISOString().slice(0, 13);
}

function once(key: string, at: string, f: Omit<Failure, 'key' | 'count' | 'first' | 'last' | 'hours' | 'project' | 'severity'>): Failure {
    return { key, project: 'ground', severity: 'error', count: 1, first: at, last: at, hours: { [hourOf(at)]: 1 }, ...f };
}

/** What failed inside the sessions Ground recorded: an API error that ended a turn, and a rite that halted. */
export function failedInSessions(reads: TranscriptRead[]): Failure[] {
    const found: Failure[] = [];
    for (const read of reads) {
        const where = [`session ${read.session.substring(0, 8)}`, walkOf(read), placeOf(read).place].filter(Boolean).join(' · ');
        for (const turn of read.turns) {
            if (turn.speaker === 'error') {
                const colon = turn.text.indexOf(': ');
                found.push(once(`${turn.of}@${turn.at}`, turn.at, {
                    title: colon < 0 ? turn.text : turn.text.substring(0, colon),
                    why: colon < 0 ? '' : turn.text.substring(colon + 2),
                    where, location: '', session: read.session,
                }));
                continue;
            }
            const said = turn.text.split(' ');
            if (turn.speaker !== 'rite' || said[1] !== 'halt') continue;
            found.push(once(turn.of, turn.at, {
                title: `rite ${said[0]} halted`, why: said.length > 2 ? `code ${said[2]}` : '',
                where, location: '', session: read.session,
            }));
        }
    }
    return found;
}

/** What failed on the node's side of Ground: ci.watch itself, and a run it concluded unwell. */
export function failedForGround(done: Does): Failure[] {
    const failed = done.failed.map(failure => once(`failed:${failure.execution_id}:${failure.at}`, failure.at, {
        title: 'ci.watch failed', why: failure.error, where: `ci.watch ${failure.execution_id}`, location: '',
    }));
    const unwell = done.news.filter(news => !news.waiting && news.symbol !== '+').map(news => once(`news:${news.id}`, news.at, {
        title: `${news.name} ${news.note}`,
        why: (news.workflows ?? [])
            .filter(workflow => workflow.conclusion !== 'success' && workflow.conclusion !== 'skipped')
            .map(workflow => `${workflow.name}: ${workflow.conclusion} ${workflow.url}`).join('\n'),
        where: 'left on the status line', location: '',
    }));
    return [...failed, ...unwell];
}

// 「[Opus 5.5] ─── Drawing ──────────────────────────────────────────────────」

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, said = ''): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (said) el.textContent = said;
    return el;
}

// 「[Opus 5.5] The last seven days, by the hour.」
function week(now: number): Span {
    return { start: now - KEPT_FOR_MS, end: now, unit: 'hour' };
}

// 「[Opus 5.5] A line of how often, over the week; wide fills what holds it.」
function line(name: string, hours: Record<string, number>, now: number, wide: boolean): HTMLElement {
    const span = week(now);
    const seen = seenOver(name, hours);
    const holder = make('span', wide ? 'se-timeline' : 'se-spark');
    holder.innerHTML = renderSparkline(seriesOf(seen.times, span, seen.weights), labelsOf(span), name);
    const svg = holder.querySelector('svg');
    if (svg) {
        // 「[Opus 5.5] The shared line is drawn 80 by 16; here it is as wide as its place, its stroke as thin as it was.」
        svg.removeAttribute('style');
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.querySelector('polyline')?.setAttribute('vector-effect', 'non-scaling-stroke');
    }
    if (!wide) return holder;
    const timeline = make('div', 'se-timeline-holder');
    const scale = make('div', 'se-scale');
    scale.append(make('span', '', '7 days ago'), make('span', '', 'now'));
    timeline.append(holder, scale);
    return timeline;
}

function summed(failures: Failure[]): Record<string, number> {
    const hours: Record<string, number> = {};
    for (const f of failures) for (const [hour, n] of Object.entries(f.hours)) hours[hour] = (hours[hour] ?? 0) + n;
    return hours;
}

function times(n: number): string {
    return n === 1 ? 'once' : `${n.toLocaleString('en')}×`;
}

/** What the element is handed. */
export interface SacredErrors {
    kept(rows: Kept[]): void;
    unkept(why: string): void;
    does(answer: Does): void;
    undone(why: string): void;
    read(reads: TranscriptRead[], onChoose: (session: string) => void): void;
}

/** Exported for tests: what failed, drawn into body. */
export function drawErrors(body: HTMLElement, now: () => number = Date.now): SacredErrors {
    let fromNode: Failure[] = [];
    let fromGround: Failure[] = [];
    let fromSessions: Failure[] = [];
    let said: string[] = [];
    let choose: (session: string) => void = () => {};
    // 「[Opus 5.5] Which project is shown alone, and which error is open: nothing is everything, and the list.」
    let only: string | null = null;
    let open: string | null = null;

    const all = () => [...fromNode, ...fromGround, ...fromSessions]
        .sort((a, b) => Date.parse(b.last) - Date.parse(a.last));

    // 「[Opus 5.5] Drawn again only when what it shows changed, so a line being read is not drawn from under the reader.」
    let drawn = '';
    const draw = () => {
        const failures = all();
        const now = JSON.stringify([failures, said, only, open]);
        if (now === drawn) return;
        drawn = now;
        const opened = failures.find(f => f.key === open);
        body.replaceChildren(opened ? detail(opened) : list(failures));
    };

    const list = (failures: Failure[]): HTMLElement => {
        const view = make('div', 'se-view');
        const projects = new Map<string, Failure[]>();
        for (const f of failures) (projects.get(f.project) ?? projects.set(f.project, []).get(f.project)!).push(f);

        const top = make('div', 'se-projects');
        for (const [project, of] of [...projects].sort((a, b) => a[0].localeCompare(b[0]))) {
            const row = make('button', 'se-project');
            row.type = 'button';
            // 「[Opus 5.5] A row of the list that is pressed, as wide as the list: its box is its own (elements fit.ts).」
            row.dataset.ownBox = '';
            row.classList.toggle('se-only', only === project);
            row.classList.toggle('se-other', only !== null && only !== project);
            row.append(make('span', 'se-project-name', project), line(project, summed(of), now(), false), make('span', 'se-count', times(of.reduce((n, f) => n + f.count, 0))));
            row.addEventListener('click', () => { only = only === project ? null : project; draw(); });
            top.appendChild(row);
        }
        view.appendChild(top);

        const shown = failures.filter(f => only === null || f.project === only);
        const rows = make('div', 'se-rows');
        for (const f of shown) {
            const row = make('button', 'se-row');
            row.type = 'button';
            row.dataset.ownBox = '';
            const head = make('span', 'se-head');
            head.append(make('span', `se-title se-${f.severity}`, f.title), make('span', 'se-when', `${times(f.count)} · ${relative(Date.parse(f.last), now())}`));
            row.appendChild(head);
            if (f.why) row.appendChild(make('span', 'se-why', f.why));
            row.addEventListener('click', () => { open = f.key; draw(); });
            rows.appendChild(row);
        }
        view.appendChild(rows);
        for (const one of said) view.appendChild(make('div', 'se-said', one));
        if (failures.length === 0 && said.length === 0) view.appendChild(make('div', 'se-said', 'Nothing failed.'));
        return view;
    };

    const detail = (f: Failure): HTMLElement => {
        const view = make('div', 'se-view se-open');
        const back = make('button', 'se-back', '← every error');
        back.type = 'button';
        back.addEventListener('click', () => { open = null; draw(); });
        view.append(back, make('div', `se-open-title se-${f.severity}`, f.title));
        view.appendChild(make('div', 'se-meta', `${f.project} · ${times(f.count)} · first ${relative(Date.parse(f.first), now())} · last ${relative(Date.parse(f.last), now())}`));
        if (f.why) view.appendChild(make('div', 'se-open-why', f.why));
        if (f.where) view.appendChild(make('div', 'se-meta', f.where));
        if (f.location) view.appendChild(make('div', 'se-meta', f.location));
        if (f.session) {
            const session = f.session;
            const opens = make('button', 'se-back', `open session ${session.substring(0, 8)}`);
            opens.type = 'button';
            opens.addEventListener('click', () => { choose(session); });
            view.appendChild(opens);
        }
        // 「[Opus 5.5] Under what it says: the row that was pressed stands where the words are now, so the」
        // 「[Opus 5.5] pointer that opened it rests on them, and the line's tooltip covers nothing.」
        view.appendChild(line(f.title, f.hours, now(), true));
        return view;
    };

    // 「[Opus 5.5] What could not be read is said below the list, one line for each.」
    let unkeptWhy = '';
    let undoneWhy = '';
    const resay = () => {
        said = [unkeptWhy && `The node's errors were not read: ${unkeptWhy}`, undoneWhy && `What the node does for Ground was not read: ${undoneWhy}`].filter(Boolean);
        draw();
    };

    draw();
    return {
        kept: (rows) => { fromNode = rows.map(fromKept); unkeptWhy = ''; resay(); },
        unkept: (why) => { fromNode = []; unkeptWhy = why; resay(); },
        does: (answer) => { fromGround = failedForGround(answer); undoneWhy = ''; resay(); },
        undone: (why) => { fromGround = []; undoneWhy = why; resay(); },
        read: (reads, onChoose) => { fromSessions = failedInSessions(reads); choose = onChoose; draw(); },
    };
}

// 「[Opus 5.5] ─── Element ──────────────────────────────────────────────────」

// 「[Opus 5.5] As often as Ground asks the node what it does for Ground.」
const ASK_EVERY_MS = 5000;

// 「[Opus 5.5] One Sacred Error element, so one follower of the node.」
let following: ReturnType<typeof setInterval> | null = null;

function followNode(body: HTMLElement, errors: SacredErrors): void {
    const ask = () => {
        apiJson<{ errors: Kept[] }>('/api/errors')
            .then(answer => errors.kept(answer.errors))
            .catch((err: unknown) => {
                log.warn(SEG.UI, '[SacredErrorElement] the node did not say its errors', err);
                errors.unkept(err instanceof Error ? err.message : String(err));
            });
        apiJson<Does>('/am/ground')
            .then(answer => errors.does(answer))
            .catch((err: unknown) => {
                log.warn(SEG.UI, '[SacredErrorElement] the node did not say what it does for Ground', err);
                errors.undone(err instanceof Error ? err.message : String(err));
            });
    };
    if (following !== null) clearInterval(following);
    ask();
    following = setInterval(() => { if (body.isConnected && !document.hidden) ask(); }, ASK_EVERY_MS);
}

// 「[Opus 5.5] Who this is for: whoever reaches these (audience.ts).」
export const needs = ['/api/errors', '/am/ground', '/api/transcripts'] as const;

export function createSacredErrorElement(): Element {
    return {
        id: ELEMENT_ID,
        title: 'Sacred Error',
        symbol: SacredErrorSym,
        color: 'var(--sacred-ground)',
        renderContent: () => {
            const body = document.createElement('div');
            body.className = 'sacred';
            declareScroller(body);
            const errors = drawErrors(body);
            followNode(body, errors);
            apiJson<{ transcripts: TranscriptRead[] }>('/api/transcripts')
                .then(answer => errors.read(answer.transcripts, openTranscriptElement))
                .catch((err: unknown) => {
                    log.error(SEG.UI, '[SacredErrorElement] the node did not list the sessions Ground recorded', err);
                });
            return body;
        },
    };
}

/** Opens the Sacred Error element. */
export function openSacredErrorElement(): void {
    openElement(ELEMENT_ID);
}
