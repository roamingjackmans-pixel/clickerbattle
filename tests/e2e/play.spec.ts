import { expect, test } from '@playwright/test';

test('menu → race the computer: click, buy, upgrade, power, finish', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Clicker Battle' })).toBeVisible();
  await page.getByRole('button', { name: 'Play vs Computer' }).click();
  await page.getByRole('button', { name: 'Start the race' }).click();
  await expect(page.locator('#match')).toBeVisible();
  await page.waitForTimeout(3300);
  const egg = page.locator('.eggwrap canvas');
  const box = (await egg.boundingBox())!;
  for (let i = 0; i < 20; i++) await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.47);
  await expect(page.locator('.score .eggs')).not.toHaveText('0 eggs');
  // some Laws shrink clicks (Tap Tax): top up so the first flipper is affordable either way
  await page.evaluate(() => (window as unknown as { __cb: { debug: (k: string, n?: number) => void } }).__cb.debug('eggs', 100));
  await page.locator('.bld').first().click();
  await expect(page.locator('.bld .ow').first()).toHaveText('1');
  // jump ahead with the debug handle and check the store fills and a power fires
  await page.goto('./?play&bot=normal&debug&seed=7');
  await page.waitForTimeout(3300);
  await page.evaluate(() => {
    const cb = (window as unknown as { __cb: { debug: (k: string, n?: number) => void } }).__cb;
    cb.debug('eggs', 5e7);
    cb.debug('time', 100_000);
  });
  await page.locator('.bld').nth(1).click();
  await expect(page.locator('.up').first()).toBeVisible();
  await page.locator('.up').first().click();
  await page.keyboard.press('4');
  await expect(page.locator('.toast').first()).toBeVisible();
  await page.evaluate(() => (window as unknown as { __cb: { debug: (k: string) => void } }).__cb.debug('win'));
  await expect(page.getByText('You win! One trillion eggs!')).toBeVisible();
  await page.getByRole('button', { name: 'Menu' }).last().click();
  await expect(page.getByRole('button', { name: 'Play vs Computer' })).toBeVisible();
  // the results dialog is gone and the menu can be clicked
  await expect(page.locator('.shade')).toHaveCount(0);
  await page.getByRole('button', { name: 'Play vs Computer' }).click();
  await expect(page.getByRole('button', { name: 'Start the race' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('menus: how to play, settings persist, stats', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'How to Play' }).click();
  await expect(page.getByText('First to lay one trillion eggs')).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: '1.23M' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('button', { name: '1.23M' })).toHaveClass(/on/);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Stats' }).click();
  await expect(page.getByText('Races')).toBeVisible();
});
