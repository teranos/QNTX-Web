/**
 * "we hit one of those ceilings, it becoems a live activity, i open the element we work on now, the ceiling hit item is clear because only it will have visual language that indicates its hit"
 * "when you press pause, it stays yellow until its limit reset. and when i press +0.50, that project limit for that week becomes 3.50, and it becomes the normal operational color"
 *
 * 「[] Personas:」
 * 「[Fable 5.2] - Tim: Happy path — a repository at its ceiling is red, paused it is yellow, given more it is plain」
 * 「[Fable 5.2] - Spike: Edge cases — a press not done, a number typed while the node answers, nothing read yet」
 * 「[Fable 5.2] - Jenny: Complex scenarios — Sentry's errors whole, its levers, and the links that open the element」
 */

import { afterEach, describe, test, expect } from 'bun:test';
import { asksInTurn, drawUsage, firingOf, lasts, usageLinkIn, needs, againstBefore, runsOut, wouldHaveLeft, type CloudflareUsage, type GitHubUsage, type Rate, type SentryUsage, type UsagePresses } from './usage-element';
import type { Kept } from './sacred-error-element';

const settled = () => new Promise(resolve => setTimeout(resolve, 20));
const now = () => Date.parse('2026-12-17T10:57:00Z');
const hours = (...last: number[]) => [...Array<number>(24 - last.length).fill(0), ...last];

const github = (over: Partial<GitHubUsage['owners'][number]['repos'][number]> = {}): GitHubUsage => ({
    each: 3, gives: 0.5, until: '2026-12-21T00:00:00Z', owners: [
        { name: 'abcd-nl', billed: 3.98, gross: 5, max: 20, per_day: 0.04, until: '2027-01-01T00:00:00Z', repos: [
            { repo: 'abcd-nl/garden', name: 'garden', billed: 3.49, each: 3, ceiling: 3, hit: true, paused: false, hours: hours(4, 84, 190), per_day: 2,
                jobs: [{ name: 'build', billed: 1.88, runs: 10, longest: 49 }, { name: 'check', billed: 0.01, runs: 1, longest: 2 }], ...over },
            { repo: 'abcd-nl/shed', name: 'shed', billed: 0.45, each: 3, ceiling: 3, hit: false, paused: false, hours: hours(5, 0), per_day: 0.03, jobs: [] },
            { repo: 'abcd-nl/pond', name: 'pond', billed: 0.04, each: 3, ceiling: 3, hit: false, paused: false, hours: hours(), per_day: 0, jobs: [] },
        ] },
        { name: 'free-nl', billed: 0, gross: 469.31, max: null, per_day: 0, until: '2027-01-01T00:00:00Z', repos: [] },
    ],
});
const claude = { windows: [{ name: 'All models', used: 9, per_day: 14, baseline: 10, until: '2026-12-23T19:00:00Z', hours: hours(1, 2, 1) }] };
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

// 「[Opus 5.6] happy-dom follows a focus left in another root off the end of the document.」
const stood: HTMLElement[] = [];
afterEach(() => {
    for (const host of stood.splice(0)) {
        host.shadowRoot?.querySelectorAll<HTMLElement>('input, button').forEach(el => el.blur());
        host.remove();
    }
});

function pressed(over: Partial<UsagePresses> = {}) {
    const done: string[] = [];
    const presses: UsagePresses = {
        give: async (repo) => { done.push(`give ${repo}`); },
        pause: async (repo, paused) => { done.push(`${paused ? 'pause' : 'resume'} ${repo}`); },
        own: async (repo, n) => { done.push(`own ${repo} ${n}`); },
        each: async (n) => { done.push(`each ${n}`); },
        max: async (owner, n) => { done.push(`max ${owner} ${n}`); },
        cloud: async (name, n) => { done.push(`${name} ${n}`); },
        rate: async (name, project, per, n) => { done.push(`${name} ${project || 'account'} ${per} ${n}`); },
        net: async (project, network, said) => { done.push(`net ${project} ${network} ${JSON.stringify(said)}`); },
        raise: async (project) => { done.push(`raise ${project}`); },
        say: async (project, said) => { done.push(`say ${project} ${JSON.stringify(said)}`); },
        logIn: async (namespace) => { done.push(`log in ${namespace}`); return 'https://claude.com/login'; },
        code: async (namespace, code) => { done.push(`code ${namespace} ${code}`); },
        ...over,
    };
    const host = document.createElement('div');
    document.body.appendChild(host);
    stood.push(host);
    const drawn = drawUsage(host, presses, now);
    return { host, body: host.shadowRoot!.querySelector<HTMLElement>('.phone')!, done, drawn };
}
const row = (body: HTMLElement, key: string) => [...body.querySelectorAll<HTMLElement>('.row')].find(el => el.dataset.row === key)!;
const reads = (el: Element | null | undefined) => el?.textContent ?? '';
// 「[Opus 5.6] By its children: inside a shadow root JSDOM finds nothing by :scope.」
const foldOf = (el: HTMLElement) => Array.from(el.children).find(child => child.classList.contains('fold')) as HTMLElement;

