/**
 * "we hit one of those ceilings, it becoems a live activity, i open the element we work on now, the ceiling hit item is clear because only it will have visual language that indicates its hit"
 * "when you press pause, it stays yellow until its limit reset. and when i press +0.50, that project limit for that week becomes 3.50, and it becomes the normal operational color"
 *
 * 「[Fable 5.2] Personas:」
 * 「[Fable 5.2] - Tim: Happy path — a repository at its ceiling is red, paused it is yellow, given more it is plain」
 * 「[Fable 5.2] - Spike: Edge cases — a press not done, a number typed while the node answers, nothing read yet」
 * 「[Fable 5.2] - Jenny: Complex scenarios — Sentry's errors whole, its levers, and the links that open the element」
 */

import { describe, test, expect } from 'bun:test';
import { drawUsage, firingOf, lasts, usageLinkIn, needs, type GitHubUsage, type SentryUsage, type UsagePresses } from './usage-element';
import type { Kept } from './sacred-error-element';

const settled = () => new Promise(resolve => setTimeout(resolve, 20));
const now = () => Date.parse('2026-12-17T10:57:00Z');
const hours = (...last: number[]) => [...Array<number>(24 - last.length).fill(0), ...last];

const github = (over: Partial<GitHubUsage['owners'][number]['repos'][number]> = {}): GitHubUsage => ({
    each: 3, gives: 0.5, until: '2026-12-21T00:00:00Z', owners: [
        { name: 'abcd-nl', billed: 3.98, gross: 5, max: 20, per_day: 0.04, until: '2027-01-01T00:00:00Z', repos: [
            { repo: 'abcd-nl/garden', name: 'garden', billed: 3.49, ceiling: 3, hit: true, paused: false, hours: hours(4, 84, 190), per_day: 2,
                jobs: [{ name: 'build', billed: 1.88, runs: 10, longest: 49 }, { name: 'check', billed: 0.01, runs: 1, longest: 2 }], ...over },
            { repo: 'abcd-nl/shed', name: 'shed', billed: 0.45, ceiling: 3, hit: false, paused: false, hours: hours(5, 0), per_day: 0.03, jobs: [] },
            { repo: 'abcd-nl/pond', name: 'pond', billed: 0.04, ceiling: 3, hit: false, paused: false, hours: hours(), per_day: 0, jobs: [] },
        ] },
        { name: 'free-nl', billed: 0, gross: 469.31, max: null, per_day: 0, until: '2027-01-01T00:00:00Z', repos: [] },
    ],
});
const claude = { windows: [{ name: 'All models', used: 9, per_day: 14, until: '2026-12-23T19:00:00Z', hours: hours(1, 2, 1) }] };
const sentry = (over: Partial<SentryUsage['projects'][number]> = {}): SentryUsage => ({
    took: 1259, of: 2000, until: '2027-01-11T00:00:00Z', raised_by: 10, projects: [
        { project: 'app', took: 0, per_day: 100, cap: 100, full: false, paused: false, hours: hours() },
        { project: 'node', took: 25, per_day: 100, cap: 100, full: false, paused: false, hours: hours(4, 1, 0, 20), ...over },
    ],
});
const kept = (key: string, today: number, project = 'node'): Kept => ({
    key, count: today * 2, today, project, first_seen: '2026-12-16T09:00:00Z', last_seen: '2026-12-17T10:00:00Z',
    error: { id: key, severity: 'error', title: `failed ${key}`, why: `the why of ${key}`, context: { surface: 'the node' }, trace: [`${key} was asked`], source: 'qntx' },
});

function pressed(over: Partial<UsagePresses> = {}) {
    const done: string[] = [];
    const presses: UsagePresses = {
        give: async (repo) => { done.push(`give ${repo}`); },
        pause: async (repo) => { done.push(`pause ${repo}`); },
        each: async (n) => { done.push(`each ${n}`); },
        raise: async (project) => { done.push(`raise ${project}`); },
        say: async (project, said) => { done.push(`say ${project} ${JSON.stringify(said)}`); },
        ...over,
    };
    const body = document.createElement('div');
    document.body.appendChild(body);
    return { body, done, drawn: drawUsage(body, presses, now) };
}
const row = (body: HTMLElement, key: string) => [...body.querySelectorAll<HTMLElement>('.us-row')].find(el => el.dataset.row === key)!;
const reads = (el: Element | null | undefined) => el?.textContent ?? '';
const foldOf = (el: HTMLElement) => el.querySelector<HTMLElement>(':scope > .us-fold')!;

