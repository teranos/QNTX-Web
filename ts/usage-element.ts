/**
 * 「[Fable 5.2] Usage element — what GitHub bills each repository against its ceiling a week, what Sentry took, and」
 * 「[Fable 5.2] what Claude Code says of its week. The three are never added together.」
 */

// "did i mention like a ceiling per repo that is there by default? like 3.00 per week ?"
// "the scenario is: we hit one of those ceilings, it becoems a live activity, i open the element we work on now, the ceiling hit item is clear because only it will have visual language that indicates its hit, so its redder."
// "when you open it it comes a more orangeish red with diagonal lines, and when you press pause, it stays yellow until its limit reset."
// "and when i press +0.50, that project limit for that week becomes 3.50, and it becomes the normal operational color and when it's ceiling hit's again, the story starts over"
// "so i have good control over where i allocate spend to, given a week."

import type { Element } from '@teranos/elements';
import { declareScroller } from '@teranos/elements';
import type { SacredError } from 'sacred-error';
import { openElement } from './sidebar.ts';
import { apiJson } from './client/http';
import { log, SEG } from './logger';
import { Usage } from './sym';
import { chainOf } from './components/sacred';
import type { Kept } from './sacred-error-element';
import approved from './usage.css' with { type: 'text' };
import live from './usage-live.css' with { type: 'text' };

export const ELEMENT_ID = 'usage-element';

// 「[Fable 5.2] The links that open here: the island's of today, <scheme>://sentry-day (QNTX server/phones_sentry.go」
// 「[Fable 5.2] sentryDayLink), and qntx://usage, with owner/name after it for one repository.」
const SENTRY_DAY_LINK = 'qntx://sentry-day';
const USAGE_LINK = 'qntx://usage';

// 「[Fable 5.2] How many errors a project shows, the most fired today first, and how many its "show more" does.」
const ERRORS_FIRST = 5;
// 「[Fable 5.2] The letters a name has room for (usage.css .head); a longer one goes on below.」
const NAME_FITS = 13;
const ERRORS_SHOWN = 25;
// 「[Fable 5.2] How many rows a source shows before its name is pressed.」
const ROWS_FIRST = 2;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** 「[Fable 5.2] One repository, as GET /api/usage says it (QNTX server/usage.go usageRepo).」 */
export interface RepoUsage {
    repo: string;
    name: string;
    billed: number;
    /** 「[Fable 5.2] Its ceiling a week; ceiling is that with what was given on top this week.」 */
    each: number;
    ceiling: number;
    hit: boolean;
    paused: boolean;
    hours: number[];
    per_day: number;
    jobs: { name: string; billed: number; runs: number; longest: number }[];
    not_done?: string;
}

export interface OwnerUsage {
    name: string;
    billed: number;
    gross: number;
    max: number | null;
    per_day: number;
    until: string;
    why?: string;
    repos: RepoUsage[];
}

export interface GitHubUsage {
    owners: OwnerUsage[];
    each: number;
    gives: number;
    until: string;
    why?: string;
}

export interface ClaudeUsage {
    /** 「[Opus 5.6] baseline is what a day of the weeks before used, where the node knows of any.」 */
    windows: { name: string; used: number; per_day: number; baseline?: number; until: string; hours: number[] }[];
    why?: string;
    logins?: ClaudeLogin[];
    logins_why?: string;
}

/**
 * "so you can see how your 1y logins are on different namespaces and if action is needed."
 *
 * 「[Opus 5.6] The one-year login of a namespace, as the node says it (QNTX server/year_logins.go yearLogin): when it」
 * 「[Opus 5.6] ends, who logged in, and act where somebody has to log in again.」
 */
export interface ClaudeLogin {
    namespace: string;
    ends?: string;
    by?: string;
    mail?: string;
    act: boolean;
    why?: string;
}

export interface UsageRead {
    github: GitHubUsage;
    claude: ClaudeUsage;
}

/** 「[Fable 5.2] What Sentry took, as GET /api/usage/sentry says it.」 */
export interface SentryUsage {
    took: number;
    of: number;
    until: string;
    raised_by: number;
    why?: string;
    projects: { project: string; took: number; per_day: number; cap: number; full: boolean; paused: boolean; hours: number[]; why?: string }[];
}

/** 「[Fable 5.2] The presses, each settled once the node did it; what it did not do is thrown.」 */
export interface UsagePresses {
    give(repo: string): Promise<void>;
    pause(repo: string, paused: boolean): Promise<void>;
    /** "just like the sentry one, i want to be able to edit the 3.00" */
    own(repo: string, dollars: number): Promise<void>;
    each(dollars: number): Promise<void>;
    /** 「[Opus 5.5] GitHub's own budget of an organization's Actions a month, in whole dollars.」 */
    max(owner: string, dollars: number): Promise<void>;
    raise(project: string): Promise<void>;
    say(project: string, said: { paused?: boolean; per_day?: number }): Promise<void>;
    /** 「[Opus 5.6] Begins the login of a namespace to Claude, and gives where to log in.」 */
    logIn(namespace: string): Promise<string>;
    /** 「[Opus 5.6] Finishes it, with the code shown there.」 */
    code(namespace: string, code: string): Promise<void>;
}

export interface UsageDrawn {
    usage(read: UsageRead): void;
    sentry(read: SentryUsage): void;
    errors(rows: Kept[]): void;
    /** 「[Fable 5.2] What was not read, and why; what was read before stands under it.」 */
    unread(what: 'usage' | 'sentry' | 'errors', why: string): void;
    open(link: UsageLink): void;
}

