// 「[Fable 5.2] The steps of story 38: Usage in the app, and the screen that was approved (stories/approved/usage.html), box for box.」

import { pathToFileURL } from 'node:url';
import { expect, type Page } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

const { Given, When, Then } = createBdd();

const APPROVED = pathToFileURL('stories/approved/usage.html').href;
const NOW = Date.UTC(2026, 11, 17, 10, 57);
const NEW_YEAR = '2027-01-01T00:00:00Z';
const none = Array<number>(24).fill(0);

// 「[Fable 5.2] What the approved screen shows, as the node says it.」
const billedOf = (hours: number[]) => hours.reduce((a, b) => a + b, 0) * .006;
const grove = {
    repo: 'abcd-nl/grove', name: 'grove', billed: 3.49, each: 3, ceiling: 3, hit: true, paused: false,
    hours: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 37, 213, 0, 88, 132, 60, 0, 0, 0, 0, 0, 4, 84, 190],
    per_day: 4.848,
    jobs: [{ name: 'build', billed: 1.88, runs: 10, longest: 49 }, { name: 'grove, as a tree a machine is put', billed: 1.6, runs: 6, longest: 61 }],
};
const quiet = (name: string, billed: number, hours: number[]) => ({ repo: `abcd-nl/${name}`, name, billed, each: 3, ceiling: 3, hit: false, paused: false, hours, per_day: billedOf(hours), jobs: [] });
const billedNothing = (name: string, gross: number) => ({ name, billed: 0, gross, max: null, per_day: 0, until: NEW_YEAR, repos: [] });
const gitHub = (of: Partial<typeof grove>, perDay: number) => ({
    each: 3, gives: 0.5, until: '2026-12-21T00:00:00Z',
    owners: [
        {
            name: 'abcd-nl', billed: 3.98, gross: 9, max: 20, per_day: perDay, until: NEW_YEAR,
            repos: [
                { ...grove, ...of },
                quiet('shelf', 0.45, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 38, 70, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 0]),
                quiet('q.abcd.nl', 0.04, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
            ],
        },
        billedNothing('orchard', 100), billedNothing('Meadow-Institute', 200),
    ],
});
const week = '2026-12-19T19:00:00Z';
const claude = {
    windows: [
        { name: 'All models', used: 9, per_day: 9, baseline: 5, until: week, hours: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 1] },
        { name: 'Fable', used: 9, per_day: 9, baseline: 14, until: week, hours: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 4, 2] },
    ],
    logins: [
        { namespace: 'shed', by: 'Spike', mail: 'spike@example.com', ends: '2026-12-14T08:05:00Z', act: true },
        { namespace: 'garden', by: 'Tim', mail: 'tim@example.com', ends: '2026-12-19T22:16:00Z', act: true },
        { namespace: 'orchard', by: 'Tim', mail: 'tim@example.com', ends: '2027-11-02T09:30:00Z', act: false },
    ],
};
const project = (name: string, hours: number[]) => ({ project: name, took: 5, per_day: 100, cap: 100, full: false, paused: false, hours });
const sentry = {
    took: 1259, of: 2000, until: '2027-01-11T00:00:00Z', raised_by: 10,
    projects: [project('qntx-go', [0, 0, 0, 1, 3, 0, 0, 0, 1, 0, 1, 1, 1, 7, 3, 1, 0, 0, 1, 0, 4, 1, 0, 0]), project('qntx-app', none), project('qntx-island', none)],
};
const fired: Array<[string, number]> = [
    ['no installation of the App was found for orchard/ground', 602], ['no vault backs memory on this node', 118],
    ['Resource not accessible by integration', 107], ['no peer is called k', 60], ['K did not answer', 16],
];
const errors = {
    count: fired.length,
    errors: fired.map(([title, today]) => ({
        key: title, count: today, today, project: 'qntx-go', first_seen: '2026-12-16T09:00:00Z', last_seen: '2026-12-17T10:00:00Z',
        error: { id: title, severity: 'error', title, why: '', context: { surface: 'qntx' }, source: 'qntx' },
    })),
};

const approvedOf = new WeakMap<Page, Page>();