describe('Tim: a repository and its ceiling', () => {
    test('only the one at its ceiling is red; it says what it is billed, of what, and when it is back', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        const garden = row(body, 'abcd-nl/garden');
        expect(garden.classList.contains('hit')).toBe(true);
        expect(body.querySelectorAll('.hit').length).toBe(1);
        expect([...garden.querySelectorAll('.limit span')].map(reads)).toEqual(['$3.49/$3.00', 'back in 3 days']);
        expect([...row(body, 'abcd-nl/shed').querySelectorAll('.limit span')].map(reads)).toEqual(['$0.45/$3.00', 'this week']);
        expect(reads(garden.querySelector('.a'))).toBe('+$0.50');
        expect(reads(garden.querySelector('.d'))).toBe('Pause');
    });

    test('closed until pressed, one open at a time', async () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        const garden = row(body, 'abcd-nl/garden'), shed = row(body, 'abcd-nl/shed');
        expect(foldOf(garden).inert).toBe(true);
        garden.querySelector<HTMLElement>('.head')!.click();
        expect(foldOf(garden).inert).toBe(false);
        expect(garden.querySelector('.head')!.getAttribute('aria-expanded')).toBe('true');
        shed.querySelector<HTMLElement>('.head')!.click();
        expect(foldOf(garden).inert).toBe(true);
        expect(garden.querySelector('.head')!.getAttribute('aria-expanded')).toBe('false');
        expect(foldOf(shed).inert).toBe(false);
    });

    test('paused it is yellow and can be resumed; given more it is like any other', async () => {
        const { body, done, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        row(body, 'abcd-nl/garden').querySelector<HTMLElement>('.d')!.click();
        await settled();
        expect(done).toEqual(['pause abcd-nl/garden']);
        drawn.usage({ github: github({ paused: true }), claude });
        expect(row(body, 'abcd-nl/garden').classList.contains('held')).toBe(true);
        expect(reads(row(body, 'abcd-nl/garden').querySelector('.d'))).toBe('Resume');
        row(body, 'abcd-nl/garden').querySelector<HTMLElement>('.d')!.click();
        await settled();
        expect(done.at(-1)).toBe('resume abcd-nl/garden');

        row(body, 'abcd-nl/garden').querySelector<HTMLElement>('.a')!.click();
        await settled();
        expect(done.at(-1)).toBe('give abcd-nl/garden');
        drawn.usage({ github: github({ ceiling: 3.5, hit: false }), claude });
        const garden = row(body, 'abcd-nl/garden');
        expect(garden.className).toBe('row');
        expect(reads(garden.querySelector('.limit span'))).toBe('$3.49/$3.50');
    });

    test('far from its ceiling it has Pause and a ceiling of its own, as a Sentry project has', async () => {
        const { body, done, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        const shed = row(body, 'abcd-nl/shed');
        expect([...shed.querySelectorAll('.four > *')].map(el => el.className)).toEqual(['a', 'value bc', 'd']);
        expect(reads(shed.querySelector('.d'))).toBe('Pause');
        shed.querySelector<HTMLElement>('.d')!.click();
        const own = shed.querySelector<HTMLInputElement>('input')!;
        expect(own.value).toBe('3.00');
        await settled();
        const typed = row(body, 'abcd-nl/shed').querySelector<HTMLInputElement>('input')!;
        typed.value = '4.5';
        typed.dispatchEvent(new Event('input'));
        typed.dispatchEvent(new Event('blur'));
        await settled();
        expect(done).toEqual(['pause abcd-nl/shed', 'own abcd-nl/shed 4.5']);

        const said = github();
        Object.assign(said.owners[0]!.repos[1]!, { paused: true, each: 4.5, ceiling: 5 });
        drawn.usage({ github: said, claude });
        const paused = row(body, 'abcd-nl/shed');
        expect(paused.classList.contains('held')).toBe(true);
        expect([...paused.querySelectorAll('.limit span')].map(reads)).toEqual(['$0.45/$5.00', 'back in 3 days']);
        expect(reads(paused.querySelector('.bc'))).toBe(' +0.50/week');
    });

    test('what drives a repository is said by job, and the organization against its month', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        const garden = row(body, 'abcd-nl/garden');
        expect([...garden.querySelectorAll('.one')].map(one => [...one.children].map(reads))).toEqual([['build', '$1.88'], ['check', '$0.01']]);
        expect([...garden.querySelectorAll('.whole')].map(reads)).toEqual(['10 jobs, up to 49 minutes each', '1 job, 2 minutes']);
        expect([...body.querySelectorAll('.name')][0]!.textContent).toBe('abcd-nl$0.04 per day$3.98/$20.00');
        expect([...body.querySelectorAll('h2')].map(reads)).toEqual(['GitHub', 'Sentry', 'Claude Code']);
    });

    test('the ceiling of every repository is said where it stands', async () => {
        const { body, done, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        const input = body.querySelectorAll<HTMLInputElement>('.set input')[1]!;
        expect(input.value).toBe('3.00');
        input.focus();
        input.value = '4.50';
        input.dispatchEvent(new Event('input'));
        input.blur();
        await settled();
        expect(done).toEqual(['each 4.5']);
    });

    // "The $20.00 is shown, but you can't change it there. lame"
    test('the max a month of an organization is said where it stands', async () => {
        const { body, done, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        const input = body.querySelector<HTMLInputElement>('.set input')!;
        expect(input.getAttribute('aria-label')).toBe('Max a month in dollars');
        expect(input.value).toBe('20.00');
        input.focus();
        input.value = '25';
        input.dispatchEvent(new Event('input'));
        input.blur();
        await settled();
        expect(done).toEqual(['max abcd-nl 25']);
    });

    test('who is billed nothing is behind show more, with its gross', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        const more = body.querySelector<HTMLElement>('[data-fold="more"]')!;
        expect(more.inert).toBe(true);
        body.querySelector<HTMLElement>('button.more')!.click();
        expect(more.inert).toBe(false);
        expect(reads(body.querySelector('button.more'))).toBe('show less');
        expect(reads(more)).toBe('free-nl$0.00gross$469.31');
    });
});

describe('Spike: what did not go as pressed', () => {
    test('a press the node did not do says why in its row, and can be pressed again', async () => {
        const { body, drawn } = pressed({ give: async () => { throw new Error('/api/usage/repo: HTTP 500'); } });
        drawn.usage({ github: github(), claude });
        row(body, 'abcd-nl/garden').querySelector<HTMLElement>('.a')!.click();
        expect(row(body, 'abcd-nl/garden').querySelector('.a')!.classList.contains('busy')).toBe(true);
        await settled();
        expect(reads(row(body, 'abcd-nl/garden').querySelector('.said'))).toBe('/api/usage/repo: HTTP 500');
        expect(row(body, 'abcd-nl/garden').querySelector('.a')!.classList.contains('busy')).toBe(false);
    });

    test('a workflow not switched is said on its repository', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github({ not_done: 'ci.yml of abcd-nl/garden was not switched off' }), claude });
        expect(reads(row(body, 'abcd-nl/garden').querySelector('.said'))).toBe('ci.yml of abcd-nl/garden was not switched off');
    });

    test('a number being typed is not taken by what the node answers', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        const input = body.querySelector<HTMLInputElement>('.set input')!;
        input.focus();
        input.value = '4';
        input.dispatchEvent(new Event('input'));
        drawn.usage({ github: github({ billed: 3.6 }), claude });
        expect(body.querySelector<HTMLInputElement>('.set input')).toBe(input);
        expect(input.value).toBe('4');
    });

    test('what was asked before a press does not stand over it, and is asked again', async () => {
        const answers: Array<(said: string) => void> = [];
        const shown: string[] = [];
        const turns = asksInTurn();
        const ask = () => turns.ask('usage', () => new Promise<string>(resolve => answers.push(resolve)), said => shown.push(said), () => shown.push('failed'));
        ask();
        ask();
        expect(answers.length).toBe(1);
        shown.push('yellow');
        turns.pressed('usage');
        answers[0]!('red, as it was');
        await settled();
        expect(shown).toEqual(['yellow']);
        expect(answers.length).toBe(2);
        answers[1]!('yellow, as it is');
        await settled();
        expect(shown).toEqual(['yellow', 'yellow, as it is']);
        expect(answers.length).toBe(2);
    });
    test('a number said while a press is carried out is carried out after it', async () => {
        let answer = () => {};
        const { body, done, drawn } = pressed({ give: () => new Promise<void>((resolve) => { answer = resolve; }) });
        drawn.usage({ github: github(), claude });
        row(body, 'abcd-nl/garden').querySelector<HTMLElement>('.a')!.click();
        const own = row(body, 'abcd-nl/garden').querySelector<HTMLInputElement>('.bc input')!;
        own.value = '4.50';
        own.dispatchEvent(new Event('input'));
        own.dispatchEvent(new Event('blur'));
        await settled();
        expect(done).toEqual([]);
        answer();
        await settled();
        expect(done).toEqual(['own abcd-nl/garden 4.5']);
    });
    test('what is typed in a field of it is no shortcut of the page', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        const heard: string[] = [];
        body.addEventListener('keydown', (e) => { heard.push((e as KeyboardEvent).key); });
        const type = (key: string, on: Element) => on.dispatchEvent(new (window as unknown as typeof globalThis).KeyboardEvent('keydown', { key, bubbles: true }));
        for (const key of [' ', 'Tab', '4', 'Escape']) type(key, body.querySelector('input')!);
        type('j', body.querySelector('button')!);
        expect(heard).toEqual(['Escape', 'j']);
    });
    test('what was not read says why, and what was read before stands', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        drawn.unread('usage', '/api/usage: HTTP 503');
        expect(reads(body.querySelector('.said'))).toBe('/api/usage: HTTP 503');
        expect(row(body, 'abcd-nl/garden')).toBeDefined();
    });

    // "if it lasts, its not news, if it would not last, that would be mentionworty"
    test('what will not last says how long, in days or hours; what lasts says nothing', () => {
        expect(lasts(20, 20, 1, '2026-12-21T00:00:00Z', now())).toBe('back in 3 days');
        expect(lasts(20, 20, 1, '2026-12-17T15:57:00Z', now())).toBe('back in 5 hours');
        expect(lasts(10, 20, 5, '2027-01-11T00:00:00Z', now())).toBe('2 days left');
        expect(lasts(19, 20, 1, '2027-01-11T00:00:00Z', now())).toBe('1 day left');
        expect(lasts(1, 20, 0, '2027-01-11T00:00:00Z', now())).toBe('');
    });
});