function text(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

/** 「[Fable 5.2] The whole of an error: its call chain as sacred-error says it, then what the node counted of it.」 */
export function detailOf(row: Kept): string {
    const e = row.error;
    const context = (e.context ?? {}) as Record<string, unknown>;
    const error = {
        ...e,
        id: text(e.id) || row.key,
        severity: text(e.severity) || 'error',
        title: text(e.title),
        why: text(e.why),
        context: { surface: text(context.surface), region: text(context.region) },
    } as unknown as SacredError;
    return [
        chainOf(error),
        `source: ${text(e.source)}`,
        `seen:  ${row.count.toLocaleString('en')} times, first ${row.first_seen}, last ${row.last_seen}`,
        `today: ${(row.today ?? 0).toLocaleString('en')} times`,
    ].join('\n');
}

/** 「[Fable 5.2] The errors of one project that fired today, the most fired first.」 */
export function firingOf(project: string, rows: Kept[]): Kept[] {
    return rows.filter(row => row.project === project && (row.today ?? 0) > 0)
        .sort((a, b) => (b.today ?? 0) - (a.today ?? 0) || b.count - a.count)
        .slice(0, ERRORS_SHOWN);
}

const dollars = (n: number) => `$${n.toFixed(2)}`;
const total = (hours: number[]) => hours.reduce((a, b) => a + b, 0);

// "Could be tomorrow, tonight, in two weeks"
function span(ms: number): string {
    const [n, unit] = ms >= DAY ? [Math.floor(ms / DAY), 'day'] : [Math.max(Math.floor(ms / HOUR), 0), 'hour'];
    return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

/** 「[Fable 5.2] How long what is left lasts at this rate, against when it is whole again.」 */
export function lasts(used: number, most: number, perDay: number, until: string, now: number): string {
    const whole = Date.parse(until);
    if (Number.isNaN(whole)) return '';
    if (used >= most) return `back in ${span(whole - now)}`;
    const left = perDay > 0 ? (most - used) / perDay * DAY : Infinity;
    if (now + left < whole) return `${span(left)} left`;
    const on = new Date(whole);
    return `lasts to ${whole - now <= 7 * DAY
        ? on.toLocaleDateString('en-GB', { weekday: 'short' })
        : on.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`;
}

// "seeing you will have left before reset, that is the noteworthy event, but it matters most in 3, 2 and 1 day before,
// if then our expenditure isnt fast enough, we will know we would have left, and we need to go harder on our agents."
// "at current rate / 3% left after reset"
/** 「[Opus 5.6] What a week of Claude Code would have left when it begins again, in two lines.」 */
export function wouldHaveLeft(used: number, perDay: number, until: string, now: number): [string, string, boolean] {
    const whole = Date.parse(until);
    const left = Math.round(100 - used - perDay * (whole - now) / DAY);
    if (used >= 100 || left < 0) return [lasts(used, 100, perDay, until, now), '', false];
    if (!(left > 0 && whole > now && whole - now <= 3 * DAY)) return ['', '', false];
    // "having 70% left after reset is quite bad."
    // 「[Opus 5.6] Bad is more than one day of the seven gone unused.」
    return ['at current rate', `${left}% left after reset`, left > 100 / 7];
}

// "you see a line, and how much you used is red, and what's available is green, and the burn rate and date is like that section that you will be using is orange"
const SPENT = ['#ff3b30', '#ff9500'] as const;
// "it's more like you cashed in green, it's not like there is red, but there is blue which is the prediction. and Purple being cashed in."
const CASHED_IN = ['#af52de', '#007aff'] as const;

/** 「[Opus 5.6] A week as one line: what is used, what will be at this rate before it begins again, and in green what is left.」 */
export function weekLine(used: number, most: number, perDay: number, until: string, now: number, [took, next]: readonly [string, string] = SPENT): string {
    const days = Math.max(0, (Date.parse(until) - now) / DAY) || 0;
    const at = (n: number) => `${(Math.min(1, n / most) * 100).toFixed(2)}%`;
    const is = at(used), will = at(used + perDay * days);
    return `linear-gradient(90deg,${took} ${is},${next} ${is},${next} ${will},#34c759 ${will})`;
}

// "and baseline, +4% so no more /d but simply + or - N%"
/** 「[Opus 5.6] The last day against a day of the weeks before; nothing where the node knows none of them.」 */
export function againstBefore(perDay: number, baseline: number | undefined): string {
    if (baseline === undefined) return '';
    const off = Math.round(perDay - baseline);
    return `${off < 0 ? '-' : '+'}${Math.abs(off)}%`;
}

/** 「[Opus 5.6] The day a login ends.」 */
const dayOf = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** 「[Opus 5.6] Where a namespace's agent is logged in to Claude: agents login.」 */
const loginOf = (namespace: string) => `/api/agents/${encodeURIComponent(namespace)}/login`;

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, said = ''): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (said) el.textContent = said;
    return el;
}

const SVG = 'http://www.w3.org/2000/svg';
function svg(tag: string, attributes: Record<string, string>): SVGElement {
    const el = document.createElementNS(SVG, tag) as SVGElement;
    for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
    return el;
}

