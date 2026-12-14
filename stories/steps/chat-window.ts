// The steps of a chat in its window, walked against the mock as ROOT.

import { expect, type Page } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

const { Given, When, Then } = createBdd();

/** The mock's session said many times over, so the chat has more than fits. */
async function aLongSession(page: Page): Promise<void> {
    await page.route('**/api/agent/session*', async (route) => {
        const response = await route.fetch();
        const many = (held: unknown): unknown => {
            if (Array.isArray(held) && held.length > 0) return Array.from({ length: 60 }, () => held).flat();
            if (held && typeof held === 'object') {
                const each = held as Record<string, unknown>;
                for (const key of Object.keys(each)) each[key] = many(each[key]);
            }
            return held;
        };
        await route.fulfill({ response, json: many(await response.json()) });
    });
}

/** The corner of the window the chat is in. */
const cornerOfTheChat = (page: Page) => page.locator('.content-area.chat').last()
    .locator('xpath=ancestor::*[./*[contains(@class, "resize-handle")]][1]/*[contains(@class, "resize-handle")]');

const below = (el: Element) => el.scrollHeight - el.scrollTop - el.clientHeight;

Given('I am ROOT with a long chat with the Node Agent open', async ({ page }) => {
    await aLongSession(page);
    await page.goto('/__mock__/as/ROOT');
    await page.locator('.sidebar-button', { hasText: 'Agents' }).click();
    await page.locator('.sidebar-level-row', { hasText: 'Node Agent' }).click();
    await expect(page.locator('.claude-says')).toBeVisible();
    await expect.poll(() => page.locator('.chat-scroll').evaluate(el => el.scrollHeight > el.clientHeight + 40)).toBe(true);
});

Then('it stands at its newest message, and stays there', async ({ page }) => {
    const scroll = page.locator('.chat-scroll');
    await expect.poll(() => scroll.evaluate(below)).toBeLessThan(8);
    // A read comes after the first: it does not put the chat back where it stood.
    await page.waitForTimeout(2500);
    expect(await scroll.evaluate(below)).toBeLessThan(8);
});

Then('I can press a harness from there', async ({ page }) => {
    await page.locator('.agents-tab', { hasText: 'codex' }).click();
    await expect(page.locator('.agents-tab-on')).toHaveText('codex');
});

When('I drag the corner of its window smaller', async ({ page }) => {
    const corner = cornerOfTheChat(page);
    // A window arrives animated, and takes its place once what it holds is drawn:
    // its corner is pressed where it has stayed.
    let was = '';
    let stayed = 0;
    await expect.poll(async () => {
        const now = JSON.stringify(await corner.boundingBox());
        stayed = now === was ? stayed + 1 : 0;
        was = now;
        return stayed;
    }, { intervals: [250] }).toBeGreaterThanOrEqual(3);
    const size = () => corner.evaluate(e => {
        const box = (e.parentElement as HTMLElement).getBoundingClientRect();
        return { width: box.width, height: box.height };
    });
    const before = await size();
    const at = await corner.boundingBox();
    if (!at) throw new Error('the window has no corner');
    await page.mouse.move(at.x + 8, at.y + 8);
    await page.mouse.down();
    await page.mouse.move(at.x - 92, at.y - 192, { steps: 8 });
    await page.mouse.up();
    // It takes the size it was dragged to: pressed for real, it collapsed under the press.
    const after = await size();
    expect(Math.abs(after.width - (before.width - 100))).toBeLessThan(4);
    expect(Math.abs(after.height - (before.height - 200))).toBeLessThan(4);
});

Then('what I say to it stays in the window, and the transcript scrolls inside', async ({ page }) => {
    const window = await cornerOfTheChat(page).boundingBox();
    const says = await page.locator('.claude-says').boundingBox();
    if (!window || !says) throw new Error('the window or what is said to it is not drawn');
    expect(says.y + says.height).toBeLessThanOrEqual(window.y + window.height);
    await expect.poll(() => page.locator('.chat-scroll').evaluate(el => el.clientHeight > 0 && el.scrollHeight > el.clientHeight)).toBe(true);
});

Given('I am ROOT on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // The page is up: it says it feels ROOT's shake (<html data-shake="felt">, ts/shake.ts), and an
    // element is on screen to talk to. A shake while it is still starting reaches no listener, or finds nothing in front.
    await page.goto('/__mock__/as/ROOT');
    await expect(page.locator('html[data-shake="felt"]')).toBeAttached({ timeout: 15_000 });
    await expect(page.locator('[data-element-id][data-form="canvasPlaced"]').first()).toBeVisible();
});

