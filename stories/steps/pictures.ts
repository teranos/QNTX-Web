// 「[Opus 5.6] The steps of story 41: the pictures of the mock's harbour, gone through.」

import { expect, type Page } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

const { When, Then } = createBdd();

const HARBOUR = ['harbour', 'lighthouse', 'marigold', 'cat', 'kite'];
const here = (page: Page) => page.locator('[data-pictures="pictures"] > [data-pictures-place]');
const deleted = (page: Page) => page.locator('[data-pictures="pictures-deleted"] > [data-pictures-place]');
const isTheScreen = (page: Page, name: string) => expect(page.locator('[data-pictures-screen]')).toHaveAttribute('aria-label', new RegExp(`^${name}\\.webp, `));

When('I open the pictures of the node', async ({ page }) => {
    await page.locator('#sidebar .sidebar-button', { hasText: 'Pictures' }).click();
});
Then('every picture the node holds is there', async ({ page }) => {
    for (const name of HARBOUR) await expect(here(page).and(page.getByRole('button', { name: `${name}.webp` })).locator('[data-image-state="there"]')).toBeVisible();
    await expect(deleted(page)).toHaveCount(0);
});
When('I press the lighthouse', ({ page }) => here(page).and(page.getByRole('button', { name: 'lighthouse.webp' })).click());
When('I go to the next picture', ({ page }) => page.keyboard.press('ArrowRight'));
When('I press the circle that deletes', ({ page }) => page.locator('[data-press="pictures-delete"]').click());
When('I go back to the pictures', async ({ page }) => {
    await page.locator('[data-press="pictures-out"]').click();
    await expect(page.locator('[data-pictures-screen]')).toHaveCount(0);
});
When('I put the Marigold back', async ({ page }) => {
    await deleted(page).click();
    await page.locator('[data-press="pictures-deleted-restore"]').click();
});
Then('the lighthouse is the whole screen', ({ page }) => isTheScreen(page, 'lighthouse'));
Then('the Marigold is the whole screen', ({ page }) => isTheScreen(page, 'marigold'));
Then('the cat is the whole screen', ({ page }) => isTheScreen(page, 'cat'));
Then('the node still has the Marigold', async ({ page }) => {
    const held = await (await page.request.get('/api/files/')).json() as { filename: string; asset: string }[];
    const marigold = held.find(one => one.filename === 'marigold.webp')!;
    expect((await page.request.get(`/api/files/${marigold.asset}`)).status()).toBe(200);
});
Then('the Marigold is under Deleted', ({ page }) => expect(deleted(page)).toHaveAttribute('aria-label', 'marigold.webp'));