/** 「[Fable 5.2] The last hours as a line, each hour marked; an hour with nothing beside it draws none.」 */
function spark(hours: number[], most: number): SVGElement {
    const drawn = svg('svg', { viewBox: '0 0 100 28', preserveAspectRatio: 'none', role: 'img', 'aria-label': 'Last 24 hours' });
    const x = (i: number) => (0.6 + i / Math.max(hours.length - 1, 1) * 98.8).toFixed(2);
    const y = (v: number) => (26.5 - v / (most || 1) * 24).toFixed(2);
    hours.forEach((_, i) => drawn.appendChild(svg('line', { class: 'hr', x1: x(i), x2: x(i), y1: '1', y2: '27' })));
    let run: string[] = [];
    const end = () => {
        if (run.length > 1) drawn.appendChild(svg('polyline', { class: 'ln', points: run.join(' ') }));
        run = [];
    };
    hours.forEach((v, i) => {
        if (!v && !hours[i - 1] && !hours[i + 1]) { end(); return; }
        run.push(`${x(i)},${y(v)}`);
        if (!v && !hours[i + 1]) end();
    });
    end();
    return drawn;
}

function pen(): SVGElement {
    const drawn = svg('svg', { class: 'sk', viewBox: '0 0 18 18', 'aria-hidden': 'true' });
    drawn.appendChild(svg('path', { d: 'M3,15 l1,-4 l8.5,-8.5 l3,3 l-8.5,8.5 z M10.5,4.5 l3,3' }));
    return drawn;
}

// "can you make the fold out feel satisfying?"
// 「[Fable 5.2] A soft spring: quick off the mark, a hair past its end, and at rest.」
const SPRING = (() => {
    const z = 0.78, w = 11, wd = w * Math.sqrt(1 - z * z);
    const at = (t: number) => 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + z * w / wd * Math.sin(wd * t));
    return `linear(${Array.from({ length: 41 }, (_, i) => i === 40 ? '1' : at(i / 40 * 0.62).toFixed(4)).join(',')})`;
})();
const SETTLE = 'cubic-bezier(.2,.8,.2,1)';
const OPENS_MS = 560;

