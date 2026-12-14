/**
 * "I said the +10 ui should be in QNTX WEB"
 * "One row per violating project and a link to the App and an element for it in Web"
 * "With rows of most frequently firing errors and able to press an error and be brought to that element error with full error detail and callchain"
 *
 * 「[] Personas:」
 * 「[Opus 5.5] - Tim: Happy path — a full project first with its +10, today's errors most counted first, one pressed opens whole」
 * 「[Opus 5.5] - Spike: Edge cases — another day's errors are not drawn, the same error pressed again is the one element」
 * 「[Opus 5.5] - Jenny: Complex scenarios — what the node did not say is said, and the island's link opens the element」
 */

import { describe, test, expect, afterEach } from 'bun:test';
import { tray } from '@teranos/elements';
import { drawSentryDay, firingOn, detailOf, isSentryDayLink, needs, type SentryDayRead } from './sentry-day-element';
import type { Kept } from './sacred-error-element';

const morphed = () => new Promise(resolve => setTimeout(resolve, 50));
const now = () => Date.parse('2026-12-12T20:31:00Z');

const day: SentryDayRead = {
    day: '2026-12-12', raised_by: 10, projects: [
        { project: 'qntx-go', took: 37, per_day: 100, counted_by: 'sentry', full: false },
        { project: 'qntx-app', took: 173, per_day: 100, counted_by: 'sentry', full: true },
    ],
};

// 「[Opus 5.5] Rows as GET /api/errors answered them on 2026-12-12 (the island's 503, and two of the node's).」
const rows: Kept[] = [
    { key: 'k-island', count: 8, first_seen: '2026-12-12T09:52:42Z', last_seen: '2026-12-12T15:52:17Z', error: {
        id: 'island-1797090510716-2', severity: 'error', context: { surface: 'the node /api/phones' },
        title: 'the node /api/phones did not answer with an Error', why: 'DecodingError.dataCorrupted',
        trace: ['the app pressed /api/phones and was answered 503'], raw: 'QNTX did not answer, and laye is still here: client error (Connect)',
        source: 'island', location: 'QNTX/WaitsNode.swift:372' } },
    { key: 'k-turn', count: 3860, first_seen: '2026-12-11T07:15:00Z', last_seen: '2026-12-12T20:23:02Z', error: {
        id: 'qntx-1', severity: 'warn', context: { surface: 'qntx' }, title: 'the Node Agent is not in a turn in Claude Code, so there is no stream to tail', why: '', source: 'qntx' } },
    { key: 'k-old', count: 565437, first_seen: '2026-12-04T09:17:04Z', last_seen: '2026-12-08T11:47:16Z', error: {
        id: 'qntx-2', severity: 'warn', context: { surface: 'qntx' }, title: 'no comet of Ground-Institute/mycelia is kept', why: '', source: 'qntx' } },
];

const opened: string[] = [];
afterEach(() => {
    for (const id of opened.splice(0)) if (tray.has(id)) tray.remove(id);
    document.querySelectorAll('[data-element-id^="error-"]').forEach(e => e.remove());
});