describe('Tim: a repository and its ceiling', () => {
    test('only the one at its ceiling is red; it says what it is billed, of what, and when it is back', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        const garden = row(body, 'abcd-nl/garden');
        expect(garden.classList.contains('us-hit')).toBe(true);
        expect(body.querySelectorAll('.us-hit').length).toBe(1);
        expect([...garden.querySelectorAll('.us-limit span')].map(reads)).toEqual(['$3.49/$3.00', 'back in 3 days']);
        expect([...row(body, 'abcd-nl/shed').querySelectorAll('.us-limit span')].map(reads)).toEqual(['$0.45/$3.00', 'this week']);
        expect(reads(garden.querySelector('.us-give'))).toBe('+$0.50');
        expect(reads(garden.querySelector('.us-pause'))).toBe('Pause');
        expect(row(body, 'abcd-nl/shed').querySelector('.us-pause')).toBeNull();
    });

    test('closed until pressed, one open at a time', async () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        const garden = row(body, 'abcd-nl/garden'), shed = row(body, 'abcd-nl/shed');
        expect(foldOf(garden).inert).toBe(true);
        garden.querySelector<HTMLElement>('.us-head')!.click();
        expect(foldOf(garden).inert).toBe(false);
        expect(garden.classList.contains('us-open')).toBe(true);
        shed.querySelector<HTMLElement>('.us-head')!.click();
        expect(foldOf(garden).inert).toBe(true);
        expect(garden.classList.contains('us-open')).toBe(false);
        expect(foldOf(shed).inert).toBe(false);
    });

    test('paused it is yellow with no second Pause; given more it is like any other', async () => {
        const { body, done, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        row(body, 'abcd-nl/garden').querySelector<HTMLElement>('.us-pause')!.click();
        await settled();
        expect(done).toEqual(['pause abcd-nl/garden']);
        drawn.usage({ github: github({ paused: true }), claude });
        expect(row(body, 'abcd-nl/garden').classList.contains('us-held')).toBe(true);
        expect(row(body, 'abcd-nl/garden').querySelector('.us-pause')).toBeNull();

        row(body, 'abcd-nl/garden').querySelector<HTMLElement>('.us-give')!.click();
        await settled();
        expect(done.at(-1)).toBe('give abcd-nl/garden');
        drawn.usage({ github: github({ ceiling: 3.5, hit: false }), claude });
        const garden = row(body, 'abcd-nl/garden');
        expect(garden.className).toBe('us-row');
        expect(reads(garden.querySelector('.us-limit span'))).toBe('$3.49/$3.50');
    });

    test('what drives a repository is said by job, and the organization against its month', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        const garden = row(body, 'abcd-nl/garden');
        expect([...garden.querySelectorAll('.us-one')].map(one => [...one.children].map(reads))).toEqual([['build', '$1.88'], ['check', '$0.01']]);
        expect([...garden.querySelectorAll('.us-whole')].map(reads)).toEqual(['10 jobs, up to 49 minutes each', '1 job, 2 minutes']);
        expect([...body.querySelectorAll('.us-name')][0]!.textContent).toBe('abcd-nl$0.04 per day$3.98/$20.00lasts to 1 Jan');
        expect([...body.querySelectorAll('.us-title')].map(reads)).toEqual(['GitHub', 'Sentry', 'Claude Code']);
    });

    test('the ceiling of every repository is said where it stands', async () => {
        const { body, done, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        const input = body.querySelector<HTMLInputElement>('.us-set input')!;
        expect(input.value).toBe('3.00');
        input.focus();
        input.value = '4.50';
        input.dispatchEvent(new Event('input'));
        input.blur();
        await settled();
        expect(done).toEqual(['each 4.5']);
    });

    test('who is billed nothing is behind show more, with its gross', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        const more = body.querySelector<HTMLElement>('.us-more')!;
        expect(more.inert).toBe(true);
        body.querySelector<HTMLElement>('.us-more-press')!.click();
        expect(more.inert).toBe(false);
        expect(reads(body.querySelector('.us-more-press'))).toBe('show less');
        expect(reads(more)).toBe('free-nl$0.00gross$469.31');
    });
});