function moves(el: HTMLElement): boolean {
    return typeof el.animate === 'function' && el.isConnected && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function moveFold(el: HTMLElement, open: boolean): void {
    const from = el.getBoundingClientRect().height;
    if (typeof el.getAnimations === 'function') el.getAnimations({ subtree: true }).forEach(a => a.cancel());
    el.inert = !open;
    const to = open ? el.getBoundingClientRect().height : 0;
    if (!moves(el) || from === to) return;
    el.animate({ height: [`${from}px`, `${to}px`] }, { duration: open ? OPENS_MS : 380, easing: open ? SPRING : SETTLE });
    if (!open) return;
    el.querySelectorAll<HTMLElement>(':scope > div > .limit, :scope > div > .why > .one, :scope > div > .four > *, :scope > div > .set, :scope > div > .row, :scope > div > .source, :scope > div > .whole').forEach((one, i) =>
        one.animate({ opacity: [0, 1], transform: ['translateY(-10px)', 'none'] }, { duration: 340, delay: 60 + i * 45, easing: SETTLE, fill: 'backwards' }));
}

/** 「[Fable 5.2] One row of a source, whatever it is: a repository, a project, or a week of Claude Code.」 */
interface Row {
    key: string;
    name: string;
    hours: number[];
    number: string;
    tone: '' | 'hit' | 'held';
    /** "placed just like the sparkline is placed, but it's text with its own bg" */
    stamp?: { className: string; says: string };
    /** "i think we need to just replace the sparkline itself with usage as its own" */
    week?: string;
    inside?: () => Node[];
}

/** Exported for tests: what is used, drawn into body. */
export function drawUsage(body: HTMLElement, presses: UsagePresses, now: () => number = Date.now, scroller: HTMLElement = body): UsageDrawn {
    let read: UsageRead | null = null;
    let sentry: SentryUsage | null = null;
    let rows: Kept[] = [];
    const unread = { usage: '', sentry: '', errors: '' };
    // 「[Fable 5.2] One of each is open at a time: a row, a line of what drives it, and a source by its name.」
    const open = { row: '', why: '', all: '', rest: '', logins: '', more: false };
    const typing = new Map<string, string>();
    const busy = new Set<string>();
    const refused = new Map<string, string>();
    // 「[Opus 5.6] Where to log in, by the row of a login begun and not finished.」
    const began = new Map<string, string>();
    let scrollTo = '';

    const line = (said: string) => make('p', 'said', said);

    const fold = (id: string, isOpen: boolean, inside: Node[]): HTMLElement => {
        const el = make('div', 'fold');
        el.dataset.fold = id;
        el.inert = !isOpen;
        const held = make('div', '');
        held.append(...inside);
        el.appendChild(held);
        return el;
    };

    // 「[Fable 5.2] The folds move where they stand; nothing is drawn again for them, so nothing jumps.」
    let movingUntil = 0;
    const foldsOf = (id: string) => [...body.querySelectorAll<HTMLElement>('.fold')].filter(el => el.dataset.fold === id);
    const pressOf = (id: string) => [...body.querySelectorAll<HTMLElement>('[data-opens]')].filter(el => el.dataset.opens === id);
    const turn = (id: string, isOpen: boolean) => {
        movingUntil = performance.now() + OPENS_MS;
        foldsOf(id).forEach(el => moveFold(el, isOpen));
        pressOf(id).forEach(el => el.setAttribute('aria-expanded', String(isOpen)));
    };
    const flip = (kind: 'row' | 'why' | 'all' | 'logins', id: string) => {
        const was = open[kind];
        open[kind] = was === id ? '' : id;
        if (was) turn(was, false);
        if (open[kind]) turn(id, true);
    };

    const button = (className: string, opens: string, isOpen: boolean, does: () => void): HTMLButtonElement => {
        const el = make('button', className);
        el.type = 'button';
        el.dataset.ownBox = '';
        if (opens) {
            el.dataset.opens = opens;
            el.setAttribute('aria-expanded', String(isOpen));
        }
        el.addEventListener('click', does);
        return el;
    };

    // 「[Fable 5.2] A press the node carries out: dim until it did, and what it did not do said in the row pressed.」
    const carry = (key: string, does: () => Promise<void>) => {
        if (busy.has(key)) return;
        busy.add(key);
        refused.delete(key);
        draw();
        does().catch((err: unknown) => {
            log.warn(SEG.UI, '[Usage] a press was not done', err);
            refused.set(key, err instanceof Error ? err.message : String(err));
        }).finally(() => {
            busy.delete(key);
            const next = waiting.get(key);
            waiting.delete(key);
            if (next) carry(key, next); else draw();
        });
    };
    // 「[Fable 5.2] A number said while a press is carried out is carried out after it, and not lost.」
    const waiting = new Map<string, () => Promise<void>>();
    const edit = (key: string, does: () => Promise<void>) => { if (busy.has(key)) waiting.set(key, does); else carry(key, does); };
    const press = (className: string, said: string, label: string, key: string, does: () => Promise<void>): HTMLButtonElement => {
        const el = button(className, '', false, () => carry(key, does));
        el.textContent = said;
        el.dataset.focus = `${className} ${key}`;
        el.setAttribute('aria-label', label);
        el.classList.toggle('busy', busy.has(key));
        return el;
    };

    const value = (id: string, stands: string, before: Node[], after: string, label: string, set: (n: number) => void): HTMLLabelElement => {
        const el = make('label', 'value');
        const input = make('input', '');
        input.inputMode = 'decimal';
        input.dataset.focus = `value ${id}`;
        input.setAttribute('aria-label', label);
        input.value = typing.get(id) ?? stands;
        const fits = () => { input.style.width = `${input.value.length + 0.2}ch`; };
        fits();
        input.addEventListener('input', () => { typing.set(id, input.value); fits(); });
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') input.blur();
            // 「[Fable 5.2] Outside Usage's own root a field in it is not seen to be one: what is typed here is no shortcut of the page.」
            if (e.key !== 'Escape') e.stopPropagation();
        });
        input.addEventListener('blur', () => {
            if (!typing.has(id)) return;
            typing.delete(id);
            const n = Number(input.value);
            if (input.value.trim() !== '' && n > 0 && input.value !== stands) set(n);
            input.value = stands;
            fits();
        });
        const held = make('span', '');
        held.append(input, after);
        if (before.length) {
            const ahead = make('span', '');
            ahead.append(...before);
            el.appendChild(ahead);
        }
        el.appendChild(held);
        return el;
    };

    const why = (key: string, title: string, number: string, whole: string): Node[] => {
        const el = button('one', key, open.why === key, () => flip('why', key));
        el.append(make('span', '', title), make('span', 'num', number));
        return [el, fold(key, open.why === key, [make('p', 'whole', whole)])];
    };

    const rowOf = (row: Row, most: number): HTMLElement => {
        const isOpen = open.row === row.key && !!row.inside;
        const el = make('div', ['row', row.tone].filter(Boolean).join(' '));
        el.dataset.row = row.key;
        const graph = row.stamp ? make('span', `stamp ${row.stamp.className}`, row.stamp.says) : make('span', row.week ? 'graph week' : 'graph');
        if (row.week) graph.style.setProperty('--line', row.week);
        else if (!row.stamp) graph.append(spark(row.hours, most));
        const head = button('head', row.inside ? row.key : '', isOpen, () => { if (row.inside) flip('row', row.key); });
        head.append(make('span', row.name.length > NAME_FITS ? 'long' : '', row.name), graph, make('span', 'num', row.number));
        el.appendChild(head);
        if (row.inside) {
            const said = refused.get(row.key);
            el.appendChild(fold(row.key, isOpen, [...row.inside(), ...(said ? [line(said)] : [])]));
        }
        return el;
    };

    // "and the one running out first on top"
    const source = (key: string, says: [string, string, string, string], all: Row[], sets: Node[], said: string, last: Node[] = []): HTMLElement => {
        const el = make('section', 'source');
        const widest = Math.max(5, ...all.map(row => row.number.length));
        el.style.setProperty('--num', `${widest}ch`);
        const most = Math.max(0, ...all.flatMap(row => row.hours));
        const first = all.filter((row, i) => row.tone !== '' || (i < ROWS_FIRST && total(row.hours) > 0));
        const others = all.filter(row => !first.includes(row));
        const folds = others.length > 0 || sets.length > 0 || last.length > 0;
        const name = button('name', folds ? key : '', open.all === key, () => { if (folds) flip('all', key); });
        says.forEach((one, i) => name.appendChild(make('span', i % 2 ? 'num' : '', one)));
        el.appendChild(name);
        if (said) el.appendChild(line(said));
        if (sets.length) el.appendChild(fold(key, open.all === key, sets));
        el.append(...first.map(row => rowOf(row, most)));
        if (others.length || last.length) el.appendChild(fold(key, open.all === key, [...others.map(row => rowOf(row, most)), ...last]));
        return el;
    };

    const repoRow = (one: RepoUsage, github: GitHubUsage): Row => ({
        key: one.repo, name: one.name, hours: one.hours, number: dollars(one.billed),
        tone: one.paused ? 'held' : one.hit ? 'hit' : '',
        week: weekLine(one.billed, one.ceiling, one.per_day, github.until, now()),
        inside: () => {
            const limit = make('div', 'limit');
            limit.append(make('span', '', `${dollars(one.billed)}/${dollars(one.ceiling)}`),
                make('span', 'num', one.hit || one.paused ? `back in ${span(Date.parse(github.until) - now())}` : 'this week'));
            const inside: Node[] = [limit];
            if (one.not_done) inside.push(line(one.not_done));
            if (one.jobs.length) {
                const jobs = make('div', 'why');
                for (const job of one.jobs) {
                    jobs.append(...why(`${one.repo} ${job.name}`, job.name, dollars(job.billed),
                        job.runs === 1 ? `1 job, ${job.longest} minutes` : `${job.runs} jobs, up to ${job.longest} minutes each`));
                }
                inside.push(jobs);
            }
            const four = make('div', 'four');
            four.appendChild(press('a', `+${dollars(github.gives)}`, `${dollars(github.gives)} more this week for ${one.name}`, one.repo, () => presses.give(one.repo)));
            const given = one.ceiling - one.each;
            const own = value(one.repo, one.each.toFixed(2), [pen()], given > 0 ? ` +${given.toFixed(2)}/week` : '/week', `${one.name} a week in dollars`,
                n => edit(one.repo, () => presses.own(one.repo, n)));
            own.classList.add('bc');
            // "i want the pause to be there as well"
            four.append(own, press('d', one.paused ? 'Resume' : 'Pause', one.paused ? `Let ${one.name} run again` : `Pause ${one.name} until Monday`, one.repo,
                () => presses.pause(one.repo, !one.paused)));
            inside.push(four);
            return inside;
        },
    });

    const set = (said: string, stands: Node): HTMLElement => {
        const el = make('div', 'set');
        el.append(make('span', '', said), stands);
        return el;
    };

    const gitHub = (): Node[] => {
        const drawn: Node[] = [make('h2', '', 'GitHub')];
        const github = read?.github;
        if (unread.usage) drawn.push(line(unread.usage));
        if (!github) return drawn;
        if (github.why) drawn.push(line(github.why));
        const bills = github.owners.filter(owner => owner.billed > 0 || owner.repos.some(one => one.hit));
        for (const owner of bills) {
            const sets: Node[] = [];
            // "The $20.00 is shown, but you can't change it there. lame"
            const most = `max ${owner.name}`;
            if (owner.max !== null) sets.push(set('Max a month, $', value(most, owner.max.toFixed(2), [], '', 'Max a month in dollars', n => edit(most, () => presses.max(owner.name, n)))));
            if (refused.get(most)) sets.push(line(refused.get(most)!));
            sets.push(set('Each repo a week, $', value('each', github.each.toFixed(2), [], '', 'Each repo a week in dollars', n => edit('each', () => presses.each(n)))));
            const said = refused.get('each');
            if (said) sets.push(line(said));
            drawn.push(source(owner.name, [
                owner.name, `${dollars(owner.per_day)} per day`,
                owner.max === null ? dollars(owner.billed) : `${dollars(owner.billed)}/${dollars(owner.max)}`,
                owner.max === null ? '' : lasts(owner.billed, owner.max, owner.per_day, owner.until, now()),
            ], owner.repos.map(one => repoRow(one, github)), sets, owner.why ?? ''));
        }
        // 「[Fable 5.2] Who is billed nothing is behind a faint "show more"; a press on one says its gross.」
        const free = github.owners.filter(owner => !bills.includes(owner));
        if (free.length) {
            const more = fold('more', open.more, free.map(owner => {
                const el = make('section', 'source line');
                const name = button('set', owner.name, open.all === owner.name, () => flip('all', owner.name));
                name.append(make('span', '', owner.name), make('span', 'num', owner.why ? '' : dollars(owner.billed)));
                const gross = set('gross', make('span', 'num', dollars(owner.gross)));
                gross.classList.add('soft');
                el.append(name, fold(owner.name, open.all === owner.name, [owner.why ? line(owner.why) : gross]));
                return el;
            }));
            const shows = button('more', 'more', open.more, () => {
                open.more = !open.more;
                shows.textContent = open.more ? 'show less' : 'show more';
                turn('more', open.more);
            });
            shows.textContent = open.more ? 'show less' : 'show more';
            drawn.push(more, shows);
        }
        return drawn;
    };

    const projectRow = (one: SentryUsage['projects'][number], raisedBy: number): Row => {
        const key = `sentry ${one.project}`;
        return {
            key, name: one.project, hours: one.hours, number: one.paused ? 'off' : total(one.hours).toLocaleString('en'),
            // "when you press pause, it stays yellow"
            tone: one.paused ? 'held' : one.full ? 'hit' : '',
            inside: () => {
                const inside: Node[] = [];
                if (one.full) {
                    const limit = make('div', 'limit');
                    limit.append(make('span', '', `${one.took}/${one.per_day}`), make('span', 'num', 'today'));
                    inside.push(limit);
                }
                for (const said of [one.why, unread.errors]) if (said) inside.push(line(said));
                const firing = firingOf(one.project, rows);
                if (firing.length) {
                    const errors = make('div', 'why');
                    const drawn = (row: Kept) => why(`${key} ${row.key}`, text(row.error.title), (row.today ?? 0).toLocaleString('en'), detailOf(row));
                    errors.append(...firing.slice(0, ERRORS_FIRST).flatMap(drawn));
                    if (firing.length > ERRORS_FIRST) {
                        const rest = `${key} rest`;
                        const shows = button('more', rest, open.rest === rest, () => {
                            open.rest = open.rest === rest ? '' : rest;
                            shows.textContent = open.rest ? 'show less' : 'show more';
                            turn(rest, !!open.rest);
                        });
                        shows.textContent = open.rest === rest ? 'show less' : 'show more';
                        errors.append(fold(rest, open.rest === rest, firing.slice(ERRORS_FIRST).flatMap(drawn)), shows);
                    }
                    inside.push(errors);
                }
                const four = make('div', 'four');
                const raised = one.per_day - one.cap;
                const cap = value(key, String(one.cap), [pen()], raised > 0 ? ` +${raised}/day` : '/day', `${one.project} cap a day`,
                    n => edit(key, () => presses.say(one.project, { per_day: Math.round(n) })));
                cap.classList.add('bc');
                four.append(
                    press('a', `+${raisedBy}`, `${raisedBy} more today for ${one.project}`, key, () => presses.raise(one.project)),
                    cap,
                    press('d', one.paused ? 'Resume' : 'Pause', `${one.paused ? 'Resume' : 'Pause'} sending ${one.project} to Sentry`, key,
                        () => presses.say(one.project, { paused: !one.paused })),
                );
                inside.push(four);
                return inside;
            },
        };
    };

    const ofSentry = (): Node[] => {
        const drawn: Node[] = [make('h2', '', 'Sentry')];
        if (unread.sentry) drawn.push(line(unread.sentry));
        if (!sentry) return drawn;
        const said = sentry;
        const perDay = total(said.projects.filter(one => !one.paused && !one.full).map(one => total(one.hours)));
        const projects = [...said.projects].sort((a, b) => Number(b.full) - Number(a.full) || total(b.hours) - total(a.hours) || a.project.localeCompare(b.project));
        drawn.push(source('sentry', [
            'Errors', `${perDay} per day`, `${said.took}/${said.of}`, said.why ? '' : lasts(said.took, said.of, perDay, said.until, now()),
        ], projects.map(one => projectRow(one, said.raised_by)), [], said.why ?? ''));
        return drawn;
    };

    // "that bar can be pressed and then you see all your namespace logins"
    const loginsBar = (logins: ClaudeLogin[]): Node[] => {
        if (!logins.length) return [];
        const el = make('div', 'logins');
        const bar = button('set', 'logins', open.logins === 'logins', () => flip('logins', 'logins'));
        bar.append(make('span', '', 'Namespace logins'));
        el.append(bar, fold('logins', open.logins === 'logins', logins.map(one => rowOf(loginRow(one), 0))));
        return [el];
    };

    // "garden would need to be tapped itself and expand and show the login option there, and who's login it is."
    const loginRow = (one: ClaudeLogin): Row => {
        const key = `login ${one.namespace}`;
        const ends = Date.parse(one.ends ?? '');
        const stamp = Number.isNaN(ends) ? { className: '', says: '' }
            : ends <= now() ? { className: 'expired', says: 'Expired since:' }
            : one.act ? { className: 'expiring', says: 'Expiring soon:' }
            : { className: 'valid', says: 'Valid until:' };
        return {
            key, name: one.namespace, hours: [], number: Number.isNaN(ends) ? '' : dayOf(ends), tone: '', stamp,
            inside: () => {
                const inside: Node[] = [];
                if (one.why) inside.push(line(one.why));
                // "i want the mail address to be in r1, r2, r3 and the button in r4"
                // "i want to see the name of the user and its email"
                const who = make('div', 'who'), whose = make('div', '');
                for (const said of [one.by, one.mail]) if (said) whose.append(make('span', '', said));
                who.append(whose,
                    press('d', 'Log in', `Log ${one.namespace} in to Claude`, key, async () => { began.set(key, await presses.logIn(one.namespace)); }));
                inside.push(who);
                const url = began.get(key);
                if (url) inside.push(finishes(key, one.namespace, url));
                return inside;
            },
        };
    };

    // 「[Opus 5.6] A login begun: the way to Claude, and the code shown there handed back. One that failed is begun again.」
    const finishes = (key: string, namespace: string, url: string): HTMLElement => {
        const way = make('a', '', 'Log in at Claude');
        way.href = url;
        way.target = '_blank';
        way.rel = 'noopener noreferrer';
        const input = make('input', '');
        const id = `code ${key}`;
        input.dataset.focus = id;
        input.placeholder = 'code';
        input.setAttribute('aria-label', 'The code shown there');
        input.value = typing.get(id) ?? '';
        input.addEventListener('input', () => typing.set(id, input.value));
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') input.blur();
            if (e.key !== 'Escape') e.stopPropagation();
        });
        input.addEventListener('blur', () => {
            const code = (typing.get(id) ?? '').trim();
            typing.delete(id);
            if (code) carry(key, () => presses.code(namespace, code).finally(() => began.delete(key)));
        });
        const field = make('label', 'value'), el = make('div', 'set');
        field.append(input);
        el.append(way, field);
        return el;
    };

    const claudeCode = (): Node[] => {
        const drawn: Node[] = [make('h2', '', 'Claude Code')];
        const claude = read?.claude;
        if (!claude) return drawn;
        for (const said of [claude.why, claude.logins_why]) if (said) drawn.push(line(said));
        const logins = loginsBar(claude.logins ?? []);
        const week = claude.windows[0];
        if (!week) {
            if (!claude.why) drawn.push(line('Claude Code said nothing of its week in the last two days.'));
            if (logins.length) {
                const el = make('section', 'source');
                el.append(...logins);
                drawn.push(el);
            }
            return drawn;
        }
        const [rate, left, wasted] = wouldHaveLeft(week.used, week.per_day, week.until, now());
        const said = source('claude', [
            'Week', rate, `${Math.round(week.used)}/100%`, left,
        ], claude.windows.map(one => ({
            key: `claude ${one.name}`, name: one.name, hours: one.hours, number: againstBefore(one.per_day, one.baseline), tone: '' as const,
            week: weekLine(one.used, 100, one.per_day, one.until, now(), CASHED_IN),
        })), [], '', logins);
        said.querySelector('.name')!.classList.toggle('wasted', wasted);
        drawn.push(said);
        return drawn;
    };

    // 「[Fable 5.2] Drawn again only when what it shows changed, and not from under a fold that moves or a number typed.」
    let drawn = '';
    let later: ReturnType<typeof setTimeout> | undefined;
    const draw = () => {
        clearTimeout(later);
        const active = (body.getRootNode() as Document | ShadowRoot).activeElement as HTMLElement | null;
        const inside = active && body.contains(active) ? active : null;
        const wait = movingUntil - performance.now();
        if (wait > 0 || (inside?.tagName === 'INPUT' && typing.size > 0)) {
            later = setTimeout(draw, Math.max(wait, 400));
            return;
        }
        const shown = JSON.stringify([read, sentry, rows.map(row => [row.key, row.today, row.count]), unread, [...busy], [...refused], [...began], open.row, scrollTo, Math.floor(now() / HOUR)]);
        if (shown === drawn) return;
        drawn = shown;
        const focused = inside?.dataset.focus ?? inside?.dataset.opens;
        const scrolled = scroller.scrollTop;
        const graphs = () => new Map([...body.querySelectorAll<HTMLElement>('.graph')].map(el => [el.closest<HTMLElement>('.row')?.dataset.row ?? '', el]));
        const looks = (el: HTMLElement) => [getComputedStyle(el, '::before').backgroundColor, getComputedStyle(el, '::after').opacity] as const;
        const before = new Map([...graphs()].map(([key, el]) => [key, looks(el)]));
        body.replaceChildren(...gitHub(), ...ofSentry(), ...claudeCode());
        scroller.scrollTop = scrolled;
        // 「[Fable 5.2] Red, yellow and grey pass into each other behind a row's sparkline: the same row, said otherwise.」
        for (const [key, el] of graphs()) {
            const was = before.get(key);
            if (!was || !moves(el)) continue;
            const is = looks(el);
            if (was[0] !== is[0]) el.animate({ backgroundColor: [was[0], is[0]] }, { duration: 520, easing: 'ease-out', pseudoElement: '::before' });
            if (was[1] !== is[1]) el.animate({ opacity: [was[1], is[1]] }, { duration: 520, easing: 'ease-out', pseudoElement: '::after' });
        }
        if (focused) {
            [...body.querySelectorAll<HTMLElement>('button, input')].find(el => (el.dataset.focus ?? el.dataset.opens) === focused)?.focus({ preventScroll: true });
        }
        // 「[Fable 5.2] Put away, there is nowhere to go to yet: it is done once this stands in its window.」
        if (scrollTo && !body.isConnected) drawn = '';
        else if (scrollTo) {
            const row = [...body.querySelectorAll<HTMLElement>('.row')].find(el => el.dataset.row === scrollTo);
            if (row) {
                scrollTo = '';
                // 「[Fable 5.2] One behind its organization's name is there once that is open.」
                const around = row.parentElement?.closest<HTMLElement>('.fold')?.dataset.fold;
                if (around && open.all !== around) flip('all', around);
                row.scrollIntoView?.({ block: 'nearest' });
            }
        }
    };

    draw();
    return {
        usage: (said) => { read = said; unread.usage = ''; draw(); },
        sentry: (said) => { sentry = said; unread.sentry = ''; draw(); },
        errors: (said) => { rows = said; unread.errors = ''; draw(); },
        unread: (what, said) => { unread[what] = said; draw(); },
        open: (link) => { if (link.repo) { open.row = link.repo; scrollTo = link.repo; drawn = ''; draw(); } },
    };
}