describe('Jenny: Sentry, and the links', () => {
    test('each error of a project is there whole, the most fired today first, and more than five behind show more', () => {
        const { body, drawn } = pressed();
        drawn.sentry(sentry());
        drawn.errors([kept('a', 1), kept('b', 7), kept('c', 3), kept('d', 2), kept('e', 5), kept('f', 4), kept('g', 0), kept('h', 9, 'app')]);
        const node = row(body, 'sentry node');
        expect([...node.querySelectorAll('.why > .one span:first-child')].map(reads)).toEqual(['failed b', 'failed e', 'failed f', 'failed c', 'failed d']);
        expect([...node.querySelectorAll('.why > .fold .one span:first-child')].map(reads)).toEqual(['failed a']);
        const whole = reads(node.querySelector('.whole'));
        expect(whole).toContain('the why of b');
        expect(whole).toContain('b was asked');
        expect(whole).toContain('today: 7 times');
        expect(firingOf('app', [kept('h', 9, 'app')]).length).toBe(1);
    });

    test('its levers: ten more today, a cap a day, and Pause', async () => {
        const { body, done, drawn } = pressed();
        drawn.sentry(sentry());
        const of = () => row(body, 'sentry node');
        of().querySelector<HTMLElement>('.a')!.click();
        await settled();
        const input = of().querySelector<HTMLInputElement>('input')!;
        input.focus();
        input.value = '150';
        input.dispatchEvent(new Event('input'));
        input.blur();
        await settled();
        of().querySelector<HTMLElement>('.d')!.click();
        await settled();
        expect(done).toEqual(['raise node', 'say node {"per_day":150}', 'say node {"paused":true}']);
        drawn.sentry(sentry({ paused: true, per_day: 110 }));
        expect(reads(of().querySelector('.head .num'))).toBe('off');
        expect(reads(of().querySelector('.d'))).toBe('Resume');
        expect(reads(of().querySelector('.value'))).toBe(' +10/day');
    });

    test('a project whose day is full is red, as a repository at its ceiling is', () => {
        const { body, drawn } = pressed();
        drawn.sentry(sentry({ full: true, took: 103 }));
        expect(row(body, 'sentry node').classList.contains('hit')).toBe(true);
        expect([...row(body, 'sentry node').querySelectorAll('.limit span')].map(reads)).toEqual(['103/100', 'today']);
    });

    test('the links that open it', () => {
        expect(usageLinkIn(['qntx://sentry-day'])).toEqual({});
        expect(usageLinkIn(['qntx://usage'])).toEqual({});
        expect(usageLinkIn(['qntx://usage/abcd-nl/garden'])).toEqual({ repo: 'abcd-nl/garden' });
        expect(usageLinkIn(['qntx://error?e=abc'])).toBeNull();
        expect(usageLinkIn(['qntx://sentry-dayx'])).toBeNull();
    });

    test('a paused project is yellow, as a paused repository is', () => {
        const { body, drawn } = pressed();
        drawn.sentry(sentry({ paused: true }));
        expect(row(body, 'sentry node').classList.contains('held')).toBe(true);
        expect(reads(row(body, 'sentry node').querySelector('.d'))).toBe('Resume');
    });
    test('a link to a repository behind its organization opens both, read before or after', () => {
        for (const before of [true, false]) {
            const { body, drawn } = pressed();
            if (before) drawn.usage({ github: github(), claude });
            drawn.open({ repo: 'abcd-nl/pond' });
            if (!before) drawn.usage({ github: github(), claude });
            const pond = row(body, 'abcd-nl/pond');
            expect(foldOf(pond).inert).toBe(false);
            expect(pond.parentElement!.closest<HTMLElement>('.fold')!.inert).toBe(false);
        }
    });
    test('the same link again opens it again, and one followed while it was put away is gone to once it is back', async () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude });
        drawn.open({ repo: 'abcd-nl/garden' });
        row(body, 'abcd-nl/garden').querySelector<HTMLElement>('.head')!.click();
        expect(foldOf(row(body, 'abcd-nl/garden')).inert).toBe(true);
        await new Promise(resolve => setTimeout(resolve, 600));
        drawn.open({ repo: 'abcd-nl/garden' });
        expect(foldOf(row(body, 'abcd-nl/garden')).inert).toBe(false);

        body.remove();
        drawn.open({ repo: 'abcd-nl/pond' });
        const around = () => row(body, 'abcd-nl/pond').parentElement!.closest<HTMLElement>('.fold')!;
        expect(around().inert).toBe(true);
        document.body.appendChild(body);
        drawn.usage({ github: github(), claude });
        expect(around().inert).toBe(false);
    });
    test('a link that does not read is passed over', () => {
        expect(usageLinkIn(['qntx://usage/%', 'qntx://usage/abcd-nl/garden'])).toEqual({ repo: 'abcd-nl/garden' });
    });
    test('a link that names a repository opens it', () => {
        const { body, drawn } = pressed();
        drawn.open({ repo: 'abcd-nl/garden' });
        drawn.usage({ github: github(), claude });
        expect(foldOf(row(body, 'abcd-nl/garden')).inert).toBe(false);
    });

    test('it is for whoever reaches what it reads and presses', () => {
        expect([...needs]).toEqual(['/api/usage', '/api/usage/sentry', '/api/usage/repo', '/api/usage/limit', '/api/usage/net', '/api/google/limit', '/api/sentry/raise', '/api/sentry/project', '/api/errors']);
    });
});