/** 「[Fable 5.2] Every box seen, from the first title on: what it is, what it says, where it stands, and how it is drawn.」 */
const boxes = (page: Page, where: string) => page.locator(where).evaluate((root) => {
    const first = root.querySelector('h2')!.getBoundingClientRect();
    const KINDS = ['source', 'name', 'row', 'head', 'graph', 'num', 'limit', 'why', 'one', 'four', 'a', 'd', 'bc', 'value', 'set', 'more', 'who', 'stamp', 'expired', 'expiring', 'valid', 'wasted'];
    const STANDS = ['width', 'height', 'inline-size', 'block-size', 'perspective-origin', 'transform-origin', 'grid-template-columns', 'grid-template-rows'];
    const seen: Array<{ is: string; drawn: string[] }> = [];
    const place: number[][] = [];
    for (const el of root.querySelectorAll<HTMLElement>('h2, section, div, button, label, span, svg, svg *, input')) {
        const at = el.getBoundingClientRect();
        if (el.closest('[inert]') || (at.height === 0 && !(el instanceof SVGElement))) continue;
        const kind = KINDS.filter(one => el.classList.contains(one)).join('.') || el.tagName.toLowerCase();
        if (kind === 'div') continue;
        const is = getComputedStyle(el);
        const says = el.children.length === 0 ? (el instanceof HTMLInputElement ? el.value : el.textContent ?? '').trim() : '';
// 「[Fable 5.2] Every property there is, but for those that say where it stands or whose tag it is: place holds the first.」
        const drawn = [...is].filter(one => !one.startsWith('--') && !STANDS.includes(one)).map(one => `${one}: ${is.getPropertyValue(one)}`);
        // 「[Fable 5.2] The block behind a sparkline is its ::before, the stripes its ::after, and a line is where its points are.」
        for (const of of ['::before', '::after']) {
            const behind = getComputedStyle(el, of);
            for (const one of ['content', 'background-color', 'background-image', 'opacity', 'top', 'left', 'border-top-left-radius']) drawn.push(`${of} ${one}: ${behind.getPropertyValue(one)}`);
        }
        if (el instanceof SVGElement) {
            for (const one of ['viewBox', 'preserveAspectRatio', 'x1', 'x2', 'y1', 'y2', 'points', 'd']) {
                const said = el.getAttribute(one);
                if (said !== null) drawn.push(`${one}: ${said}`);
            }
        }
        seen.push({ is: `${kind} ${says}`.trim(), drawn });
        place.push([at.left - first.left, at.top - first.top, at.width, at.height]);
    }
    return { seen, place };
});