// 「[Fable 5.2] As often as the Sacred Error element asks the node for its errors.」
const ASK_EVERY_MS = 5000;

/** 「[Fable 5.2] Exported for tests: asks one thing at a time, and not again while it is still being answered. What was」
 *  「[Fable 5.2] asked before a press says how it stood before it: it is not shown, and asked again.」 */
export function asksInTurn() {
    const asking = new Set<string>();
    const presses = new Map<string, number>();
    const ask = <T>(what: string, get: () => Promise<T>, took: (said: T) => void, failed: (err: unknown) => void): void => {
        if (asking.has(what)) return;
        asking.add(what);
        const before = presses.get(what);
        const stands = () => presses.get(what) === before;
        get().then((said) => { if (stands()) took(said); }).catch((err: unknown) => { if (stands()) failed(err); })
            .finally(() => { asking.delete(what); if (!stands()) ask(what, get, took, failed); });
    };
    return { ask, pressed: (what: string) => { presses.set(what, (presses.get(what) ?? 0) + 1); } };
}

// 「[Fable 5.2] One Usage element, so one follower of the node.」
let following: ReturnType<typeof setInterval> | null = null;

function followNode(body: HTMLElement, drawn: UsageDrawn, turns: ReturnType<typeof asksInTurn>): () => void {
    // 「[Fable 5.2] Each is asked on its own: Sentry answers last.」
    const ask = <T>(what: 'usage' | 'sentry' | 'errors', path: string, took: (said: T) => void) =>
        turns.ask(what, () => apiJson<T>(path), took, (err) => {
            log.warn(SEG.UI, `[Usage] the node did not say ${path}`, err);
            drawn.unread(what, err instanceof Error ? err.message : String(err));
        });
    const all = () => {
        ask<UsageRead>('usage', '/api/usage', said => drawn.usage(said));
        ask<SentryUsage>('sentry', '/api/usage/sentry', said => drawn.sentry(said));
        ask<{ errors: Kept[] }>('errors', '/api/errors', said => drawn.errors(said.errors));
    };
    if (following !== null) clearInterval(following);
    all();
    following = setInterval(() => { if (body.isConnected && !document.hidden) all(); }, ASK_EVERY_MS);
    return all;
}

