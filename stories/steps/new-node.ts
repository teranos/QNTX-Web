// 「[Fable 5.2] The steps of story 40: from a node that belongs to nobody, through its two questions, and in.」

import { expect, type Page } from '@playwright/test';
import { createBdd } from 'playwright-bdd';
import { PEOPLE } from '../../mock/world';

const { Given, When, Then } = createBdd();

// 「[Fable 5.2] Who mastodon says they are: an actor's address, as ActivityPub gives it.」
const WHO = 'https://pond.test/users/spike';

// 「[Fable 5.2] The Mock's own Spike is who arrives: their name, and the address their account has.」
const address = PEOPLE.USER.accounts[0]?.handle;
if (!address) throw new Error("the Mock's Spike has no address to arrive with");
const MINE = { name: PEOPLE.USER.name, email: address };

// 「[Fable 5.2] What the made-up node was told, a body for each time it was told.」
const told = new WeakMap<Page, unknown[]>();

const plate = (page: Page) => page.locator('#door .door-plate');
const theField = (page: Page) => plate(page).locator('input');
const theButton = (page: Page) => plate(page).getByRole('button');

Given('a new node that belongs to nobody yet', async ({ page }) => {
    // 「[Fable 5.2] The mock answers as somebody; that the node is nobody's is this Given's, as story 39 says its own.」
    const says = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    const bodies: unknown[] = [];
    told.set(page, bodies);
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
            claim: { peer_pubkey_hex: '00'.repeat(32), provider: 'mastodon', canonical_id: WHO, issued_at: 1, expires_at: 9999999999 },
            signature_hex: '00'.repeat(64), signer_pubkey_hex: '00'.repeat(32),
        } : null;
        if (binding) collected = true;
        return route.fulfill(says({ binding }));
    });
    await page.route('**/auth/laye/challenge', (route) => route.fulfill(says({ challenge: 'c' })));
    await page.route('**/auth/laye/verify', (route) => route.fulfill(says({ did: '', admitted_as: WHO, next: 'assert', user: 'US-ROBIN', name: '' })));
    await page.route('**/auth/login/begin', (route) => route.fulfill(says({ publicKey: { challenge: 'Yw', allowCredentials: [] } })));
    await page.route('**/auth/login/finish', (route) => route.fulfill(says({})));
    await page.route('**/auth/user/arrive', (route) => {
        const sent = route.request().postDataJSON() as { display_name?: string };
        bodies.push(sent);
        return route.fulfill(says({ name: sent.display_name ?? 'root' }));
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

When('I open it and press mastodon', async ({ page }) => {
    await page.goto('/__mock__/as/ROOT');
    await page.getByRole('button', { name: 'Mastodon' }).click({ timeout: 30_000 });
});

When('mastodon says who I am', async ({ page }) => {
    await expect(page.locator('.door-trace')).toContainText('identity proven', { timeout: 15_000 });
});

Then('I am asked {string}', async ({ page }, question: string) => {
    await expect(page.locator('.door-say')).toHaveText(question, { timeout: 45_000 });
    await expect(page.locator('.door-say')).toBeInViewport({ ratio: 1 });
});

// "next one is mail"
Then('I am asked for my email', async ({ page }) => {
    await expect(plate(page).locator('label > span')).toHaveText('email');
    await expect(theField(page)).toHaveAttribute('type', 'email');
});

// "there is 1 button, 1 action per screen"
Then('there is one field and one button', async ({ page }) => {
    await expect(theField(page)).toHaveCount(1);
    await expect(theButton(page)).toHaveCount(1);
});

// 「[Fable 5.2] Whole in the window, and at its middle and near each edge it is the field itself a press would land on.」
Then('the field is seen', async ({ page }) => {
    await expect(theField(page)).toBeInViewport({ ratio: 1 });
    expect(await theField(page).evaluate((el) => {
        const at = el.getBoundingClientRect();
        return [[.5, .5], [.03, .5], [.97, .5], [.5, .15], [.5, .85]]
            .every(([x, y]) => document.elementFromPoint(at.left + at.width * x!, at.top + at.height * y!) === el);
    }), 'nothing lies over the field').toBe(true);
});

// 「[Fable 5.2] Where a person looks for it: what it is for stands right above it, its one button right under it,」
// 「[Fable 5.2] in line and as wide, and it already waits for the answer.」
Then('the field is obvious', async ({ page }) => {
    const caption = (await plate(page).locator('label > span').boundingBox())!;
    const field = (await theField(page).boundingBox())!;
    const button = (await theButton(page).boundingBox())!;
    expect(field.y - (caption.y + caption.height), 'what it is for is right above it').toBeGreaterThanOrEqual(0);
    expect(field.y - (caption.y + caption.height), 'what it is for is right above it').toBeLessThan(12);
    expect(button.y - (field.y + field.height), 'its button is right under it').toBeGreaterThanOrEqual(0);
    expect(button.y - (field.y + field.height), 'its button is right under it').toBeLessThan(20);
    expect(Math.abs(field.x - button.x), 'in line with the button').toBeLessThan(2);
    expect(Math.abs(field.width - button.width), 'and as wide').toBeLessThan(2);
    await expect(theField(page), 'and it waits for the answer').toBeFocused();
});

// 「[Opus 5.6] A press where the field is drawn, as a hand gives it: what lies over the field takes it instead.」
When('I click the field and type my {word}', async ({ page }, what: 'name' | 'email') => {
    const words = MINE[what];
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const box = (await theField(page).boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(theField(page)).toBeFocused();
    await page.keyboard.type(words);
    await expect(theField(page)).toHaveValue(words);
    await page.screenshot({ path: `test-results/new-node/${await theField(page).getAttribute('type')}.png` });
});

When('I press continue', async ({ page }) => {
    await theButton(page).click();
});

Then('the node was told my name, and then my email', async ({ page }) => {
    await expect.poll(() => told.get(page)).toEqual([{ display_name: MINE.name }, { email: MINE.email }]);
});

Then('I am through the door', async ({ page }) => {
    await expect(page.locator('#door')).not.toBeInViewport({ timeout: 10_000 });
});