Given(/^I am ROOT on the mock, on a (phone|desktop)$/, async ({ page }, screen: string) => {
    await page.setViewportSize(screen === 'phone' ? { width: 393, height: 852 } : { width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.setFixedTime(NOW);
    let github = gitHub({}, 0.72);
    await page.route('**/i/reaches**', route => route.fulfill({ json: { paths: new URL(route.request().url()).searchParams.get('paths')!.split(',') } }));
    await page.route('**/api/usage', route => route.fulfill({ json: { github, claude } }));
    const paused = new Set<string>();
    await page.route('**/api/usage/sentry', route => route.fulfill({ json: { ...sentry, projects: sentry.projects.map(one => ({ ...one, paused: paused.has(one.project) })) } }));
    await page.route('**/api/sentry/project', (route) => {
        paused.add((route.request().postDataJSON() as { project: string }).project);
        return route.fulfill({ json: {} });
    });
    await page.route('**/api/agents/garden/login', route => route.fulfill({ json: { signed_in: true, url: 'https://claude.com/' } }));
    await page.route('**/api/errors', route => route.fulfill({ json: errors }));
    await page.route('**/api/usage/repo', (route) => {
        const said = route.request().postDataJSON() as { give?: boolean; paused?: boolean; each?: number };
        const was = github.owners[0]!.repos[0]!;
        const each = said.each ?? was.each, ceiling = each + was.ceiling - was.each + (said.give ? 0.5 : 0);
        const paused = said.give ? false : said.paused ?? was.paused, hit = was.billed >= ceiling;
        github = gitHub({ each, ceiling, hit, paused }, hit || paused ? 0.72 : 5.57);
        return route.fulfill({ json: github });
    });
    await page.route('**/api/usage/limit', (route) => {
        const said = route.request().postDataJSON() as { owner?: string; max?: number };
        github = { ...github, owners: github.owners.map(one => one.name === said.owner && one.max !== null && said.max !== undefined ? { ...one, max: said.max } : one) };
        return route.fulfill({ json: github });
    });
    await page.goto('/__mock__/as/ROOT');
    await expect(page.locator('#who-picture')).toBeAttached();
});

When('I open Usage, and the approved screen beside it', async ({ page }) => {
    const button = page.locator('[data-element-id="usage-element"]');
    await button.waitFor({ state: 'attached' });
    await button.evaluate(el => (el as HTMLElement).click());
    await expect(page.locator('.phone .row').first()).toBeVisible();
    await expect(page.locator('.phone h2')).toHaveCount(3);
    await expect(page.locator('.phone .source')).toHaveCount(5);
    const approved = await page.context().newPage();
    // 「[Fable 5.2] Its screen is as wide as Usage is: 393 and the 16 the page keeps at each side.」
    await approved.setViewportSize({ width: 425, height: 900 });
    await approved.emulateMedia({ reducedMotion: 'reduce' });
    await approved.goto(APPROVED);
    approvedOf.set(page, approved);
    // 「[Fable 5.2] To the window's edges: what surrounds Usage adds nothing of its own.」
    const inset = (of: Page, outer: string, inner: string) => of.evaluate(([o, i]) => {
        const all = (q: string, from: Document | ShadowRoot): HTMLElement | null =>
            from.querySelector<HTMLElement>(q) ?? [...from.querySelectorAll('*')].reduce<HTMLElement | null>((got, el) => got ?? (el.shadowRoot ? all(q, el.shadowRoot) : null), null);
        const around = all(o!, document)!.getBoundingClientRect(), source = all(i!, document)!.getBoundingClientRect();
        return [source.left - around.left, around.right - source.right].map(n => Math.round(n));
    }, [outer, inner]);
    const asApproved = await inset(approved, '.screen', '.source');
    expect(asApproved).toEqual([11, 11]);
    expect(await inset(page, '[data-element-id="usage-element"] .content-area', '.phone .source')).toEqual(asApproved);
});

async function pressBoth(page: Page, what: string, nth = 0): Promise<void> {
    for (const [on, where] of [[page, '.phone'], [approvedOf.get(page)!, '#usage']] as const) {
        await on.locator(`${where} ${what}`).nth(nth).click();
    }
}

When('I open the repository at its ceiling', ({ page }) => pressBoth(page, 'button.head'));
When('I press Pause on it', ({ page }) => pressBoth(page, '.row .d'));
When(/^I press \+\$0\.50 on it$/, ({ page }) => pressBoth(page, '.row .a'));
When('I press Resume on it', ({ page }) => pressBoth(page, '.row .d'));
When(/^I say it may have \$(.+) a week$/, async ({ page }, dollars: string) => {
    for (const [on, where] of [[page, '.phone'], [approvedOf.get(page)!, '#usage']] as const) {
        const own = on.locator(`${where} .row .bc input`).first();
        await own.fill(dollars);
        await own.press('Tab');
    }
});
When(/^I open (\S+)$/, ({ page }, owner: string) => pressBoth(page, `button.name:has-text("${owner}")`));
When(/^I say (\S+) may have \$(.+) a month$/, async ({ page }, owner: string, dollars: string) => {
    for (const [on, where] of [[page, '.phone'], [approvedOf.get(page)!, '#usage']] as const) {
        const most = on.locator(`${where} .source:has(button.name:has-text("${owner}")) .set input`).first();
        await most.fill(dollars);
        await most.press('Tab');
    }
});
// 「[Opus 5.5] Mac runs a day and Longest job stand under it on the approved screen and are not yet in Usage: what is」
// 「[Opus 5.5] compared there is the month's max, and what the organization says of it.」
Then(/^its month's max says (.+), as approved$/, async ({ page }, dollars: string) => {
    const said = async (on: Page, where: string) => {
        const source = on.locator(`${where} .source`).first();
        await expect(source.locator('.set input').first()).toHaveValue(dollars);
        return [await source.locator('button.name').textContent(), await source.locator('.set').first().locator('span').first().textContent()];
    };
    expect(await said(page, '.phone')).toEqual(await said(approvedOf.get(page)!, '#usage'));
});
When('I open what is billed nothing', ({ page }) => pressBoth(page, 'button.more'));
When('I open the Sentry project that errors', ({ page }) => pressBoth(page, '.source:has(.name:has-text("Errors")) button.head'));
When('I press Pause on the Sentry project', ({ page }) => pressBoth(page, '.source:has(.name:has-text("Errors")) .row:has(.head[aria-expanded=true]) .d'));

When('I expand Claude Code', ({ page }) => pressBoth(page, 'button.name:has-text("Week")'));
When('I press Namespace logins', ({ page }) => pressBoth(page, '.logins > button.set'));
When('I tap garden', ({ page }) => pressBoth(page, '.logins button.head:has-text("garden")'));
When('I press Log in on garden', async ({ page }) => {
    await pressBoth(page, '.logins .row:has(.head[aria-expanded=true]) .d');
    await expect(page.locator('.phone .logins a')).toHaveAttribute('href', 'https://claude.com/');
});

Then('every box is as approved', async ({ page }) => {
    const approved = approvedOf.get(page)!;
    // 「[Fable 5.2] A colour passes over a third of a second; what is compared is what is at rest.」
    let before = '';
    await expect.poll(async () => {
        const now = JSON.stringify([await boxes(page, '.phone'), await boxes(approved, '#usage')]);
        const rests = now === before;
        before = now;
        return rests;
    }, { intervals: [400], timeout: 30_000 }).toBe(true);
    const [is, was] = [await boxes(page, '.phone'), await boxes(approved, '#usage')];
    expect(is.seen.map(one => one.is)).toEqual(was.seen.map(one => one.is));
    const otherwise = was.seen.flatMap((one, i) => one.drawn.filter(said => !is.seen[i]!.drawn.includes(said))
        .map(said => `${one.is}: ${said} became ${is.seen[i]!.drawn.find(now => now.startsWith(`${said.split(':')[0]}:`)) ?? 'nothing'}`));
    expect(otherwise).toEqual([]);
    const moved = was.place.flatMap((at, i) => at.some((n, side) => Math.abs(n - is.place[i]![side]!) > 0.5)
        ? [`${was.seen[i]!.is}: ${at.map(n => n.toFixed(1)).join(' ')} became ${is.place[i]!.map(n => n.toFixed(1)).join(' ')}`] : []);
    expect(moved, 'left, top, width, height').toEqual([]);
});
