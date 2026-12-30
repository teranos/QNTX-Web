/**
 * 「[Fable 5.2] Usage element — what GitHub bills each repository against its ceiling a week, what Sentry took, and」
 * 「[Fable 5.2] what Claude Code says of its week. The three are never added together.」
 * 「[Opus 5.6] Nor is what a cloud costs a month.」
 */

// "did i mention like a ceiling per repo that is there by default? like 3.00 per week ?"
// "the scenario is: we hit one of those ceilings, it becoems a live activity, i open the element we work on now, the ceiling hit item is clear because only it will have visual language that indicates its hit, so its redder."
// "when you open it it comes a more orangeish red with diagonal lines, and when you press pause, it stays yellow until its limit reset."
// "and when i press +0.50, that project limit for that week becomes 3.50, and it becomes the normal operational color and when it's ceiling hit's again, the story starts over"
// "so i have good control over where i allocate spend to, given a week."

import type { Element } from '@teranos/elements';
import { phoneFrom, usageLine, type Phone, type PhoneRow, type PhoneStamp } from '@teranos/elements/phone';
import type { SacredError } from 'sacred-error';
import { openElement } from './sidebar.ts';
import { apiJson } from './client/http';
import { log, SEG } from './logger';
import { Usage } from './sym';
import { chainOf } from './components/sacred';
import type { Kept } from './sacred-error-element';

export const ELEMENT_ID = 'usage-element';

// 「[Fable 5.2] The links that open here: the island's of today, <scheme>://sentry-day (QNTX server/phones_sentry.go」
// 「[Fable 5.2] sentryDayLink), and qntx://usage, with owner/name after it for one repository.」
const SENTRY_DAY_LINK = 'qntx://sentry-day';
const USAGE_LINK = 'qntx://usage';

// 「[Fable 5.2] How many errors a project shows, the most fired today first, and how many its "show more" does.」
const MB = 1_000_000;
const ERRORS_FIRST = 5;
const ERRORS_SHOWN = 25;

const MINUTE = 60_000;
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

// "to me it seems like we can have the exact same thing for Azure and AWS"
export type CloudName = 'AWS' | 'Azure' | 'Google';

/** 「[Opus 5.6] One way over the net, in bytes: since the UTC day began, and in each of the last hours.」 */
export interface NetWay { today: number; hours: number[] }

/**
 * "i expect to see two more rows, Net In, Net Out"
 *
 * 「[Opus 5.6] What goes over the net of a project (QNTX server/usage/net.go Net). Each network has what is OK a day to go」
 * 「[Opus 5.6] out: cap, and per_day with what today was raised by. In has no limit. A node from before says no networks.」
 */
export interface NetUsage { in: NetWay; out: NetWay; networks?: NetworkUsage[]; raised_by: number; why?: string }
export interface NetworkUsage extends NetWay { name: string; cap: number; per_day: number; full: boolean }

const PERS = ['day', 'week', 'month'] as const;
export type Per = typeof PERS[number];

/**
 * "max rate: X day | Y week | Z month"
 *
 * 「[Opus 5.6] The most a project may cost a day, a week and a month, three limits of their own, 0 for none; what each took」
 * 「[Opus 5.6] so far; and which was pressed last.」
 */
export interface Rate { of: Record<Per, number>; took: Record<Per, number>; last: Per }

/** "what is google costing me per month, and the limit i set on it." */
export interface CloudUsage {
    /** 「[Opus 5.6] Who is billed, by its name there.」 */
    name: string;
    cost: number;
    limit: number;
    per_day: number;
    until: string;
    currency: string;
    /** 「[Opus 5.6] Each project or account there whose cost is known, against its own limit.」 */
    /** 「[Opus 5.6] cost_unknown is one whose cost is reported nowhere, there for its net.」 */
    projects: { name: string; cost: number; limit: number; per_day: number; cost_unknown?: boolean; net?: NetUsage; rate?: Rate }[];
    /** 「[Opus 5.6] That of who is billed. A node that says none is asked its max a month as before.」 */
    rate?: Rate;
    why?: string;
    /** 「[Fable 5.2] What a cloud gave to spend before it bills anybody: how much, what is left of it, and when it ends.」 */
    /** 「[Opus 5.6] per_day is what of a day it paid. A node that does not say it says all of the day outside it.」 */
    credit?: { of: number; left: number; ends: string; per_day?: number };
    // "Free services until 27 Dec  NN $"
    // "NN being the amount we got for free in total out of this"
    // "and tapping it, shows you what services and how much each"
    /** 「[Fable 5.2] Each at the price the cloud lists for the same when paid; until is the last day it has said.」 */
    free?: { worth: number; until: string; services: { name: string; worth: number }[] };
}

// "and i wish Cloudflare has a usage section in QNTX Usage, becaseu this isnt working for me"
/**
 * 「[Opus 5.6] One limit of Cloudflare's free plan, as the node says it (QNTX server/usage/cloudflare.go): took is what the」
 * 「[Opus 5.6] account took since the UTC day began, rate what a whole day takes as the last hour went. One without a rate」
 * 「[Opus 5.6] is a total, and no day.」
 */