// "not a simple per day, but compared to previous weeks"
test('Tim: a model says its last day against the weeks before, and the week how full it is', () => {
    const { body, drawn } = pressed();
    drawn.usage({ github: github(), claude });
    const model = row(body, 'claude All models');
    expect(reads(model.querySelector('.head .num'))).toBe('+4%');
    expect([againstBefore(9, 14), againstBefore(9.2, 9), againstBefore(9, undefined)]).toEqual(['-5%', '+0%', '']);
    expect([...model.closest('.source')!.querySelectorAll('.name span')].map(reads)).toEqual(['Week', '', '9/100%', '']);
});

// "it matters most in 3, 2 and 1 day before"
test('Jenny: what a week would have left is said from three days before it begins again', () => {
    const wed = '2026-12-23T19:00:00Z', at = (day: number) => Date.parse(`2026-12-${day}T19:00:00Z`);
    expect(wouldHaveLeft(10, 8, wed, at(19))).toEqual(['', '', false]);
    expect(wouldHaveLeft(10, 8, wed, at(20))).toEqual(['at current rate', '66% left after reset', true]);
    expect(wouldHaveLeft(10, 8, wed, at(21))).toEqual(['at current rate', '74% left after reset', true]);
    expect(wouldHaveLeft(10, 8, wed, at(22))).toEqual(['at current rate', '82% left after reset', true]);
});

test('Spike: a week with nothing left says when it runs out, and one read before it began again says nothing', () => {
    const wed = '2026-12-23T19:00:00Z', at = (day: number) => Date.parse(`2026-12-${day}T19:00:00Z`);
    expect(wouldHaveLeft(70, 15, wed, at(20))).toEqual(['2 days left', '', false]);
    expect(wouldHaveLeft(70, 15, wed, at(21))).toEqual(['', '', false]);
    expect(wouldHaveLeft(100, 15, wed, at(21))).toEqual(['back in 2 days', '', false]);
    expect(wouldHaveLeft(10, 8, wed, at(24))).toEqual(['', '', false]);
    expect(wouldHaveLeft(10, 8, '', at(21))).toEqual(['', '', false]);
});

// "running out of minutes is BAD"
// 「[Opus 5.6] Red, orange, purple and blue are css/tokens.css's; ts/elements-colours.test.ts holds them given.」
test('Tim: a repository is red what is used and orange what will be; Claude is purple and blue; Sentry keeps its sparkline', () => {
    const { body, drawn } = pressed();
    drawn.usage({ github: github(), claude });
    drawn.sentry(sentry());
    const line = (key: string) => row(body, key).querySelector<HTMLElement>('.graph.week')?.style.getPropertyValue('--line') ?? 'none';
    expect(line('abcd-nl/shed')).toMatch(/^linear-gradient\(90deg,var\(--elements-usage-took,[^)]*\) 15\.00%,var\(--elements-usage-will,[^)]*\) 15\.00%/);
    expect(line('claude All models')).toMatch(/^linear-gradient\(90deg,var\(--elements-usage-cashed,[^)]*\) 9\.00%,var\(--elements-usage-to-cash,[^)]*\) 9\.00%/);
    expect(line('sentry node')).toBe('none');
    expect([...body.querySelectorAll('.graph svg')].map(el => el.closest<HTMLElement>('.row')!.dataset.row)).toEqual(['sentry node', 'sentry app']);
});

// "having 70% left after reset is quite bad."
test('Tim: more than a day of the week left after reset is red, and 3% is not', () => {
    const { body, drawn } = pressed();
    const week = (used: number) => ({ windows: [{ name: 'All models', used, per_day: 10, until: '2026-12-18T10:57:00Z', hours: hours(1, 2, 1) }] });
    const top = () => [...body.querySelectorAll('.name')].at(-1)!;
    drawn.usage({ github: github(), claude: week(20) });
    expect([...top().children].map(reads)).toEqual(['Week', 'at current rate', '20/100%', '70% left after reset']);
    expect(top().classList.contains('wasted')).toBe(true);
    drawn.usage({ github: github(), claude: week(87) });
    expect([...top().children].map(reads)).toEqual(['Week', 'at current rate', '87/100%', '3% left after reset']);
    expect(top().classList.contains('wasted')).toBe(false);
});

