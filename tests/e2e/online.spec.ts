// Two browsers race through the real Shoallhell relay (needs the dev server on :3031, which `npm run dev` starts;
// skipped when it is not running). Test accounts are made fresh on the local dev server each run.
import { expect, test, type Page } from '@playwright/test';

const API = 'http://localhost:3031/games/shoallhell/api';

async function serverUp(): Promise<boolean> {
  try {
    const r = await fetch(`${API}/ping`);
    return r.ok;
  } catch {
    return false;
  }
}

async function signUp(page: Page, name: string): Promise<void> {
  const email = `cb-e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
  const r = await fetch(`${API}/signup`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: `pw-${Math.random().toString(36).slice(2)}-x9`, name }) });
  const { token } = (await r.json()) as { token: string };
  await page.goto('./');
  await page.evaluate((t) => localStorage.setItem('shoallhell.token', t), token);
  await page.reload();
}

test('host and guest race online', async ({ browser }) => {
  test.skip(!(await serverUp()), 'Shoallhell dev server is not running');
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  const errors: string[] = [];
  for (const p of [a, b]) p.on('pageerror', (e) => errors.push(String(e)));
  await signUp(a, 'Hosty');
  await signUp(b, 'Guesty');
  await a.getByRole('button', { name: 'Play Online (1v1)' }).click();
  await a.getByRole('button', { name: 'Open a room' }).click();
  const code = (await a.locator('.code').textContent())!.trim();
  expect(code).toMatch(/^\d{4,6}$/);
  await b.getByRole('button', { name: 'Play Online (1v1)' }).click();
  await b.getByPlaceholder('4-digit code').fill(code);
  await b.getByRole('button', { name: 'Join with code' }).click();
  await expect(b.getByText('Waiting for the host to start')).toBeVisible();
  await expect(a.getByText('Rival: Guesty')).toBeVisible();
  await a.getByRole('button', { name: 'Start the race' }).click();
  await expect(a.locator('#match')).toBeVisible();
  await expect(b.locator('#match')).toBeVisible();
  await expect(b.locator('.rival .rname')).toHaveText('Rival: Hosty');
  await b.waitForTimeout(3500);
  const box = (await b.locator('.eggwrap canvas').boundingBox())!;
  for (let i = 0; i < 12; i++) {
    await b.mouse.click(box.x + box.width / 2, box.y + box.height * 0.47);
    await b.waitForTimeout(60);
  }
  // the host sees the guest's clicks
  await expect.poll(async () => a.evaluate(() => (window as unknown as { __cb: { m: () => { players: { clicks: number }[] } } }).__cb.m().players[1].clicks), { timeout: 5000 }).toBeGreaterThanOrEqual(10);
  // the guest buys a flipper through the host (topped up first: some Laws shrink clicks)
  await a.evaluate(() => {
    const p = (window as unknown as { __cb: { m: () => { players: { bank: number; made: number }[] } } }).__cb.m().players[1];
    p.bank += 100;
    p.made += 100;
  });
  await b.waitForTimeout(400);
  await b.locator('.bld').first().click();
  await expect.poll(async () => a.evaluate(() => (window as unknown as { __cb: { m: () => { players: { owned: number[] }[] } } }).__cb.m().players[1].owned[0]), { timeout: 5000 }).toBe(1);
  await expect(b.locator('.bld .ow').first()).toHaveText('1');
  // the host wins; the guest sees it
  await a.evaluate(() => (window as unknown as { __cb: { debug: (k: string) => void } }).__cb.debug('win'));
  await expect(a.getByText('You win! One trillion eggs!')).toBeVisible();
  await expect(b.getByText('Hosty wins!')).toBeVisible();
  expect(errors).toEqual([]);
});
