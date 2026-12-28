// 「[Opus 5.6] The steps of story 39: a door that waits for the person standing at it.」

import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

const { Given, When, Then } = createBdd();

// 「[Opus 5.6] How long the page is left alone. It asked for the passkey within a second of the door standing.」
const LEFT_ALONE_MS = 4000;

const asked = (page: import('@playwright/test').Page) =>
    page.evaluate(() => (window as unknown as { biometrics: number }).biometrics);

Given('I am signed out, in a browser this node knows', async ({ page }) => {
    const says = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    await page.route('**/auth/status', (route) => route.fulfill(says({ identity: '', level: '', half_admitted: '', next: '', binding_signers: [] })));
    await page.route('**/auth/binding/providers', (route) => route.fulfill(says({
        timeout_ms: 300000,
        providers: ['google', 'apple', 'github'].map((id) => ({
            id, label: id, kind: 'redirect', host_prompt: '', host_placeholder: '', host_default: '', identifier_prompt: '', secret_prompt: '',
        })),
    })));
    await page.route('**/auth/binding/result', (route) => route.fulfill(says({ binding: null })));
    await page.route('**/auth/laye/challenge', (route) => route.fulfill(says({ challenge: 'c' })));
    await page.route('**/auth/laye/verify', (route) => route.fulfill(says({ did: '', admitted_as: 'google:1', next: 'assert' })));
    await page.route('**/auth/login/begin', (route) => route.fulfill(says({ publicKey: { challenge: 'Yw', allowCredentials: [] } })));
    await page.addInitScript(() => {
        const counted = window as unknown as { biometrics: number };
        counted.biometrics = 0;
        navigator.credentials.get = () => { counted.biometrics++; return new Promise(() => {}); };
    });
});

When('I open the page', async ({ page }) => {
    // 「[Opus 5.6] The mock answers as somebody; what the node says of the session is the Given's.」
    await page.goto('/__mock__/as/ROOT');
    await expect(page.locator('.door-choice > *')).toHaveCount(3, { timeout: 30_000 });
});

When('I press the fingerprint', async ({ page }) => {
    await page.getByRole('button', { name: 'Sign in' }).click();
});

Then('no biometric is asked', async ({ page }) => {
    await page.waitForTimeout(LEFT_ALONE_MS);
    expect(await asked(page)).toBe(0);
});

Then('every way in is there to press', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
    await expect(page.locator('.door-choice > *')).toHaveCount(3);
});

Then('the biometric is asked once', async ({ page }) => {
    await expect.poll(() => asked(page), { timeout: 20_000 }).toBe(1);
    await page.waitForTimeout(LEFT_ALONE_MS);
    expect(await asked(page)).toBe(1);
});
