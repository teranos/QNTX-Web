// 「[Opus 5.6] The steps of story 40: from a node that belongs to nobody to the name it calls you by.」

import { expect, type Page } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

const { Given, When, Then } = createBdd();

type Box = { x: number; y: number; width: number; height: number };

const shot = (page: Page, what: string) =>
    `test-results/new-node/${what}-${page.context().browser()?.browserType().name()}-${page.viewportSize()?.width}.png`;

const NAME = 'Robin of the pond';

// 「[Opus 5.6] What the made-up node was told to call the person.」
const told = new WeakMap<Page, string[]>();

const nameField = (page: Page) => page.getByLabel('display name');
const question = (page: Page) => page.getByText('what should this node call you?');
const ground = (page: Page) => page.locator('.door-typed', { has: nameField(page) });
const goOn = (page: Page) => page.getByRole('button', { name: 'Continue' });

Given('a new node that belongs to nobody yet', async ({ page }) => {
    const says = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    const names: string[] = [];
    told.set(page, names);
    let proven = false;
    let collected = false;
    await page.route('**/setup', (route) => route.fulfill(says({ claimed: false, governed: true, methods: [{ provider: 'mastodon', label: 'Mastodon' }] })));
    await page.route('**/setup/claim', (route) => {
        proven = true;
        return route.fulfill(says({ authorize_url: `${new URL(page.url()).origin}/__mock__/mastodon` }));
    });
    await page.context().route('**/__mock__/mastodon', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>mastodon</title>yes' }));
    await page.route('**/auth/binding/result', (route) => {
        const binding = proven && !collected ? {
            claim: { peer_pubkey_hex: '00'.repeat(32), provider: 'mastodon', canonical_id: 'https://pond.example/@robin', issued_at: 1, expires_at: 9999999999 },
            signature_hex: '00'.repeat(64), signer_pubkey_hex: '00'.repeat(32),
        } : null;
        if (binding) collected = true;
        return route.fulfill(says({ binding }));
    });
    await page.route('**/auth/laye/challenge', (route) => route.fulfill(says({ challenge: 'c' })));
    await page.route('**/auth/laye/verify', (route) => route.fulfill(says({ did: '', admitted_as: 'https://pond.example/@robin', next: 'assert', user: 'US-ROBIN', name: '' })));
    await page.route('**/auth/login/begin', (route) => route.fulfill(says({ publicKey: { challenge: 'Yw', allowCredentials: [] } })));
    await page.route('**/auth/login/finish', (route) => route.fulfill(says({})));
    await page.route('**/auth/user/arrive', (route) => {
        const sent = route.request().postDataJSON() as { display_name: string };
        names.push(sent.display_name);
        return route.fulfill(says({ display_name: sent.display_name, name: sent.display_name }));
    });
    // 「[Opus 5.6] The finger on the sensor, which a browser under test has none of.」
    await page.addInitScript(() => {
        const bytes = () => new Uint8Array(32).fill(7).buffer;
        navigator.credentials.get = async () => ({
            id: 'made-up', rawId: bytes(), type: 'public-key',
            response: { authenticatorData: bytes(), clientDataJSON: bytes(), signature: bytes(), userHandle: null },
            getClientExtensionResults: () => ({ prf: { results: { first: bytes() } } }),
        }) as unknown as Credential;
    });
});

Given('a window of {int} by {int}', async ({ page }, width: number, height: number) => {
    await page.setViewportSize({ width, height });
});

When('I open it and press mastodon', async ({ page }) => {
    await page.goto('/__mock__/as/ROOT');
    await page.getByRole('button', { name: 'Mastodon' }).click({ timeout: 30_000 });
});

When('mastodon says who I am', async ({ page }) => {
    await expect(page.locator('.door-trace')).toContainText('identity proven', { timeout: 15_000 });
});

Then('I am asked what this node should call me', async ({ page }) => {
    await expect(question(page)).toBeVisible({ timeout: 45_000 });
    await page.screenshot({ path: shot(page, 'asked') });
});

// 「[Opus 5.6] Nothing lies over it, in the middle or at an edge, and the fractal is frosted behind it.」
Then('the field for my name is seen', async ({ page }) => {
    // 「[Opus 5.6] The question and the field without scrolling; the buttons may be scrolled to.」
    await expect(question(page)).toBeInViewport({ ratio: 1 });
    await expect(nameField(page)).toBeInViewport({ ratio: 1 });
    for (const part of [question(page), nameField(page), goOn(page), page.getByRole('button', { name: /^skip/ })]) {
        await part.scrollIntoViewIfNeeded();
        await expect(part).toBeInViewport({ ratio: .99 });
        expect(await part.evaluate((el) => {
            const at = el.getBoundingClientRect();
            return [[.5, .5], [.03, .5], [.97, .5], [.5, .15], [.5, .85]].every(([x, y]) => {
                const top = document.elementFromPoint(at.left + at.width * x!, at.top + at.height * y!);
                return top !== null && el.contains(top);
            });
        }), `nothing lies over ${await part.evaluate((el) => el.textContent || 'the field')}`).toBe(true);
    }
    const skip = (await page.getByRole('button', { name: /^skip/ }).boundingBox())!;
    const log = (await page.locator('.door-trace').boundingBox())!;
    expect(log.y >= skip.y + skip.height || log.x + log.width <= skip.x, 'and what the door did lies clear of it').toBe(true);
    const [door, fractal] = await Promise.all(['#door', '#door > .door-field'].map((part) => page.locator(part).boundingBox()));
    expect(fractal, 'the fractal fills the door').toEqual(door);
    const glass = await ground(page).evaluate((el) => {
        const style = getComputedStyle(el);
        return { frosted: style.backdropFilter.includes('blur'), dark: Number(style.backgroundColor.split(',')[3]?.replace(')', '')) };
    });
    expect(glass.frosted, 'the fractal is frosted behind it').toBe(true);
    expect(glass.dark, 'and dark enough to read on').toBeGreaterThanOrEqual(.6);
    expect(glass.dark, 'and it is glass').toBeLessThan(1);
});

// 「[Opus 5.6] Where a person looks for it: right under the question, saying what it is for, already waiting for the」
// 「[Opus 5.6] name, and above the button that sends it.」
Then('the field for my name is obvious', async ({ page }) => {
    const [asks, block, said, field, button] = await Promise.all([question(page), ground(page), page.getByText('display name', { exact: true }), nameField(page), goOn(page)]
        .map(async (part) => (await part.boundingBox())!)) as [Box, Box, Box, Box, Box];
    expect(block.y - (asks.y + asks.height), 'the question is right above it').toBeGreaterThanOrEqual(0);
    expect(block.y - (asks.y + asks.height), 'the question is right above it').toBeLessThan(20);
    expect(field.y - (said.y + said.height), 'what it is for is right above it').toBeGreaterThanOrEqual(-1);
    expect(field.y - (said.y + said.height), 'what it is for is right above it').toBeLessThan(20);
    expect(field.y + field.height, 'it is above the button').toBeLessThanOrEqual(button.y);
    expect(Math.abs(block.x - button.x), 'in line with the button').toBeLessThan(3);
    expect(Math.abs(block.width - button.width), 'and as wide').toBeLessThan(6);
    await expect(nameField(page), 'and it waits for the name').toBeFocused();
});

// 「[Opus 5.6] A press where the field is drawn, as a hand gives it: what lies over the field takes it instead.」
When('I click the field and type my name', async ({ page }) => {
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await question(page).scrollIntoViewIfNeeded();
    await nameField(page).scrollIntoViewIfNeeded();
    const box = (await nameField(page).boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(nameField(page)).toBeFocused();
    await page.keyboard.type(NAME);
    await expect(nameField(page)).toHaveValue(NAME);
    await page.screenshot({ path: shot(page, 'typed') });
});

When('I press continue', async ({ page }) => {
    await goOn(page).click();
});

Then('the node calls me by that name', async ({ page }) => {
    await expect.poll(() => told.get(page)).toEqual([NAME]);
});

Then('I am through the door', async ({ page }) => {
    await expect(question(page)).toBeHidden({ timeout: 10_000 });
    await expect(page.locator('#door')).not.toBeInViewport({ timeout: 10_000 });
});