// "so you can see how your 1y logins are on different namespaces and if action is needed."
describe('Tim: the namespace logins, under Claude Code', () => {
    const logins = [
        { namespace: 'shed', by: 'Spike', mail: 'spike@example.com', ends: '2026-12-14T08:05:00Z', act: true },
        { namespace: 'garden', by: 'Tim', mail: 'tim@example.com', ends: '2026-12-19T22:16:00Z', act: true },
        { namespace: 'orchard', by: 'Tim', mail: 'tim@example.com', ends: '2027-11-02T09:30:00Z', act: false },
    ];
    const garden = (body: HTMLElement) => row(body, 'login garden');
    const week = (body: HTMLElement) => row(body, 'claude All models').closest<HTMLElement>('.source')!;
    const typed = (el: HTMLElement, code: string) => {
        const input = el.querySelector<HTMLInputElement>('input')!;
        input.focus();
        input.value = code;
        input.dispatchEvent(new Event('input'));
        return input;
    };

    test('the bar is there once Claude Code is expanded, and the logins once the bar is pressed', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude: { ...claude, logins } });
        const bar = body.querySelector<HTMLElement>('.logins > button')!;
        expect(reads(bar)).toBe('Namespace logins');
        const around = bar.closest<HTMLElement>('.fold')!, inside = foldOf(bar.parentElement!);
        expect([around.inert, inside.inert]).toEqual([true, true]);
        week(body).querySelector<HTMLElement>('button.name')!.click();
        expect([around.inert, inside.inert]).toEqual([false, true]);
        bar.click();
        expect([around.inert, inside.inert, foldOf(garden(body)).inert]).toEqual([false, false, true]);
        garden(body).querySelector<HTMLElement>('.head')!.click();
        expect([around.inert, inside.inert, foldOf(garden(body)).inert]).toEqual([false, false, false]);
    });

    test('each says how it stands and its day, and whose login it is once tapped', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude: { ...claude, logins } });
        expect([...body.querySelectorAll('.logins .head')].map(el => [el.querySelector('.stamp')!.className, ...[...el.children].map(reads)])).toEqual([
            ['stamp expired', 'shed', 'Expired since:', '14 Dec'],
            ['stamp expiring', 'garden', 'Expiring soon:', '19 Dec'],
            ['stamp valid', 'orchard', 'Valid until:', '2 Nov'],
        ]);
        expect([...row(body, 'login shed').querySelectorAll('.who span, .who button')].map(reads)).toEqual(['Spike', 'spike@example.com', 'Log in']);
    });

    test('Log in says where, and takes the code shown there', async () => {
        const { body, done, drawn } = pressed();
        drawn.usage({ github: github(), claude: { ...claude, logins } });
        garden(body).querySelector<HTMLElement>('.d')!.click();
        await settled();
        expect(garden(body).querySelector('a')!.href).toBe('https://claude.com/login');
        typed(garden(body), ' the-code ');
        // 「[Opus 5.6] What the node says meanwhile takes nothing typed.」
        drawn.usage({ github: github(), claude: { ...claude, logins } });
        const still = garden(body).querySelector('input')!;
        expect(still.value).toBe(' the-code ');
        still.dispatchEvent(new Event('blur'));
        await settled();
        expect(done).toEqual(['log in garden', 'code garden the-code']);
        expect(garden(body).querySelector('a')).toBeNull();
    });

    test('a code refused is said there, and Log in is there again', async () => {
        const { body, drawn } = pressed({ code: async () => { throw new Error('That code was not accepted'); } });
        drawn.usage({ github: github(), claude: { ...claude, logins } });
        garden(body).querySelector<HTMLElement>('.d')!.click();
        await settled();
        typed(garden(body), 'wrong').dispatchEvent(new Event('blur'));
        await settled();
        expect(reads(garden(body))).toContain('That code was not accepted');
        expect(garden(body).querySelector('.d')).not.toBeNull();
    });

    test('with none there is no bar, and what was not read is said', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude: { ...claude, logins: [] } });
        expect(body.querySelector('.logins')).toBeNull();
        drawn.usage({ github: github(), claude: { windows: [], logins: [{ namespace: 'garden', act: false, why: 'its store did not open' }] } });
        expect(reads(garden(body))).toContain('its store did not open');
        drawn.usage({ github: github(), claude: { windows: [], logins: [], logins_why: 'the namespaces were not listed' } });
        expect(reads(body)).toContain('the namespaces were not listed');
    });
});

// "what is google costing me per month, and the limit i set on it."
// "what you have now doesnt cohere with how we do it for GitHub"
describe('Tim: a month at Google', () => {
    const google = { name: 'SBVH', cost: 0.01, limit: 20, per_day: 0, until: '2027-01-01T08:00:00Z', currency: 'EUR', projects: [{ name: 'qntx-1', cost: 0.01, limit: 20, per_day: 0 }] };
    const card = (body: HTMLElement) => [...body.querySelectorAll<HTMLElement>('.source')].find(el => reads(el.querySelector('span')) === 'SBVH');

    test('is said as an organization at GitHub is, and stands last', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude, clouds: { Google: google } });
        expect([...body.querySelectorAll('h2')].map(reads)).toEqual(['GitHub', 'Sentry', 'Claude Code', 'Google']);
        expect([...card(body)!.querySelectorAll('.name span')].map(reads)).toEqual(['SBVH', '€0.00 per day', '€0.01/€20.00', '']);
        expect(reads(row(body, 'cloud Google qntx-1').querySelector('.num'))).toBe('€0.01');
        expect(row(body, 'cloud Google qntx-1').querySelector<HTMLElement>('.week')!.style.getPropertyValue('--line')).toContain('--elements-usage-took');
        drawn.usage({ github: github(), claude, clouds: { Google: { ...google, cost: 12, per_day: 2 } } });
        expect(reads(card(body)!.querySelectorAll('.name span')[3])).toBe('4 days left');
    });

    test('its limit is changed behind its name', async () => {
        const { body, done, drawn } = pressed();
        drawn.usage({ github: github(), claude, clouds: { Google: google } });
        const fold = foldOf(card(body)!);
        expect(fold.inert).toBe(true);
        card(body)!.querySelector<HTMLElement>('.name')!.click();
        expect(fold.inert).toBe(false);
        const input = fold.querySelector('input')!;
        expect(input.value).toBe('20.00');
        input.focus();
        input.value = '25';
        input.dispatchEvent(new Event('input'));
        input.blur();
        await settled();
        expect(done).toEqual(['Google 25']);
    });

    test('billed nothing it is one line, and not reported it says so and names no cost', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude, clouds: { Google: { ...google, cost: 0 } } });
        expect(reads(card(body)!.querySelector('.num'))).toBe('€0.00');
        drawn.usage({ github: github(), claude, clouds: { Google: { ...google, cost: 0, why: 'Google has not reported what this month costs yet' } } });
        expect(reads(card(body)!.querySelector('.num'))).toBe('');
        expect(reads(body)).toContain('has not reported');
    });

    test('a node whose costs are not connected, or that does not say them yet, shows nothing of it', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude, clouds: {} });
        expect(reads(body)).not.toContain('Google');
        drawn.usage({ github: github(), claude });
        expect(reads(body)).not.toContain('Google');
    });

    // "to me it seems like we can have the exact same thing for Azure and AWS"
    // "and the one running out first on top"
    test('is said of each cloud, the one running out first on top', () => {
        const { body, drawn } = pressed();
        const aws = { name: 'sbvh', cost: 39.16, limit: 50, per_day: 1.12, until: '2027-01-01T00:00:00Z', currency: 'USD', projects: [{ name: '1', cost: 39.16, limit: 50, per_day: 1.12 }] };
        drawn.usage({ github: github(), claude, clouds: { Azure: { ...google, name: 'z', cost: 0, projects: [] }, Google: google, AWS: aws } });
        expect([...body.querySelectorAll('h2')].map(reads).slice(-3)).toEqual(['AWS', 'Google', 'Azure']);
        expect(reads(body)).toContain('$39.16/$50.00');
    });

    // "Free services until 27 Dec  NN $"
    // "NN being the amount we got for free in total out of this"
    // "and tapping it, shows you what services and how much each"
    test('a credit is what is counted there, and what was free is a row of it that opens to each service', () => {
        const { body, drawn } = pressed();
        const ends = new Date(now() + 20 * 86_400_000).toISOString();
        const azure = (left: number, perDay: number) => ({
            name: 'Orchard', cost: 200 - left, limit: 0, per_day: perDay, until: '2027-01-01T00:00:00Z', currency: 'USD',
            credit: { of: 200, left, ends },
            free: { worth: 1.47, until: '2026-12-27T00:00:00Z', services: [{ name: 'P6 LRS Disk', worth: 0.92 }, { name: 'B2ats v2', worth: 0.55 }] },
            projects: [{ name: 'genome', cost: 200 - left, limit: 0, per_day: perDay }, { name: 'z', cost: 0, limit: 0, per_day: 0 }],
        });
        const of = () => [...body.querySelectorAll<HTMLElement>('.source')].find(el => reads(el.querySelector('span')) === 'Orchard')!;
        const says = () => [...of().querySelectorAll('.name span')].map(reads);

        drawn.usage({ github: github(), claude, clouds: { Azure: azure(199.99, 0.01) } });
        expect(says()).toEqual(['Orchard', '$0.01 per day', '$0.01/$200.00', '']);
        expect(reads(of())).not.toContain('stops what runs there');
        expect(reads(of())).toContain('$199.99');
        // "was supposed to be the subrow of the Azure one"
        const free = row(body, 'free cloud Azure');
        expect(of().contains(free)).toBe(true);
        expect(reads(free)).toContain('Free services until 27 Dec');
        expect(reads(free.querySelector('.num'))).toBe('$1.47');
        free.click();
        expect([...foldOf(free).querySelectorAll('.set')].map(el => [...el.querySelectorAll('span')].map(reads))).toEqual([['P6 LRS Disk', '$0.92'], ['B2ats v2', '$0.55']]);

        drawn.usage({ github: github(), claude, clouds: { Azure: azure(161.75, 12.75) } });
        expect(says()).toEqual(['Orchard', '$12.75 per day', '$38.25/$200.00', '12 days left']);
        expect(reads(of())).toContain('Azure stops what runs there when the credit is used up.');
        expect(row(body, 'cloud Azure genome').querySelector<HTMLElement>('.week')!.style.getPropertyValue('--line')).toContain('--elements-usage-took');

        drawn.usage({ github: github(), claude, clouds: { Azure: azure(0, 12.75) } });
        expect(says()).toEqual(['Orchard', '$12.75 per day', '$200.00/$200.00', 'used up']);

        // 「[Opus 5.6] What the credit paid of a day is the credit's, and what is billed besides is not.」
        const apart = azure(161.75, 0);
        drawn.usage({ github: github(), claude, clouds: { Azure: { ...apart, credit: { ...apart.credit, per_day: 12.75 } } } });
        expect(says()).toEqual(['Orchard', '$12.75 per day', '$38.25/$200.00', '12 days left']);
    });
});