describe('Tim: the day of each project, and what fires most', () => {
    test('a full project is drawn first with its +10, and +10 raises that project', async () => {
        const body = document.createElement('div');
        const raised: string[] = [];
        const drawn = drawSentryDay(body, async (project) => { raised.push(project); }, now);
        drawn.day(day);
        const projects = [...body.querySelectorAll('.sd-project')];
        expect(projects.map(p => p.querySelector('.sd-name')?.textContent)).toEqual(['qntx-app', 'qntx-go']);
        expect(projects[0]!.querySelector('.sd-took')?.textContent).toBe('173 of 100');
        expect(projects[1]!.querySelector('.sd-raise')).toBeNull();
        const press = projects[0]!.querySelector<HTMLButtonElement>('.sd-raise')!;
        expect(press.textContent).toContain('+10');
        press.click();
        await morphed();
        expect(raised).toEqual(['qntx-app']);
    });

    test('the errors seen today are drawn most counted first, with the month beside', () => {
        const body = document.createElement('div');
        const drawn = drawSentryDay(body, async () => {}, now);
        drawn.day(day);
        drawn.errors(rows, { shade: 3, sent: 233, per_month: 2000, projected: [2721] });
        expect([...body.querySelectorAll('.sd-error .sd-count')].map(c => c.textContent)).toEqual(['3,860', '8']);
        expect(body.querySelector('.sd-month')?.textContent).toBe('This month: 233 of 2000 sent to Sentry; at this pace, 2721 by its end.');
    });

    test('an error pressed is brought to that error element, whole, with its call chain', async () => {
        const body = document.createElement('div');
        document.body.appendChild(body);
        const drawn = drawSentryDay(body, async () => {}, now);
        drawn.errors(rows, null);
        opened.push('error-island-1797090510716-2');
        body.querySelector<HTMLButtonElement>('[data-key="k-island"]')!.click();
        await morphed();
        const element = document.querySelector<HTMLElement>('[data-element-id="error-island-1797090510716-2"]')!;
        expect(element).not.toBeNull();
        expect(element.dataset.form).toBe('window');
        expect(element.classList.contains('error-element')).toBe(true);
        expect(element.querySelector('.error-window-title')?.textContent).toBe('the node /api/phones did not answer with an Error');
        const said = element.querySelector('.error-window-body')?.textContent ?? '';
        expect(said).toContain('trace:\n  the app pressed /api/phones and was answered 503');
        expect(said).toContain('raw:   QNTX did not answer, and laye is still here: client error (Connect)');
        expect(said).toContain('at:    QNTX/WaitsNode.swift:372');
        expect(said).toContain('seen:  8 times, first 2026-12-12T09:52:42Z, last 2026-12-12T15:52:17Z');
        body.remove();
    });
});

// "With rows of most frequently firing errors"
// 「[Opus 5.5] A node that counts each day: the most fired today first, by today's count, whatever was counted before.」
describe('Tim: what fires most today', () => {
    const counted: Kept[] = [
        { ...rows[0]!, today: 8 },
        { ...rows[1]!, today: 40 },
        { ...rows[2]!, today: 0 },
        { ...rows[1]!, key: 'k-laye', count: 181, today: 181, error: { ...rows[1]!.error, title: '/api/collected: HTTP 500 laye answered /laye/collected/for 429 Too Many Requests: error code: 1015' } },
    ];

    test('ordered by today\'s count, and one that did not fire today is not drawn', () => {
        expect(firingOn('2026-12-12', counted).map(r => r.key)).toEqual(['k-laye', 'k-turn', 'k-island']);
    });

    test('the list says it is today\'s, each row its count today, and the detail says both', () => {
        const body = document.createElement('div');
        drawSentryDay(body, async () => {}, now).errors(counted, null);
        expect([...body.querySelectorAll('.sd-section')].at(-1)?.textContent).toBe('Errors firing today, most fired today first');
        expect([...body.querySelectorAll('.sd-count')].map(c => c.textContent)).toEqual(['181', '40', '8']);
        expect(detailOf(counted[1]!)).toContain('seen:  3,860 times');
        expect(detailOf(counted[1]!)).toContain('today: 40 times');
    });

    test('Jenny: a node that counts no day is said to, and its rows are by count since first seen', () => {
        const body = document.createElement('div');
        drawSentryDay(body, async () => {}, now).errors(rows, null);
        expect([...body.querySelectorAll('.sd-section')].at(-1)?.textContent).toBe('Errors seen today, most counted since first seen: this node counts no day');
        expect([...body.querySelectorAll('.sd-count')].map(c => c.textContent)).toEqual(['3,860', '8']);
    });
});