describe('Spike: what did not go as pressed', () => {
    test('a press the node did not do says why in its row, and can be pressed again', async () => {
        const { body, drawn } = pressed({ give: async () => { throw new Error('/api/usage/repo: HTTP 500'); } });
        drawn.usage({ github: github(), claude });
        row(body, 'abcd-nl/garden').querySelector<HTMLElement>('.us-give')!.click();
        expect(row(body, 'abcd-nl/garden').querySelector('.us-give')!.classList.contains('us-busy')).toBe(true);
        await settled();
        expect(reads(row(body, 'abcd-nl/garden').querySelector('.us-said'))).toBe('/api/usage/repo: HTTP 500');
        expect(row(body, 'abcd-nl/garden').querySelector('.us-give')!.classList.contains('us-busy')).toBe(false);
    });

    test('a workflow not switched is said on its repository', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github({ not_done: 'ci.yml of abcd-nl/garden was not switched off' }), claude });
        expect(reads(row(body, 'abcd-nl/garden').querySelector('.us-said'))).toBe('ci.yml of abcd-nl/garden was not switched off');
    });

    test('a number being typed is not taken by what the node answers', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        const input = body.querySelector<HTMLInputElement>('.us-set input')!;
        input.focus();
        input.value = '4';
        input.dispatchEvent(new Event('input'));
        drawn.usage({ github: github({ billed: 3.6 }), claude });
        expect(body.querySelector<HTMLInputElement>('.us-set input')).toBe(input);
        expect(input.value).toBe('4');
    });

    test('what was not read says why, and what was read before stands', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        drawn.unread('usage', '/api/usage: HTTP 503');
        expect(reads(body.querySelector('.us-said'))).toBe('/api/usage: HTTP 503');
        expect(row(body, 'abcd-nl/garden')).toBeDefined();
    });

    test('how long it lasts: days, hours when it is less than a day, and the day it is whole again', () => {
        expect(lasts(20, 20, 1, '2026-12-21T00:00:00Z', now())).toBe('back in 3 days');
        expect(lasts(20, 20, 1, '2026-12-17T15:57:00Z', now())).toBe('back in 5 hours');
        expect(lasts(10, 20, 5, '2027-01-11T00:00:00Z', now())).toBe('2 days left');
        expect(lasts(19, 20, 1, '2027-01-11T00:00:00Z', now())).toBe('1 day left');
        expect(lasts(1, 20, 0, '2027-01-11T00:00:00Z', now())).toBe('lasts to 11 Jan');
    });
});

describe('Jenny: Sentry, and the links', () => {
    test('each error of a project is there whole, the most fired today first, and more than five behind show more', () => {
        const { body, drawn } = pressed();
        drawn.sentry(sentry());
        drawn.errors([kept('a', 1), kept('b', 7), kept('c', 3), kept('d', 2), kept('e', 5), kept('f', 4), kept('g', 0), kept('h', 9, 'app')]);
        const node = row(body, 'sentry node');
        expect([...node.querySelectorAll('.us-why > .us-one span:first-child')].map(reads)).toEqual(['failed b', 'failed e', 'failed f', 'failed c', 'failed d']);
        expect([...node.querySelectorAll('.us-why > .us-fold .us-one span:first-child')].map(reads)).toEqual(['failed a']);
        const whole = reads(node.querySelector('.us-whole'));
        expect(whole).toContain('the why of b');
        expect(whole).toContain('b was asked');
        expect(whole).toContain('today: 7 times');
        expect(firingOf('app', [kept('h', 9, 'app')]).length).toBe(1);
    });

    test('its levers: ten more today, a cap a day, and Pause', async () => {
        const { body, done, drawn } = pressed();
        drawn.sentry(sentry());
        const of = () => row(body, 'sentry node');
        of().querySelector<HTMLElement>('.us-give')!.click();
        await settled();
        const input = of().querySelector<HTMLInputElement>('input')!;
        input.focus();
        input.value = '150';
        input.dispatchEvent(new Event('input'));
        input.blur();
        await settled();
        of().querySelector<HTMLElement>('.us-pause')!.click();
        await settled();
        expect(done).toEqual(['raise node', 'say node {"per_day":150}', 'say node {"paused":true}']);
        drawn.sentry(sentry({ paused: true, per_day: 110 }));
        expect(reads(of().querySelector('.us-head .us-num'))).toBe('off');
        expect(reads(of().querySelector('.us-pause'))).toBe('Resume');
        expect(reads(of().querySelector('.us-value'))).toBe(' +10/day');
    });

    test('a project whose day is full is red, as a repository at its ceiling is', () => {
        const { body, drawn } = pressed();
        drawn.sentry(sentry({ full: true, took: 103 }));
        expect(row(body, 'sentry node').classList.contains('us-hit')).toBe(true);
        expect([...row(body, 'sentry node').querySelectorAll('.us-limit span')].map(reads)).toEqual(['103/100', 'today']);
    });

    test('the links that open it', () => {
        expect(usageLinkIn(['qntx://sentry-day'])).toEqual({});
        expect(usageLinkIn(['qntx://usage'])).toEqual({});
        expect(usageLinkIn(['qntx://usage/abcd-nl/garden'])).toEqual({ repo: 'abcd-nl/garden' });
        expect(usageLinkIn(['qntx://error?e=abc'])).toBeNull();
        expect(usageLinkIn(['qntx://sentry-dayx'])).toBeNull();
    });

    test('a link that names a repository opens it', () => {
        const { body, drawn } = pressed();
        drawn.open({ repo: 'abcd-nl/garden' });
        drawn.usage({ github: github(), claude });
        expect(foldOf(row(body, 'abcd-nl/garden')).inert).toBe(false);
    });

    test('it is for whoever reaches what it reads and presses', () => {
        expect([...needs]).toEqual(['/api/usage', '/api/usage/sentry', '/api/usage/repo', '/api/usage/limit', '/api/sentry/raise', '/api/sentry/project', '/api/errors']);
    });
});