// "max rate: X day | Y week | Z month"
describe('Tim: the max rate of a project', () => {
    const rate = (over: Partial<Rate> = {}): Rate => ({ of: { day: 1, week: 0, month: 20 }, took: { day: 0.5, week: 2, month: 10 }, last: 'month', ...over });
    const google = (over: Partial<Rate> = {}) => ({ name: 'Orchard', cost: 10, limit: 20, per_day: 0, until: '2027-01-01T00:00:00Z', currency: 'USD', rate: rate(), projects: [
        { name: 'garden-1', cost: 10, limit: 20, per_day: 0, rate: rate(over) }, { name: 'shed-1', cost: 0, limit: 0, per_day: 0, rate: rate() },
    ] });
    const drawnOf = (over: Partial<UsagePresses> = {}, of: Partial<Rate> = {}) => {
        const all = pressed(over);
        all.drawn.usage({ github: github(), claude, clouds: { Google: google(of) } });
        return { ...all, project: () => row(all.body, 'cloud Google garden-1') };
    };
    const four = (el: HTMLElement) => el.querySelector<HTMLElement>('.rate')!;
    const says = (el: HTMLElement) => [...four(el).querySelectorAll('.says')].map(reads);
    const tap = (el: HTMLElement, label: string) => [...four(el).querySelectorAll('button')].find(one => one.getAttribute('aria-label')!.startsWith(label))!.click();
    const line = (el: HTMLElement) => el.querySelector<HTMLElement>('.week')!.style.getPropertyValue('--line');
    const quiet = () => new Promise(resolve => setTimeout(resolve, 1100));

    test('a day, a week and a month stand beside each other, each its own, and no field is there', () => {
        const { project } = drawnOf();
        expect(reads(four(project()).firstElementChild)).toBe('max rate:');
        expect(says(project())).toEqual(['$1 day', '$\u2013 week', '$20 month']);
        expect(four(project()).querySelector('input')).toBeNull();
        expect(four(project()).dataset.open).toBe('');
    });

    // "when you tap either of them the other get displaced."
    test('tapped it opens and the others give way; its middle and max rate: close it', () => {
        const { project } = drawnOf();
        for (const out of ['Max a day', 'Max rate of']) {
            tap(project(), 'Max a day');
            expect(four(project()).dataset.open).toBe('day');
            expect([...four(project()).querySelectorAll<HTMLElement>('.per')].map(one => one.inert)).toEqual([false, true, true]);
            tap(project(), out);
            expect(four(project()).dataset.open).toBe('');
        }
    });

    // "the - or + press affects with a 1s debounce, so two quick + + applies once"
    test('two quick presses are said to the node once', async () => {
        const { done, project } = drawnOf();
        tap(project(), 'Max a week');
        tap(project(), '$1 more a week');
        tap(project(), '$1 more a week');
        expect(says(project())[1]).toBe('$2 week');
        expect(done).toEqual([]);
        await quiet();
        expect(done).toEqual(['Google garden-1 week 2']);
        expect(says(project())[1]).toBe('$2 week');
    });

    test('the usage line is of the one last pressed, and moves with each press', () => {
        const { project } = drawnOf();
        expect(line(project())).toContain('50.00%');
        tap(project(), 'Max a day');
        tap(project(), '$1 more a day');
        expect(line(project())).toContain('25.00%');
        tap(project(), '$1 less a day');
        expect(line(project())).toContain('50.00%');
    });

    test('who is billed has its own, and so has one billed nothing', async () => {
        const { body, done, drawn } = pressed();
        drawn.usage({ github: github(), claude, clouds: { Google: google(), Azure: { ...google(), name: 'z', cost: 0, projects: [] } } });
        const of = (name: string) => [...body.querySelectorAll<HTMLElement>('.source')].find(el => reads(el.querySelector('span')) === name)!;
        tap(of('Orchard'), 'Max a month');
        tap(of('Orchard'), '$1 more a month');
        tap(of('z'), 'Max a month');
        tap(of('z'), '$1 less a month');
        await quiet();
        expect(done).toEqual(['Google account month 21', 'Azure account month 19']);
        expect([of('Orchard'), of('z')].map(one => one.querySelectorAll('input').length)).toEqual([0, 0]);
    });
});