// 「[Fable 5.2] Who this is for: whoever reaches these (audience.ts).」
export const needs = ['/api/usage', '/api/usage/sentry', '/api/usage/repo', '/api/usage/limit', '/api/sentry/raise', '/api/sentry/project', '/api/errors'] as const;

/** 「[Fable 5.2] A link that opens this element, and the repository it names, if one.」 */
export interface UsageLink { repo?: string }

export function usageLinkIn(urls: string[]): UsageLink | null {
    for (const url of urls) {
        const plain = url.split('?')[0] ?? '';
        if (plain === SENTRY_DAY_LINK || plain.startsWith(`${SENTRY_DAY_LINK}/`)) return {};
        if (plain === USAGE_LINK || plain === `${USAGE_LINK}/`) return {};
        if (!plain.startsWith(`${USAGE_LINK}/`)) continue;
        try {
            return { repo: decodeURIComponent(plain.slice(USAGE_LINK.length + 1)) };
        } catch (err) {
            log.warn(SEG.UI, `[Usage] a link names no repository that reads: ${plain}`, err);
        }
    }
    return null;
}

// 「[Fable 5.2] What a link said before the element was drawn, and the one that is drawn.」
let linked: UsageLink | null = null;
let standing: UsageDrawn | null = null;

// "just make teranos/elements claude artifacts as valid ui"
// 「[Fable 5.2] The approved screen's styles, in a root of their own: no style of the page reaches in, and the」
// 「[Fable 5.2] window's fitting (@teranos/elements fit.ts) moves nothing in here.」
/** Exported for the page the screen is shown in: the body drawUsage draws into. */
export function usageIn(host: HTMLElement): HTMLElement {
    const root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = approved + live;
    const body = document.createElement('div');
    body.className = 'usage';
    root.append(style, body);
    return body;
}