describe('Spike: what is not today, and what is pressed twice', () => {
    test('an error last seen another day is not drawn', () => {
        expect(firingOn('2026-12-12', rows).map(r => r.key)).toEqual(['k-turn', 'k-island']);
    });

    test('the same error pressed again is the one element', async () => {
        const body = document.createElement('div');
        document.body.appendChild(body);
        const drawn = drawSentryDay(body, async () => {}, now);
        drawn.errors(rows, null);
        opened.push('error-qntx-1');
        body.querySelector<HTMLButtonElement>('[data-key="k-turn"]')!.click();
        await morphed();
        body.querySelector<HTMLButtonElement>('[data-key="k-turn"]')!.click();
        await morphed();
        expect(document.querySelectorAll('[data-element-id="error-qntx-1"]').length).toBe(1);
        body.remove();
    });

    test('an error without a context is still said whole', () => {
        const bare: Kept = { key: 'k', count: 1, first_seen: 'a', last_seen: 'b', error: { title: 'bare', source: 'qntx-web' } };
        expect(detailOf(bare)).toContain('error: bare');
        expect(detailOf(bare)).toContain('source: qntx-web');
    });
});

describe('Jenny: what was not said, and the island\'s link', () => {
    test('what the node did not say is said in the element', () => {
        const body = document.createElement('div');
        const drawn = drawSentryDay(body, async () => {}, now);
        drawn.undone('/api/sentry/day: HTTP 503');
        drawn.unkept('/api/errors: HTTP 500');
        expect([...body.querySelectorAll('.sd-said')].map(s => s.textContent)).toEqual([
            "The projects' day was not read: /api/sentry/day: HTTP 503",
            "The node's errors were not read: /api/errors: HTTP 500",
        ]);
    });

    test('the island\'s link is this element, and no other link is', () => {
        expect(isSentryDayLink(['qntx://sentry-day'])).toBe(true);
        expect(isSentryDayLink(['qntx://error?e=abc'])).toBe(false);
        expect(isSentryDayLink(['qntx://sentry-dayx'])).toBe(false);
    });

    test('it is for whoever reaches the day, the raise, what is said of a project and the errors', () => {
        expect([...needs]).toEqual(['/api/sentry/day', '/api/sentry/raise', '/api/sentry/project', '/api/errors']);
    });
});