describe('Spike: the max rate of a project', () => {
    const rate: Rate = { of: { day: 0, week: 0, month: 20 }, took: { day: 0, week: 0, month: 10 }, last: 'month' };
    const google = (cost: number) => ({ name: 'Orchard', cost, limit: 20, per_day: 0, until: '2027-01-01T00:00:00Z', currency: 'USD',
        projects: [{ name: 'garden-1', cost, limit: 20, per_day: 0, rate: structuredClone(rate) }] });
    const project = (body: HTMLElement) => row(body, 'cloud Google garden-1');
    const press = (body: HTMLElement, label: string) => project(body).querySelector<HTMLElement>(`[aria-label^="${label}"]`)!.click();
    const month = (body: HTMLElement) => reads(project(body).querySelectorAll('.says')[2]);

    test('on the first of a month, with nothing billed yet, each project is still there', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude, clouds: { Google: google(0) } });
        expect(project(body).querySelectorAll('.says').length).toBe(3);
    });

    test('it does not go below none', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude, clouds: { Google: google(10) } });
        press(body, '$1 less a day');
        expect(reads(project(body).querySelector('.says'))).toBe('$\u2013 day');
    });

    test('what the node says meanwhile takes neither the press nor what is open', async () => {
        const { body, done, drawn } = pressed();
        drawn.usage({ github: github(), claude, clouds: { Google: google(10) } });
        press(body, 'Max a month');
        press(body, '$1 more a month');
        drawn.usage({ github: github(), claude, clouds: { Google: google(11) } });
        expect(month(body)).toBe('$21 month');
        expect(project(body).querySelector<HTMLElement>('.rate')!.dataset.open).toBe('month');
        press(body, '$1 more a month');
        await new Promise(resolve => setTimeout(resolve, 1100));
        expect(done).toEqual(['Google garden-1 month 22']);
    });

    test('refused it goes back to what stands, and why is said there', async () => {
        const { body, drawn } = pressed({ rate: async () => { throw new Error('the node keeps no max there'); } });
        drawn.usage({ github: github(), claude, clouds: { Google: google(10) } });
        press(body, 'Max a month');
        press(body, '$1 more a month');
        await new Promise(resolve => setTimeout(resolve, 1100));
        expect(month(body)).toBe('$20 month');
        expect(reads(project(body))).toContain('the node keeps no max there');
    });
});

// "i want that but for Net, Net Egress in this case,"
describe('Tim: what goes over the net of a project', () => {
    const MB = 1_000_000;
    const hours = [...Array(23).fill(0), 5 * MB];
    const net = { in: { today: 190 * MB, hours }, out: { today: 11 * MB, hours }, networks: [
        { name: 'g', today: 11 * MB, hours, cap: 32 * MB, per_day: 32 * MB, full: false }, { name: 'dgn', today: 0, hours: Array<number>(24).fill(0), cap: 32 * MB, per_day: 32 * MB, full: false },
    ], raised_by: 10 * MB };
    const withG = (over: object) => ({ networks: [{ ...net.networks[0]!, ...over }, net.networks[1]!] });
    const google = (over: object = {}, cost = 0.01) => ({ name: 'SBVH', cost, limit: 20, per_day: 0, until: '2027-01-01T08:00:00Z', currency: 'EUR', projects: [
        { name: 'qntx-1', cost, limit: 20, per_day: 0 }, { name: 'garden-1', cost: 0, limit: 0, per_day: 0, cost_unknown: true, net: { ...net, ...over } },
    ] });
    const draw = (over: object = {}, cost?: number, does = {}) => {
        const all = pressed(does);
        all.drawn.usage({ github: github(), claude, clouds: { Google: google(over, cost) } });
        const { body } = all;
        return { ...all, project: () => row(body, 'cloud Google garden-1'), into: () => row(body, 'net garden-1 Net In'), out: () => row(body, 'net garden-1 Net Out'), g: () => row(body, 'net garden-1 Net Out g'), dgn: () => row(body, 'net garden-1 Net Out dgn') };
    };
    const head = (el: HTMLElement) => el.querySelector<HTMLElement>('.head')!;

    test('a tap on the project shows Net In and Net Out, and no cost nobody reported', () => {
        const { project, into, out } = draw();
        expect(reads(head(project()).querySelector('.num'))).toBe('');
        expect(head(project()).querySelector('.week')).toBeNull();
        expect(foldOf(project()).inert).toBe(true);
        head(project()).click();
        expect(foldOf(project()).inert).toBe(false);
        expect([into(), out()].map(el => [...head(el).children].map(reads))).toEqual([['Net In', '', '190 MB'], ['Net Out', '', '11 MB']]);
        head(into()).click();
        expect([foldOf(project()).inert, foldOf(into()).inert]).toEqual([false, false]);
        expect([...into().querySelectorAll('.limit span')].map(reads)).toEqual(['190 MB', 'today']);
    });

    // "and i never said anything about limiting ingress"
    test('Net In has nothing to set and is never red, whatever came in', () => {
        const { into } = draw({ in: { today: 9_000_000 * MB, hours } });
        expect(into().classList.contains('hit')).toBe(false);
        expect(into().querySelectorAll('input, .four').length).toBe(0);
    });

    // "on net out, on the fanout, you would see the different networds so you know immediatly which one is expending"
    test('a tap on Net Out shows its networks, and a tap on one its own day', () => {
        const { project, out, g, dgn } = draw();
        for (const one of [project, out]) head(one()).click();
        expect([project, out, g, dgn].map(one => foldOf(one()).inert)).toEqual([false, false, true, true]);
        expect([g(), dgn()].map(el => [...head(el).children].map(reads))).toEqual([['g', '', '11 MB'], ['dgn', '', '0 MB']]);
        head(g()).click();
        expect([project, out, g, dgn].map(one => foldOf(one()).inert)).toEqual([false, false, false, true]);
        expect([...g().querySelectorAll('.limit span')].map(reads)).toEqual(['11/32 MB', 'today']);
        expect([...foldOf(out()).querySelectorAll('.four')].every(el => g().contains(el) || dgn().contains(el))).toBe(true);
    });

    test('a network is raised for today, and what is OK a day is said anew', async () => {
        const { g, done } = draw();
        expect(reads(g().querySelector('.a'))).toBe('+10 MB');
        expect(g().querySelector('.d')).toBeNull();
        g().querySelector<HTMLElement>('.a')!.click();
        await settled();
        const input = g().querySelector('input')!;
        expect(input.value).toBe('32');
        input.focus();
        input.value = '40';
        input.dispatchEvent(new Event('input'));
        input.blur();
        await settled();
        expect(done).toEqual(['net garden-1 g {"more":true}', 'net garden-1 g {"per_day":40000000}']);
    });

    test('hit, a network is red and Net Out with it, and no other; raised, it says by how much', () => {
        const hit = draw(withG({ today: 32 * MB, full: true }));
        expect([hit.out, hit.g, hit.dgn].map(one => one().classList.contains('hit'))).toEqual([true, true, false]);
        const { out, g } = draw(withG({ today: 33 * MB, per_day: 42 * MB }));
        expect([out, g].map(one => one().classList.contains('hit'))).toEqual([false, false]);
        expect(reads(g().querySelector('.value'))).toContain('+10 MB/day');
        expect(reads(g().querySelector('.limit'))).toContain('33/42 MB');
    });

    // 「[Opus 5.6] A node from before says no networks: what goes out is said, and nothing of it can be set here.」
    test('a node that says no networks still says what went out', () => {
        const { out } = draw({ networks: undefined });
        expect(reads(head(out()).querySelector('.num'))).toBe('11 MB');
        expect(out().querySelectorAll('input, .four, .row').length).toBe(0);
    });

    test('a month that cost nothing yet still shows the net, and what Google refused is said there', () => {
        const { project, into } = draw({ in: { today: 0, hours: [] }, why: 'Google did not let the node in' }, 0);
        expect(reads(project())).toContain('Google did not let the node in');
        expect(reads(head(into()).querySelector('.num'))).toBe('');
        expect([...into().querySelectorAll('.limit span')].map(reads)).toEqual(['', 'today']);
    });

    test('a month Google has not reported yet is no amount, with the net under it', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude, clouds: { Google: { ...google({}, 0), why: 'Google has not reported what this month costs yet' } } });
        const card = row(body, 'cloud Google garden-1').closest<HTMLElement>('.source')!;
        expect([...card.querySelectorAll('.name span')].map(reads)).toEqual(['SBVH', '', '', '']);
        expect(reads(row(body, 'net garden-1 Net In'))).toContain('190 MB');
    });
});