When('I shake it', async ({ page }) => {
    // 「[Fable 5.1] The phone's shake is one event on the page (ts/shake.ts); the MOCK element's press raises the same one,」
    // 「[Fable 5.1] and on a phone the Node Room, which the App opens into, stands in front of that press.」
    await page.evaluate(() => { window.dispatchEvent(new Event('qntx-shake')); });
    // 「[Opus 5.5] The first shake of an element asks: continue its chat, or a new one with its one agent (ts/shake.ts).」
    const choices = page.locator('.shake-choices');
    await expect(choices.locator('button').first()).toBeVisible();
    const goOn = choices.getByRole('button', { name: 'Continue the chat', exact: true });
    if (await goOn.count()) await goOn.click();
    else await choices.getByRole('button', { name: 'New chat' }).click();
});

Then('the screenshot is in the chat, and what I say to it stays on the screen', async ({ page }) => {
    await expect(page.locator('.claude-attached img').last()).toBeVisible();
    const says = await page.locator('.claude-says').last().boundingBox();
    if (!says) throw new Error('what is said to it is not drawn');
    expect(says.y + says.height).toBeLessThanOrEqual(844);
});

// "How could I prove that it's taking x amount of time before I even get to see the chat transcript?"
// 「[Opus 5.5] What the chat said of its opening, as the page logs it (@teranos/elements, content/opening.ts).」
const openings = new WeakMap<Page, Array<{ level: string; text: string }>>();

Given('the node takes 3 seconds to give the transcript', async ({ page }) => {
    await page.route('**/api/agent/session*', async (route) => {
        await new Promise((done) => setTimeout(done, 3000));
        await route.fallback();
    });
});

/** What the page says of its openings, from now on. */
function listen(page: Page): void {
    const said: Array<{ level: string; text: string }> = [];
    openings.set(page, said);
    page.on('console', (message) => {
        if (message.text().includes('[Opened] ') || message.text().includes('[Opening] ')) said.push({ level: message.type(), text: message.text() });
    });
}

When('I open the chat with the Node Agent', async ({ page }) => {
    listen(page);
    await page.locator('.sidebar-button', { hasText: 'Agents' }).click();
    await page.locator('.sidebar-level-row', { hasText: 'Node Agent' }).click();
});

When('I open the chat with the agent of {string}', async ({ page }, called: string) => {
    listen(page);
    await page.locator('.sidebar-button', { hasText: 'Agents' }).click();
    await page.locator('.sidebar-level-row', { hasText: called }).click();
});

/** The one line the chat said once it was open, when it has. */
async function theOpening(page: Page, of = 'chat:'): Promise<{ level: string; text: string }> {
    const said = openings.get(page)!;
    await expect.poll(() => said.some((line) => line.text.includes(`[Opened] ${of}`)), { timeout: 15000 }).toBe(true);
    return said.find((line) => line.text.includes(`[Opened] ${of}`))!;
}

/** From and to of a step the opening said, in ms from the press. */
function stepOf(opening: string, what: string): { from: number; to: number } | undefined {
    const found = new RegExp(`[:,] ${what} (\\d+)–(\\d+)`).exec(opening);
    return found ? { from: Number(found[1]), to: Number(found[2]) } : undefined;
}

const tookOf = (opening: string) => Number(/ in (\d+)ms:/.exec(opening)![1]);

Then('it says how long it took to open, and each thing it waited on', async ({ page }) => {
    const opening = await theOpening(page);
    expect(opening.level).toBe('log');
    for (const step of ['morph', 'body', 'harnesses', 'who answers', 'transcript']) expect(opening.text).toContain(`${step} `);
    const took = Number(/ in (\d+)ms:/.exec(opening.text)![1]);
    // 「[Opus 5.5] The element carries it too, for whoever looks at it.」
    await expect(page.locator('[data-element-id^="chat:"]').last()).toHaveAttribute('data-opened', String(took));
});

Then('the chat shows nothing of it, as everything took under a second', async ({ page }) => {
    const opening = (await theOpening(page)).text;
    expect(tookOf(opening)).toBeLessThan(1000);
    await expect(page.locator('[data-element-id^="chat:"]').last().locator('.claude-opened')).toHaveCount(0);
    await expect(page.locator('[data-element-id^="opened-"]')).toHaveCount(0);
});

// "otherwise show but able to dismiss, so a nice transparent sacred error window element, like the canvas placed one"
// "THIS IS CANCER" / "THIS WAS NEVER AGREED TO": inside the chat, in context, and no element of its own.
Then('the chat shows it as an error window inside it, which I can dismiss', async ({ page }) => {
    const chat = page.locator('[data-element-id^="chat:"]').last();
    const shown = chat.locator('.claude-opened .error-window');
    await expect(shown).toBeVisible({ timeout: 15000 });
    await expect(shown).toHaveAttribute('data-severity', 'warn');
    await expect(page.locator('[data-element-id^="opened-"]')).toHaveCount(0);
    const title = (await shown.locator('.error-window-title').textContent()) ?? '';
    expect(title.startsWith('opened in ') && title.endsWith(' s')).toBe(true);
    await expect(shown.locator('.error-window-body')).toContainText('transcript ');
    await shown.locator('button[title="Dismiss"]').click();
});