// 「[Fable 5.2] The padding the package writes on the area it puts an element in (render.ts) goes as soon as this stands」
// 「[Fable 5.2] in one, before it is painted: an approved screen brings its own.」
function toTheEdge(host: HTMLElement): void {
    if (typeof ResizeObserver === 'undefined') return;
    const placed = new ResizeObserver(() => {
        const area = host.parentElement;
        if (!area?.classList.contains('content-area')) return;
        area.style.padding = '0';
        placed.disconnect();
    });
    placed.observe(host);
}

export function createUsageElement(): Element {
    return {
        id: ELEMENT_ID,
        title: 'Usage',
        symbol: Usage,
        color: '#000000',
        renderContent: () => {
            const host = document.createElement('div');
            host.className = 'usage-host';
            declareScroller(host);
            toTheEdge(host);
            const body = usageIn(host);
            let ask = () => {};
            const post = <T>(path: string, said: unknown) =>
                apiJson<T>(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(said) });
            let claude: ClaudeUsage = { windows: [] };
            const turns = asksInTurn();
            let last = 0;
            // 「[Fable 5.2] A press on GitHub is answered with how it stands now, so it is drawn without asking again;」
            // 「[Fable 5.2] where another was pressed since, it is asked how both stand.」
            const gitHub = async (path: string, said: unknown) => {
                const mine = ++last;
                const github = await post<GitHubUsage>(path, said);
                turns.pressed('usage');
                if (mine === last) drawn.usage({ github, claude }); else ask();
            };
            const onSentry = async (path: string, said: unknown) => { await post(path, said); turns.pressed('sentry'); ask(); };
            const drawn = drawUsage(body, {
                give: repo => gitHub('/api/usage/repo', { repo, give: true }),
                pause: (repo, paused) => gitHub('/api/usage/repo', { repo, paused }),
                own: (repo, each) => gitHub('/api/usage/repo', { repo, each }),
                each: each => gitHub('/api/usage/limit', { each }),
                max: (owner, max) => gitHub('/api/usage/limit', { owner, max }),
                raise: project => onSentry('/api/sentry/raise', { project }),
                say: (project, said) => onSentry('/api/sentry/project', { project, ...said }),
                logIn: async (namespace) => {
                    const { url } = await post<{ url?: string }>(loginOf(namespace), {});
                    if (!url) throw new Error(`the node began the login of ${namespace} and gave nowhere to log in`);
                    return url;
                },
                code: async (namespace, code) => { await post(loginOf(namespace), { code }); turns.pressed('usage'); ask(); },
            }, Date.now, host);
            ask = followNode(host, { ...drawn, usage: (said) => { claude = said.claude; drawn.usage(said); } }, turns);
            standing = drawn;
            if (linked) { drawn.open(linked); linked = null; }
            return host;
        },
    };
}

/** Opens the Usage element, on what a link names. */
export function openUsageElement(link: UsageLink = {}): void {
    if (!standing) linked = link;
    openElement(ELEMENT_ID);
    if (!linked) standing?.open(link);
}