// "and i wish Cloudflare has a usage section in QNTX Usage, becaseu this isnt working for me"
// "i would want to know per object"
describe('Cloudflare: the account on top, a row for each Durable Object, and the specifics behind it', () => {
    const noon = '2026-12-17T10:57:00Z', reset = '2026-12-18T00:00:00Z';
    const cloudflare = (rowsRead: number, rest: Partial<CloudflareUsage> = {}): CloudflareUsage => ({
        name: 'POND', until: reset, limits: [
            { name: 'Duration', took: 5686, of: 13_000, unit: 'GB-s', rate: 11_059, then: 'they may answer with an error' },
            { name: 'Rows read', took: rowsRead, of: 5_000_000, rate: 5_249_280, then: 'no Durable Object starts' },
            { name: 'Stored', took: 22.4, of: 5000, unit: 'MB' },
        ], objects: [
            { name: 'garden', limits: [
                { name: 'Duration', took: 5529, rate: 11_059, before: 11_059, hours: hours(460, 460) },
                { name: 'Rows read', took: rowsRead, rate: 5_249_280, before: 138_684, hours: hours(13_515, 218_720) },
                { name: 'Stored', took: 22.4 },
            ] },
            { name: 'shed', last: '2026-12-12', limits: [] },
        ], ...rest,
    });
    const saidOf = (body: HTMLElement) => [...body.querySelectorAll('.said')].map(reads);

    const inside = (body: HTMLElement, name: string, what: string) => [...row(body, `cloudflare ${name}`).querySelectorAll(what)].map(reads);

    const card = (body: HTMLElement) => row(body, 'cloudflare garden').closest('.source')!;
    const under = (body: HTMLElement, what: string) => [...card(body).children].filter(one => one.classList.contains(what));

    // "the cloudflare one needs to follow the existing idea"
    test('its top line is the account by its name, and under it is a row for each object', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude, cloudflare: cloudflare(364_234) });
        expect([...card(body).querySelectorAll('.name span')].map(reads)).toEqual(['POND', 'Rows read', '364,234/5,000,000', '105% a day']);
        const rows = under(body, 'row');
        expect(rows.map(one => reads(one.querySelector('.head')))).toEqual(['garden7%', 'shed0%']);
    });
    // "make it make sense"
    test('while every limit lasts its top line is the account alone, and a row is the limit its object is furthest in', () => {
        const { body, drawn } = pressed();
        const said = cloudflare(100_000);
        said.limits[1]!.rate = said.objects[0]!.limits[1]!.rate = 145_000;
        drawn.usage({ github: github(), claude, cloudflare: said });
        expect([...card(body).querySelectorAll('.name span')].map(reads)).toEqual(['POND', '', '', '']);
        expect(reads(row(body, 'cloudflare garden').querySelector('.head'))).toBe('garden42%');
    });
    test('a row opens to what the object took of each limit, and that to the specifics', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude, cloudflare: cloudflare(364_234) });
        const its = ['Rows read', 'Duration', 'Stored'].map(name => row(body, `cloudflare garden ${name}`));
        expect(its.map(one => reads(one.querySelector('.head')))).toEqual(['Rows read7%', 'Duration42%', 'Stored<1%']);
        expect(its.every(one => one.parentElement!.closest('.row') === row(body, 'cloudflare garden'))).toBe(true);
        expect(inside(body, 'garden Rows read', '.limit span')).toEqual(['364,234/5,000,000', 'today']);
        expect(inside(body, 'garden Rows read', '.set')).toEqual(['A day at current rate5,249,280', 'A usual day138,684']);
        expect(inside(body, 'shed', '.set')).toEqual(['Object last ran12 Dec']);
    });
    test('a limit that ran out says when it is back and what Cloudflare does until then, and only that one is red', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude, cloudflare: cloudflare(5_089_494, { until: '2026-12-17T11:21:00Z' }) });
        expect(reads(card(body).querySelector('.name span:last-child'))).toBe('back in 24 minutes');
        expect(under(body, 'said').map(reads).join()).toBe('no Durable Object starts');
        expect(['Rows read', 'Duration'].map(name => row(body, `cloudflare garden ${name}`).classList.contains('hit'))).toEqual([true, false]);
    });
    test('a Worker that answers nothing is said, whatever the limits are', () => {
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude, cloudflare: cloudflare(0, { down: [{ worker: 'garden', since: '2026-12-17T10:50:00Z' }] }) });
        expect(under(body, 'said').map(reads).join()).toBe('Every request to garden has failed since 10:50 UTC.');
    });
    test('a limit that lasts says nothing, and one not read says why', () => {
        const [duration, , stored] = cloudflare(0).limits;
        expect(runsOut(duration!, reset, Date.parse(noon))).toBe('');
        expect(runsOut(stored!, reset, Date.parse(noon))).toBe('');
        expect(runsOut({ ...duration!, rate: 20_000 }, reset, Date.parse(noon))).toBe('8 hours left');
        const { body, drawn } = pressed();
        drawn.usage({ github: github(), claude, cloudflare: { name: 'POND', until: reset, limits: [], objects: [], why: 'not authorized for that account' } });
        expect(saidOf(body)).toContain('not authorized for that account');
    });
});