export interface CloudflareLimit {
    name: string;
    took: number;
    of: number;
    unit?: string;
    rate?: number;
    /** 「[Opus 5.6] What Cloudflare says it does once the limit is reached.」 */
    then?: string;
}

// "i would want to know per object"
/** 「[Opus 5.6] One Durable Object: what it took of each limit, what a usual day of it takes, and its last day where that is not today.」 */
export interface CloudflareObject {
    name: string;
    last?: string;
    limits: { name: string; took: number; rate?: number; before?: number; hours?: number[] }[];
}

/** 「[Opus 5.6] down is each Worker whose every request failed in the last minutes, and since when.」 */
export interface CloudflareUsage { name: string; until: string; limits: CloudflareLimit[]; objects: CloudflareObject[]; down?: { worker: string; since: string }[]; why?: string }

export interface UsageRead {
    github: GitHubUsage;
    claude: ClaudeUsage;
    clouds?: Partial<Record<CloudName, CloudUsage>>;
    cloudflare?: CloudflareUsage;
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
    /** 「[Opus 5.6] ROOT's limit of a month at a cloud, in the currency it bills in.」 */
    cloud(name: CloudName, amount: number): Promise<void>;
    /** 「[Opus 5.6] The most a project at a cloud may cost, in dollars; no project is who is billed there.」 */
    rate(cloud: CloudName, project: string, per: Per, amount: number): Promise<void>;
    /** "and be able to increase what i think is ok daily to be increased" */
    net(project: string, network: string, said: { more: true } | { per_day: number }): Promise<void>;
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
const money = (n: number, currency: string) => n.toLocaleString('en-GB', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' });
const total = (hours: number[]) => hours.reduce((a, b) => a + b, 0);

// "Could be tomorrow, tonight, in two weeks"
// 「[Fable 5.2] fine: under an hour it says minutes, which a limit that begins again each day needs.」
function span(ms: number, fine = false): string {
    const [n, unit] = ms >= DAY ? [Math.floor(ms / DAY), 'day'] : ms >= HOUR || !fine ? [Math.max(Math.floor(ms / HOUR), 0), 'hour'] : [Math.max(Math.floor(ms / MINUTE), 0), 'minute'];
    return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

/** 「[Fable 5.2] How long what is left lasts at this rate, against when it is whole again.」 */
export function lasts(used: number, most: number, perDay: number, until: string, now: number, fine = false): string {
    const whole = Date.parse(until);
    if (Number.isNaN(whole)) return '';
    if (used >= most) return `back in ${span(whole - now, fine)}`;
    const left = perDay > 0 ? (most - used) / perDay * DAY : Infinity;
    // "if it lasts, its not news, if it would not last, that would be mentionworty"
    return now + left < whole ? `${span(left, fine)} left` : '';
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

// "and baseline, +4% so no more /d but simply + or - N%"
/** 「[Opus 5.6] The last day against a day of the weeks before; nothing where the node knows none of them.」 */
export function againstBefore(perDay: number, baseline: number | undefined): string {
    if (baseline === undefined) return '';
    const off = Math.round(perDay - baseline);
    return `${off < 0 ? '-' : '+'}${Math.abs(off)}%`;
}

/** 「[Opus 5.6] An amount in the unit Cloudflare counts it in, whole.」 */
const count = (n: number, unit?: string) => `${Math.round(n).toLocaleString('en')}${unit ? ` ${unit}` : ''}`;
const percent = (took: number, of: number) => took > 0 && took < of / 100 ? '<1%' : `${Math.floor(took / of * 100)}%`;
const timeOf = (at: string) => new Date(at).toISOString().slice(11, 16);
const shareOf = (one: { took: number; rate?: number }, of: number) => Math.max(one.took, one.rate ?? 0) / of;

/** 「[Opus 5.6] When a limit is back, how long it lasts, or that a whole day at this rate is more than it; nothing where it lasts.」 */
export function runsOut(one: CloudflareLimit, until: string, now: number): string {
    if (one.rate === undefined) return one.took >= one.of ? 'used up' : '';
    // "at current rate / 3% left after reset"
    return lasts(one.took, one.of, one.rate, until, now, true) || (one.rate > one.of ? `${Math.round(one.rate / one.of * 100)}% a day` : '');
}

/** 「[Opus 5.6] The day a login ends.」 */
const dayOf = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** 「[Opus 5.6] Where a namespace's agent is logged in to Claude: agents login.」 */
const loginOf = (namespace: string) => `/api/agents/${encodeURIComponent(namespace)}/login`;

/** 「[Opus 5.6] When something begins again, as a line is drawn by it: Unix seconds.」 */
const seconds = (at: string) => Date.parse(at) / 1000;

/** 「[Opus 5.6] When this day, week or month is over, in Unix seconds: a week begins on Monday.」 */
function endOf(per: Per, now: number): number {
    const at = new Date(now), [year, month, day] = [at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()];
    return (per === 'day' ? Date.UTC(year, month, day + 1) : per === 'week' ? Date.UTC(year, month, day + 7 - (at.getUTCDay() + 6) % 7) : Date.UTC(year, month + 1, 1)) / 1000;
}

// 「[Opus 5.6] A quiet second after the last press, and it is said to the node.」
const QUIET_MS = 1000;

// "when you tap either of them the other get displaced."
// 「[Opus 5.6] Four quarters; the one opened takes three, a third of them each for less, itself, and more.」
const RATE_LOOK = `
.source:has(> .row[data-row^="cloudflare "]) > .name > span:first-child{white-space:nowrap}
.rate{font-size:var(--text-xs);overflow:hidden;grid-template-columns:1fr 1fr 1fr 1fr;transition:grid-template-columns .32s cubic-bezier(.3,.7,.2,1)}
.rate[data-open=day]{grid-template-columns:1fr 3fr 0fr 0fr}
.rate[data-open=week]{grid-template-columns:1fr 0fr 3fr 0fr}
.rate[data-open=month]{grid-template-columns:1fr 0fr 0fr 3fr}
.rate button{height:100%;display:flex;align-items:center;justify-content:center;white-space:pre;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.rate > button{color:var(--soft)}
.rate > .per{overflow:hidden;min-width:0;justify-content:stretch;color:var(--soft);border-left:.5px solid var(--edge)}
.rate > .per.last{color:var(--ink)}
.rate > .per[inert]{border-left:0}
.per .says{flex:1 1 auto;min-width:0}
.per .step{flex:none;width:0;opacity:0;overflow:hidden;font-size:var(--text-field);transition:width .32s cubic-bezier(.3,.7,.2,1),opacity .2s}
.per.opened .step{width:calc(100% / 3);opacity:1}
.per.opened .says{font-size:var(--text-md)}
@media (prefers-reduced-motion:reduce){.rate,.per .step{transition:none}}
`;

/** Exported for tests: what is used, drawn into a phone (@teranos/elements/phone). */
export function drawUsage(host: HTMLElement, presses: UsagePresses, now: () => number = Date.now): UsageDrawn {
    let read: UsageRead | null = null;
    let sentry: SentryUsage | null = null;
    let rows: Kept[] = [];
    const unread = { usage: '', sentry: '', errors: '' };
    // 「[Opus 5.6] Where to log in, by the row of a login begun and not finished.」
    const began = new Map<string, string>();

    const repoRow = (one: RepoUsage, github: GitHubUsage): PhoneRow => ({
        key: one.repo, name: one.name, number: dollars(one.billed),
        tone: one.paused ? 'held' : one.hit ? 'hit' : '',
        quiet: total(one.hours) === 0,
        shows: { line: { took: one.billed, of: one.ceiling, perDay: one.per_day, until: seconds(github.until) }, means: 'spent' },
        inside: (phone) => {
            const given = one.ceiling - one.each;
            return [
                phone.limit(`${dollars(one.billed)}/${dollars(one.ceiling)}`, one.hit || one.paused ? `back in ${span(Date.parse(github.until) - now())}` : 'this week'),
                ...(one.not_done ? [phone.said(one.not_done)] : []),
                ...(one.jobs.length ? [phone.list(one.repo, one.jobs.map(job => ({
                    key: job.name, title: job.name, number: dollars(job.billed),
                    whole: job.runs === 1 ? `1 job, ${job.longest} minutes` : `${job.runs} jobs, up to ${job.longest} minutes each`,
                })))] : []),
                phone.levers({
                    more: { key: one.repo, says: `+${dollars(github.gives)}`, label: `${dollars(github.gives)} more this week for ${one.name}`, does: () => presses.give(one.repo) },
                    own: {
                        key: one.repo, stands: one.each.toFixed(2), after: given > 0 ? ` +${given.toFixed(2)}/week` : '/week', label: `${one.name} a week in dollars`,
                        does: n => presses.own(one.repo, n),
                    },
                    // "i want the pause to be there as well"
                    stop: {
                        key: one.repo, says: one.paused ? 'Resume' : 'Pause', label: one.paused ? `Let ${one.name} run again` : `Pause ${one.name} until Monday`,
                        does: () => presses.pause(one.repo, !one.paused),
                    },
                }),
            ];
        },
    });

    const gitHub = (phone: Phone): Node[] => {
        const drawn: Node[] = [phone.heading('GitHub')];
        const github = read?.github;
        if (unread.usage) drawn.push(phone.said(unread.usage));
        if (!github) return drawn;
        if (github.why) drawn.push(phone.said(github.why));
        const bills = github.owners.filter(owner => owner.billed > 0 || owner.repos.some(one => one.hit));
        for (const owner of bills) {
            const { name, max } = owner;
            drawn.push(phone.source({
                key: name,
                says: [
                    name, `${dollars(owner.per_day)} per day`,
                    max === null ? dollars(owner.billed) : `${dollars(owner.billed)}/${dollars(max)}`,
                    max === null ? '' : lasts(owner.billed, max, owner.per_day, owner.until, now()),
                ],
                said: owner.why,
                sets: [
                    // "The $20.00 is shown, but you can't change it there. lame"
                    ...(max === null ? [] : phone.asks({
                        key: `max ${name}`, says: 'Max a month, $', stands: max.toFixed(2), label: 'Max a month in dollars', does: n => presses.max(name, n),
                    })),
                    ...phone.asks({ key: 'each', says: 'Each repo a week, $', stands: github.each.toFixed(2), label: 'Each repo a week in dollars', does: n => presses.each(n) }),
                ],
                rows: owner.repos.map(one => repoRow(one, github)),
            }));
        }
        // 「[Opus 5.6] Who is billed nothing is behind a faint show more; a press on one says its gross.」
        const free = github.owners.filter(owner => !bills.includes(owner));
        if (free.length) {
            drawn.push(...phone.more(free.map(owner => phone.short({
                key: owner.name, name: owner.name, number: owner.why ? '' : dollars(owner.billed),
                inside: [owner.why ? phone.said(owner.why) : phone.set('gross', dollars(owner.gross))],
            }))));
        }
        return drawn;
    };

    // 「[Opus 5.6] In is only said. A network is red once it hit what is OK a day, Out with it, and is raised there.」
    const netRows = (project: string, { in: into, out, networks = [], raised_by, why }: NetUsage): PhoneRow[] => {
        const mb = (bytes: number) => Math.round(bytes / MB).toLocaleString('en');
        // 「[Opus 5.6] What was not read is said as no amount, never as none.」
        const took = ({ today }: NetWay) => why && today === 0 ? '' : mb(today);
        const way = (key: string, name: string, one: NetWay): Omit<PhoneRow, 'inside'> =>
            ({ key: `net ${project} ${key}`, name, shows: { hours: one.hours }, number: took(one) && `${took(one)} MB` });
        // "on net out, on the fanout, you would see the different networds so you know immediatly which one is expending"
        const network = (one: NetworkUsage): PhoneRow => {
            const row = way(`Net Out ${one.name}`, one.name, one), { key } = row, raised = one.per_day - one.cap;
            return {
                ...row, tone: one.full ? 'hit' : '',
                inside: phone => [
                    phone.limit(`${took(one)}/${mb(one.per_day)} MB`, 'today'),
                    phone.levers({
                        more: { key, says: `+${mb(raised_by)} MB`, label: `${mb(raised_by)} MB more today for network ${one.name} of ${project}`, does: () => presses.net(project, one.name, { more: true }) },
                        own: {
                            key, stands: String(Math.round(one.cap / MB)), after: raised > 0 ? ` +${mb(raised)} MB/day` : ' MB/day', label: `Network ${one.name} of ${project}, MB a day`,
                            does: n => presses.net(project, one.name, { per_day: Math.round(n * MB) }),
                        },
                    }),
                ],
            };
        };
        return [
            { ...way('Net In', 'Net In', into), inside: phone => [phone.limit(took(into) && `${took(into)} MB`, 'today')] },
            {
                ...way('Net Out', 'Net Out', out), tone: networks.some(one => one.full) ? 'hit' : '',
                inside: phone => networks.length ? phone.rows(networks.map(network)) : [phone.limit(took(out) && `${took(out)} MB`, 'today')],
            },
        ];
    };

    /** 「[Opus 5.6] What was done at each max rate and the node does not say yet: the one open, the one last pressed, what was pressed.」 */
    interface Pressed { open?: Per; last?: Per; to: Partial<Record<Per, number>>; quiet: Partial<Record<Per, ReturnType<typeof setTimeout>>>; why: string }
    const pressedAt = new Map<string, Pressed>();
    const rateKey = (cloud: CloudName, project: string) => `${cloud} ${project}`;
    const pressedOf = (key: string): Pressed => {
        const at = pressedAt.get(key) ?? { to: {}, quiet: {}, why: '' };
        pressedAt.set(key, at);
        return at;
    };
    const rateLine = (key: string, rate: Rate, perDay: number) => {
        const { last: per = rate.last, to } = pressedOf(key);
        return { took: rate.took[per], of: to[per] ?? rate.of[per], perDay, until: endOf(per, now()) };
    };

    const maxRate = (cloud: CloudName, project: string, name: string, rate: Rate, perDay: number): Node[] => {
        const key = rateKey(cloud, project), at = pressedOf(key);
        const el = document.createElement('div');
        el.className = 'four rate';
        const button = (className: string, label: string, does: () => void) => {
            const one = document.createElement('button');
            one.type = 'button'; one.className = className; one.dataset.focus = `rate ${key} ${label}`;
            one.setAttribute('aria-label', label);
            one.addEventListener('click', does);
            return one;
        };
        const amount = (per: Per) => at.to[per] ?? rate.of[per];
        const reads = (per: Per) => {
            const n = amount(per);
            return `$${n === 0 ? '\u2013' : Number.isInteger(n) ? n : n.toFixed(2)} ${per}`;
        };
        const apply = async (per: Per) => {
            const to = at.to[per];
            if (to === undefined) return;
            try {
                if (to !== rate.of[per]) await presses.rate(cloud, project, per, to);
                // 「[Opus 5.6] It stands so from here on: what the node says next says the same.」
                const stands = project ? read?.clouds?.[cloud]?.projects.find(one => one.name === project)?.rate : read?.clouds?.[cloud]?.rate;
                if (stands) { stands.of[per] = to; stands.last = per; }
            } catch (err) {
                log.warn(SEG.UI, `[Usage] the max a ${per} of ${name} was not set`, err);
                at.why = err instanceof Error ? err.message : String(err);
            }
            // 「[Opus 5.6] Pressed again meanwhile, that press is still to be said.」
            if (at.to[per] === to) delete at.to[per];
            phone.draw();
        };
        // "the - or + press affects with a 1s debounce, so two quick + + applies once"
        const step = (per: Per, by: 1 | -1) => {
            at.to[per] = Math.max(0, Math.round((amount(per) + by) * 100) / 100);
            at.last = per;
            at.why = '';
            clearTimeout(at.quiet[per]);
            at.quiet[per] = setTimeout(() => void apply(per), QUIET_MS);
            tell();
        };
        const out = button('', `Max rate of ${name}`, () => { delete at.open; tell(); });
        out.textContent = 'max rate:';
        const parts = PERS.map((per) => {
            const part = document.createElement('div');
            const less = button('step', `$1 less a ${per} for ${name}`, () => step(per, -1)), more = button('step', `$1 more a ${per} for ${name}`, () => step(per, 1));
            less.textContent = '\u2212';
            more.textContent = '+';
            const says = button('says', `Max a ${per}`, () => { if (at.open === per) delete at.open; else at.open = at.last = per; tell(); });
            part.append(less, says, more);
            return { per, part, less, says, more };
        });
        const tell = () => {
            el.dataset.open = at.open ?? '';
            for (const { per, part, less, says, more } of parts) {
                const opened = at.open === per;
                part.className = `per${opened ? ' opened' : ''}${per === (at.last ?? rate.last) ? ' last' : ''}`;
                part.inert = at.open !== undefined && !opened;
                less.inert = more.inert = !opened;
                says.textContent = reads(per);
                says.setAttribute('aria-label', `Max a ${per} of ${name}, ${reads(per)}`);
            }
            // "so changing the value should show you the usage line update as you adjust it."
            const line = el.closest('.row')?.querySelector<HTMLElement>('.head .week');
            line?.style.setProperty('--line', usageLine(rateLine(key, rate, perDay), 'spent', now() / 1000));
        };
        el.append(out, ...parts.map(one => one.part));
        tell();
        return at.why ? [el, phone.said(at.why)] : [el];
    };

    // "what you have now doesnt cohere with how we do it for GitHub"
    // 「[Opus 5.6] Who is billed there as an organization is: a card once it is billed, one line until then.」
    const atCloud = (phone: Phone, cloud: CloudName, { name, cost, limit, per_day, until, currency, projects, why, rate, credit, free }: CloudUsage): Node[] => {
        const key = `cloud ${cloud}`;
        const says = (n: number) => money(n, currency);
        const drawn: Node[] = [phone.heading(cloud)];
        if (why) drawn.push(phone.said(why));
        if (!currency) return drawn;
        const sets = rate ? maxRate(cloud, '', name, rate, per_day) : phone.asks({
            key: `max ${key}`, says: `Max a month, ${says(0).slice(0, 1)}`, stands: limit.toFixed(2), label: `Max a month at ${cloud}`, does: n => presses.cloud(cloud, n),
        });
        // 「[Fable 5.2] A credit is what is counted there until it is used up: what was spent of it, and each group against the whole of it.」
        if (credit) {
            const spent = Math.max(0, credit.of - credit.left);
            const paid = credit.per_day ?? per_day;
            const runsOut = credit.left <= 0 ? 'used up' : lasts(spent, credit.of, paid, credit.ends, now());
            drawn.push(phone.source({
                key,
                says: [name, `${says(paid)} per day`, `${says(spent)}/${says(credit.of)}`, runsOut],
                said: runsOut ? `${cloud} stops what runs there when the credit is used up.` : '',
                sets: [
                    phone.set('Credit left', says(credit.left)),
                    phone.set('Credit ends', dayOf(Date.parse(credit.ends))),
                    // "free Services until 27 Dec NN$"
                    // "was supposed to be the subrow of the Azure one"
                    // 「[Fable 5.2] It stands where my own line stood, whose words were complained of and not its place.」
                    ...(free ? phone.rows([{
                        key: `free ${key}`, name: `Free services until ${dayOf(Date.parse(free.until))}`, number: says(free.worth),
                        shows: { stamp: '', tone: '' },
                        inside: phone => free.services.map(one => phone.set(one.name, says(one.worth))),
                    }]) : []),
                    ...sets,
                ],
                rows: projects.map((one): PhoneRow => ({
                    key: `${key} ${one.name}`, name: one.name, number: says(one.cost), quiet: one.cost === 0,
                    shows: { line: { took: one.cost, of: credit.of, perDay: one.per_day, until: seconds(credit.ends) }, means: 'spent' },
                })),
            }));
            return drawn;
        }
        if (!(cost > 0) && !projects.some(one => one.net || one.rate)) return [...drawn, phone.short({ key, name, number: why ? '' : says(cost), inside: sets })];
        drawn.push(phone.source({
            key,
            // 「[Opus 5.6] A month Google has not reported yet has no amount, here as on one line.」
            says: why && !(cost > 0) ? [name, '', '', ''] : [name, `${says(per_day)} per day`, limit ? `${says(cost)}/${says(limit)}` : says(cost), limit ? lasts(cost, limit, per_day, until, now()) : ''],
            sets,
            // "the usage line, the red/orange/green one, that is an easy fit no ?"
            rows: projects.map((one): PhoneRow => ({
                key: `${key} ${one.name}`, name: one.name, number: one.cost_unknown ? '' : says(one.cost), quiet: one.cost === 0 && !one.net && !one.rate,
                shows: one.rate ? { line: rateLine(rateKey(cloud, one.name), one.rate, one.per_day), means: 'spent' } : one.cost_unknown ? { stamp: '', tone: '' } : { line: { took: one.cost, of: one.limit, perDay: one.per_day, until: seconds(until) }, means: 'spent' },
                // "when i tap qntx-506807"
                ...(one.rate || one.net ? {
                    inside: phone => [
                        ...(one.rate ? maxRate(cloud, one.name, one.name, one.rate, one.per_day) : []),
                        ...(one.net?.why ? [phone.said(one.net.why)] : []),
                        ...(one.net ? phone.rows(netRows(one.name, one.net)) : []),
                    ],
                } : {}),
            })),
        }));
        return drawn;
    };

    // "the cloudflare one needs to follow the existing idea"
    // "i wanted row per object, not card, i wanted the specifics in the drill down"
    // "make it make sense"
    // 「[Fable 5.2] The top line is the account, by the name Cloudflare gives it. It names a limit only where that one will not last.」
    // 「[Fable 5.2] A row is as far along as the limit its object is furthest in; what it took of each is behind the row.」
    const atCloudflare = (phone: Phone, { name, until, limits, objects, down, why }: CloudflareUsage): Node[] => {
        const drawn: Node[] = [phone.heading('Cloudflare')];
        if (why) drawn.push(phone.said(why));
        const first = [...limits].sort((a, b) => shareOf(b, b.of) - shareOf(a, a.of) || a.name.localeCompare(b.name))[0];
        if (!first) return drawn;
        const line = (one: { took: number; rate?: number }, of: number): PhoneRow['shows'] =>
            ({ line: { took: one.took, of, perDay: one.rate ?? 0, until: seconds(until) }, means: 'spent' });
        const limitRow = (object: string, one: CloudflareObject['limits'][number], limit: CloudflareLimit): PhoneRow => {
            const key = `cloudflare ${object} ${one.name}`;
            return {
                key, name: one.name, number: percent(one.took, limit.of), tone: limit.took >= limit.of ? 'hit' : '', shows: line(one, limit.of),
                inside: phone => [
                    phone.limit(`${count(one.took)}/${count(limit.of, limit.unit)}`, one.rate === undefined ? 'in all' : 'today'),
                    ...(one.hours ? phone.rows([{ key: `${key} hours`, name: '24 hours', number: '', shows: { hours: one.hours } }]) : []),
                    ...(one.rate === undefined ? [] : [phone.set('A day at current rate', count(one.rate, limit.unit))]),
                    ...(one.before === undefined ? [] : [phone.set('A usual day', count(one.before, limit.unit))]),
                ],
            };
        };
        const ends = runsOut(first, until, now());
        drawn.push(phone.source({
            key: 'cloudflare',
            says: ends ? [name, first.name, `${count(first.took)}/${count(first.of, first.unit)}`, ends] : [name, '', '', ''],
            said: [
                ...limits.flatMap(one => one.took >= one.of && one.then ? [one.then] : []),
                ...(down ?? []).map(one => `Every request to ${one.worker} has failed since ${timeOf(one.since)} UTC.`),
            ].join(' '),
            rows: objects.map((object): PhoneRow => {
                const took = object.limits.flatMap(one => {
                    const limit = limits.find(({ name }) => name === one.name);
                    return limit ? [{ one, limit }] : [];
                }).sort((a, b) => shareOf(b.one, b.limit.of) - shareOf(a.one, a.limit.of) || a.one.name.localeCompare(b.one.name));
                const most = took[0];
                return {
                    key: `cloudflare ${object.name}`, name: object.name, number: most ? percent(most.one.took, most.limit.of) : '0%',
                    shows: most ? line(most.one, most.limit.of) : line({ took: 0 }, 1),
                    inside: phone => [
                        ...(object.last ? [phone.set('Object last ran', dayOf(Date.parse(object.last)))] : []),
                        ...phone.rows(took.map(({ one, limit }) => limitRow(object.name, one, limit))),
                    ],
                };
            }),
        }));
        return drawn;
    };

    // "and the one running out first on top"
    const clouds = (phone: Phone): Node[] => {
        const share = ({ cost, limit, credit }: CloudUsage) => credit ? 1 - credit.left / credit.of : limit > 0 ? cost / limit : 0;
        const drawn = (Object.entries(read?.clouds ?? {}) as [CloudName, CloudUsage][])
            .map(([name, one]) => ({ name: name as string, share: share(one), draws: () => atCloud(phone, name, one) }));
        const cloudflare = read?.cloudflare;
        if (cloudflare) drawn.push({ name: 'Cloudflare', share: Math.max(0, ...cloudflare.limits.map(one => shareOf(one, one.of))), draws: () => atCloudflare(phone, cloudflare) });
        return drawn.sort((a, b) => b.share - a.share || a.name.localeCompare(b.name)).flatMap(one => one.draws());
    };

    const projectRow = (one: SentryUsage['projects'][number], raisedBy: number): PhoneRow => {
        const key = `sentry ${one.project}`;
        return {
            key, name: one.project, shows: { hours: one.hours }, number: one.paused ? 'off' : total(one.hours).toLocaleString('en'),
            // "when you press pause, it stays yellow"
            tone: one.paused ? 'held' : one.full ? 'hit' : '',
            inside: (phone) => {
                const firing = firingOf(one.project, rows);
                const raised = one.per_day - one.cap;
                return [
                    ...(one.full ? [phone.limit(`${one.took}/${one.per_day}`, 'today')] : []),
                    ...[one.why, unread.errors].flatMap(said => said ? [phone.said(said)] : []),
                    ...(firing.length ? [phone.list(key, firing.map(row => ({
                        key: row.key, title: text(row.error.title), number: (row.today ?? 0).toLocaleString('en'), whole: detailOf(row),
                    })), ERRORS_FIRST)] : []),
                    phone.levers({
                        more: { key, says: `+${raisedBy}`, label: `${raisedBy} more today for ${one.project}`, does: () => presses.raise(one.project) },
                        own: {
                            key, stands: String(one.cap), after: raised > 0 ? ` +${raised}/day` : '/day', label: `${one.project} cap a day`,
                            does: n => presses.say(one.project, { per_day: Math.round(n) }),
                        },
                        stop: {
                            key, says: one.paused ? 'Resume' : 'Pause', label: `${one.paused ? 'Resume' : 'Pause'} sending ${one.project} to Sentry`,
                            does: () => presses.say(one.project, { paused: !one.paused }),
                        },
                    }),
                ];
            },
        };
    };

    const ofSentry = (phone: Phone): Node[] => {
        const drawn: Node[] = [phone.heading('Sentry')];
        if (unread.sentry) drawn.push(phone.said(unread.sentry));
        if (!sentry) return drawn;
        const said = sentry;
        const perDay = total(said.projects.filter(one => !one.paused && !one.full).map(one => total(one.hours)));
        const projects = [...said.projects].sort((a, b) => Number(b.full) - Number(a.full) || total(b.hours) - total(a.hours) || a.project.localeCompare(b.project));
        drawn.push(phone.source({
            key: 'sentry',
            says: ['Errors', `${perDay} per day`, `${said.took}/${said.of}`, said.why ? '' : lasts(said.took, said.of, perDay, said.until, now())],
            said: said.why,
            rows: projects.map(one => projectRow(one, said.raised_by)),
        }));
        return drawn;
    };

    // "garden would need to be tapped itself and expand and show the login option there, and who's login it is."
    const loginRow = (one: ClaudeLogin): PhoneRow => {
        const key = `login ${one.namespace}`;
        const ends = Date.parse(one.ends ?? '');
        const stamp: PhoneStamp = Number.isNaN(ends) ? { stamp: '', tone: '' }
            : ends <= now() ? { stamp: 'Expired since:', tone: 'expired' }
            : one.act ? { stamp: 'Expiring soon:', tone: 'expiring' }
            : { stamp: 'Valid until:', tone: 'valid' };
        return {
            key, name: one.namespace, number: Number.isNaN(ends) ? '' : dayOf(ends), shows: stamp,
            inside: (phone) => {
                const url = began.get(key);
                return [
                    ...(one.why ? [phone.said(one.why)] : []),
                    // "i want to see the name of the user and its email"
                    phone.whose([one.by, one.mail].flatMap(said => said ? [said] : []), {
                        key, says: 'Log in', label: `Log ${one.namespace} in to Claude`,
                        does: async () => { began.set(key, await presses.logIn(one.namespace)); },
                    }),
                    // 「[Opus 5.6] A login begun: the way to Claude, and the code shown there handed back. One that failed is begun again.」
                    ...(url ? [phone.handBack({
                        key, way: 'Log in at Claude', href: url, placeholder: 'code', label: 'The code shown there',
                        does: code => presses.code(one.namespace, code).finally(() => began.delete(key)),
                    })] : []),
                ];
            },
        };
    };

    const claudeCode = (phone: Phone): Node[] => {
        const drawn: Node[] = [phone.heading('Claude Code')];
        const claude = read?.claude;
        if (!claude) return drawn;
        for (const said of [claude.why, claude.logins_why]) if (said) drawn.push(phone.said(said));
        const logins = claude.logins?.length ? [phone.bar('logins', 'Namespace logins', claude.logins.map(loginRow))] : [];
        const week = claude.windows[0];
        if (!week) {
            if (!claude.why) drawn.push(phone.said('Claude Code said nothing of its week in the last two days.'));
            if (logins.length) drawn.push(phone.card(logins));
            return drawn;
        }
        const [rate, left, wasted] = wouldHaveLeft(week.used, week.per_day, week.until, now());
        drawn.push(phone.source({
            key: 'claude',
            says: ['Week', rate, `${Math.round(week.used)}/100%`, left],
            alarm: wasted,
            rows: claude.windows.map(one => ({
                key: `claude ${one.name}`, name: one.name, number: againstBefore(one.per_day, one.baseline), quiet: total(one.hours) === 0,
                shows: { line: { took: one.used, of: 100, perDay: one.per_day, until: seconds(one.until) }, means: 'cashed-in' },
            })),
            last: logins,
        }));
        return drawn;
    };

    const phone = phoneFrom(host, {
        draws: it => [...gitHub(it), ...ofSentry(it), ...claudeCode(it), ...clouds(it)],
        stands: () => [read, sentry, rows.map(row => [row.key, row.today, row.count]), unread, [...began], [...pressedAt].map(([key, { why }]) => [key, why]), Math.floor(now() / HOUR)],
        now,
    });
    const look = document.createElement('style');
    look.textContent = RATE_LOOK;
    host.shadowRoot!.appendChild(look);
    phone.draw();
    return {
        usage: (said) => { read = said; unread.usage = ''; phone.draw(); },
        sentry: (said) => { sentry = said; unread.sentry = ''; phone.draw(); },
        errors: (said) => { rows = said; unread.errors = ''; phone.draw(); },
        unread: (what, said) => { unread[what] = said; phone.draw(); },
        open: (link) => { if (link.repo) phone.open(link.repo); },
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
export const needs = ['/api/usage', '/api/usage/sentry', '/api/usage/repo', '/api/usage/limit', '/api/usage/net', '/api/google/limit', '/api/sentry/raise', '/api/sentry/project', '/api/errors'] as const;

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

export function createUsageElement(): Element {
    return {
        id: ELEMENT_ID,
        title: 'Usage',
        symbol: Usage,
        color: '#000000',
        renderContent: () => {
            const host = document.createElement('div');
            let ask = () => {};
            const post = <T>(path: string, said: unknown) =>
                apiJson<T>(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(said) });
            let others: Omit<UsageRead, 'github'> = { claude: { windows: [] } };
            const turns = asksInTurn();
            let last = 0;
            // 「[Fable 5.2] A press on GitHub is answered with how it stands now, so it is drawn without asking again;」
            // 「[Fable 5.2] where another was pressed since, it is asked how both stand.」
            const gitHub = async (path: string, said: unknown) => {
                const mine = ++last;
                const github = await post<GitHubUsage>(path, said);
                turns.pressed('usage');
                if (mine === last) drawn.usage({ github, ...others }); else ask();
            };
            const onSentry = async (path: string, said: unknown) => { await post(path, said); turns.pressed('sentry'); ask(); };
            const drawn = drawUsage(host, {
                give: repo => gitHub('/api/usage/repo', { repo, give: true }),
                pause: (repo, paused) => gitHub('/api/usage/repo', { repo, paused }),
                own: (repo, each) => gitHub('/api/usage/repo', { repo, each }),
                each: each => gitHub('/api/usage/limit', { each }),
                max: (owner, max) => gitHub('/api/usage/limit', { owner, max }),
                cloud: async (name, amount) => {
                    if (name !== 'Google') throw new Error(`the node does not set a limit at ${name} yet`);
                    await post('/api/google/limit', { amount: String(amount), per: 'period' });
                    turns.pressed('usage');
                    ask();
                },
                rate: async (cloud, project, per, amount) => { await post('/api/usage/rate', { cloud, project, per, amount }); turns.pressed('usage'); ask(); },
                net: async (project, network, said) => { await post('/api/usage/net', { project, network, ...said }); turns.pressed('usage'); ask(); },
                raise: project => onSentry('/api/sentry/raise', { project }),
                say: (project, said) => onSentry('/api/sentry/project', { project, ...said }),
                logIn: async (namespace) => {
                    const { url } = await post<{ url?: string }>(loginOf(namespace), {});
                    if (!url) throw new Error(`the node began the login of ${namespace} and gave nowhere to log in`);
                    return url;
                },
                code: async (namespace, code) => { await post(loginOf(namespace), { code }); turns.pressed('usage'); ask(); },
            });
            ask = followNode(host, { ...drawn, usage: ({ github, ...said }) => { others = said; drawn.usage({ github, ...said }); } }, turns);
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