// "Tapping a project expands it"
// "In the expanded row, you can either pause sending to sentry for that project, set a different daily cap, add 10 to the current daily cap"
// 「[Opus 5.5] The element's numbers of 14 December 2026: qntx-go 76 of 100.」
describe('Tim: a project tapped opens with its levers', () => {
    const today: SentryDayRead = {
        day: '2026-12-14', raised_by: 10, projects: [
            { project: 'qntx-app', took: 0, per_day: 100, cap: 100, counted_by: 'sentry', full: false, paused: false },
            { project: 'qntx-go', took: 76, per_day: 100, cap: 100, counted_by: 'sentry', full: false, paused: false },
        ],
    };
    const rowOf = (body: HTMLElement, project: string) => body.querySelector<HTMLElement>(`.sd-project[data-project="${project}"]`)!;

    test('closed until tapped; tapped, today against its cap and three levers; tapped again, closed', () => {
        const body = document.createElement('div');
        drawSentryDay(body, async () => {}, now).day(today);
        expect(rowOf(body, 'qntx-go').querySelector('.sd-panel')).toBeNull();
        rowOf(body, 'qntx-go').querySelector<HTMLButtonElement>('.sd-head')!.click();
        const go = rowOf(body, 'qntx-go');
        expect([...go.querySelectorAll('.sd-scale span')].map(s => s.textContent)).toEqual(['76 today', 'cap 100']);
        expect([...go.querySelectorAll('.sd-label')].map(s => s.textContent)).toEqual(['Sending', 'Cap a day', 'Today only']);
        expect(go.querySelector<HTMLInputElement>('.sd-cap')!.value).toBe('100');
        expect(go.querySelector('.sd-raise')?.textContent).toContain('+10');
        expect(go.querySelector('.sd-said')).toBeNull();
        expect(rowOf(body, 'qntx-app').querySelector('.sd-panel')).toBeNull();
        go.querySelector<HTMLButtonElement>('.sd-head')!.click();
        expect(rowOf(body, 'qntx-go').querySelector('.sd-panel')).toBeNull();
    });

    test('Pause says paused of the project, and +10 raises it', async () => {
        const body = document.createElement('div');
        const said: unknown[] = [];
        const raised: string[] = [];
        drawSentryDay(body, async (project) => { raised.push(project); }, now, async (project, what) => { said.push({ project, ...what }); }).day(today);
        rowOf(body, 'qntx-go').querySelector<HTMLButtonElement>('.sd-head')!.click();
        const go = rowOf(body, 'qntx-go');
        go.querySelector<HTMLButtonElement>('[data-press="sentry-pause-qntx-go"]')!.click();
        go.querySelector<HTMLButtonElement>('.sd-raise')!.click();
        await morphed();
        expect(said).toEqual([{ project: 'qntx-go', paused: true }]);
        expect(raised).toEqual(['qntx-go']);
    });

    test('a cap typed and entered is said; the same cap, or none, is not', async () => {
        const body = document.createElement('div');
        document.body.appendChild(body);
        const said: unknown[] = [];
        drawSentryDay(body, async () => {}, now, async (project, what) => { said.push({ project, ...what }); }).day(today);
        rowOf(body, 'qntx-go').querySelector<HTMLButtonElement>('.sd-head')!.click();
        const cap = rowOf(body, 'qntx-go').querySelector<HTMLInputElement>('.sd-cap')!;
        for (const typed of ['150', '100', '0']) {
            cap.focus();
            cap.value = typed;
            cap.dispatchEvent(new Event('input'));
            cap.blur();
        }
        await morphed();
        expect(said).toEqual([{ project: 'qntx-go', per_day: 150 }]);
        body.remove();
    });

    test('Spike: paused, the row says paused, the lever Resume, and one line says nothing goes', () => {
        const body = document.createElement('div');
        const paused = { ...today, projects: [{ ...today.projects[1]!, paused: true }] };
        drawSentryDay(body, async () => {}, now).day(paused);
        expect(rowOf(body, 'qntx-go').querySelector('.sd-by')?.textContent).toBe('paused');
        rowOf(body, 'qntx-go').querySelector<HTMLButtonElement>('.sd-head')!.click();
        const go = rowOf(body, 'qntx-go');
        expect(go.querySelector('.sd-label')?.textContent).toBe('Paused');
        expect(go.querySelector('[data-press="sentry-pause-qntx-go"]')?.textContent).toContain('Resume');
        expect(go.querySelector('.sd-said')?.textContent).toBe('Nothing of qntx-go goes to Sentry until resumed.');
    });

    test('Spike: raised today, the meter and scale say the cap and what +10 added', () => {
        const body = document.createElement('div');
        const raised = { ...today, projects: [{ ...today.projects[1]!, took: 104, per_day: 110, cap: 100, full: false }] };
        drawSentryDay(body, async () => {}, now).day(raised);
        rowOf(body, 'qntx-go').querySelector<HTMLButtonElement>('.sd-head')!.click();
        const go = rowOf(body, 'qntx-go');
        expect([...go.querySelectorAll('.sd-scale span')].map(s => s.textContent)).toEqual(['104 today', 'cap 100 +10']);
        expect(go.querySelector<HTMLInputElement>('.sd-cap')!.value).toBe('100');
        expect(go.querySelector<HTMLElement>('.sd-raised')).not.toBeNull();
    });

    test('Jenny: a full project opens itself once, with its +10 in reach', () => {
        const body = document.createElement('div');
        const drawn = drawSentryDay(body, async () => {}, now);
        const full = { ...today, projects: [{ ...today.projects[1]!, took: 100, full: true }] };
        drawn.day(full);
        expect(rowOf(body, 'qntx-go').querySelector('.sd-raise')).not.toBeNull();
        rowOf(body, 'qntx-go').querySelector<HTMLButtonElement>('.sd-head')!.click();
        drawn.day({ ...full, projects: [{ ...full.projects[0]!, took: 101 }] });
        expect(rowOf(body, 'qntx-go').querySelector('.sd-panel')).toBeNull();
    });
});