// "WHEN YOU DISMISS IT, ITS NOT DISMISSED, IT REMAINS" / "THERE WAS STILL A LINE TO GET IT BACK"
Then('once dismissed, nothing of it is left', async ({ page }) => {
    const chat = page.locator('[data-element-id^="chat:"]').last();
    await expect(chat.locator('.claude-opened')).toHaveCount(0);
    await expect(chat).not.toContainText('opened in');
    await expect(page.locator('[data-element-id^="opened-"]')).toHaveCount(0);
    await expect(page.locator('.dot', { hasText: '⚠' })).toHaveCount(0);
});

Then('it says it took longer to open than it should, and that the transcript is what it waited on', async ({ page }) => {
    const said = openings.get(page)!;
    // 「[Opus 5.5] At the limit, while it is still waiting.」
    await expect.poll(() => said.find((line) => line.text.includes('[Opening] chat:'))?.text ?? '', { timeout: 15000 }).toContain('transcript');
    const opening = await theOpening(page);
    expect(opening.level).toBe('warning');
    const transcript = / transcript (\d+)–(\d+)/.exec(opening.text)!;
    expect(Number(transcript[2]) - Number(transcript[1])).toBeGreaterThanOrEqual(3000);
});

Given("the node offers the Node Agent's harness only once it has arrived", async ({ page }) => {
    // 「[Opus 5.5] Asked within a second of first being asked, nothing is offered yet, claude arriving: the chat asks again 5s later.」
    let first: number | undefined;
    await page.route((url) => url.pathname === '/api/agent' && !url.searchParams.has('harness'), async (route) => {
        first ??= Date.now();
        if (Date.now() - first < 1000) return route.fulfill({ json: { arriving: ['claude'] } });
        await route.fallback();
    });
});

Then('it says it was open only once the chat was drawn, the harness\'s arrival among what it waited on', async ({ page }) => {
    const opening = (await theOpening(page)).text;
    const harnesses = stepOf(opening, 'harnesses')!;
    expect(harnesses.to - harnesses.from).toBeGreaterThanOrEqual(5000);
    expect(stepOf(opening, 'transcript')).toBeDefined();
});

Given('the node takes 4 seconds to give the transcript in claude', async ({ page }) => {
    await page.route((url) => url.pathname === '/api/agent/session' && url.searchParams.get('harness') === 'claude', async (route) => {
        await new Promise((done) => setTimeout(done, 4000));
        await route.fallback().catch(() => {});
    });
});

When('I press codex before claude has answered', async ({ page }) => {
    await page.locator('.agents-tab', { hasText: 'codex' }).click();
});

Then('it says it was open once codex had answered, and not what claude still waits on', async ({ page }) => {
    const opening = (await theOpening(page)).text;
    expect(tookOf(opening)).toBeLessThan(4000);
});

Given('the node takes 3 seconds to say an element agent has no sessions', async ({ page }) => {
    await page.route((url) => /^\/api\/elements\/[^/]+\/sessions$/.test(url.pathname), async (route) => {
        await new Promise((done) => setTimeout(done, 3000));
        await route.fulfill({ json: { agent: '', sessions: [] } }).catch(() => {});
    });
});

Then('it says the sessions are among what it waited on, for as long as it waited', async ({ page }) => {
    const opening = (await theOpening(page)).text;
    const sessions = stepOf(opening, 'sessions')!;
    expect(sessions).toBeDefined();
    expect(sessions.to - sessions.from).toBeGreaterThanOrEqual(3000);
});

Given('the node takes 2 seconds to give the canvas', async ({ page }) => {
    await page.route((url) => url.pathname.startsWith('/api/canvas'), async (route) => {
        await new Promise((done) => setTimeout(done, 2000));
        await route.fallback().catch(() => {});
    });
});

When('I open, as ROOT, a link naming a token', async ({ page }) => {
    listen(page);
    await page.goto('/__mock__/as/ROOT');
    await page.goto('/?token=tok-1');
});

Then('the token says how long it took to open', async ({ page }) => {
    const opening = (await theOpening(page, 'token-element-tok-1')).text;
    expect(tookOf(opening)).toBeGreaterThan(0);
});

Given('the node takes 3 seconds to say who answers in claude alone', async ({ page }) => {
    await page.route((url) => url.pathname === '/api/agent' && url.searchParams.get('harness') === 'claude', async (route) => {
        await new Promise((done) => setTimeout(done, 3000));
        await route.fallback().catch(() => {});
    });
});

Then('it says it was open without asking again who answers, the transcript asked as soon as the tabs were known', async ({ page }) => {
    const opening = (await theOpening(page)).text;
    // 「[Opus 5.5] The tabs asked am in every harness: claude's answer was in it.」
    expect(tookOf(opening)).toBeLessThan(3000);
    const harnesses = stepOf(opening, 'harnesses')!;
    const transcript = stepOf(opening, 'transcript')!;
    expect(transcript.from - harnesses.to).toBeLessThan(100);
});
