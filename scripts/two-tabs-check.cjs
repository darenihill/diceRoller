// Run: npx vite build, serve dist (python3 -m http.server 4321 in dist), then
// NODE_PATH=$(npm root -g) node scripts/two-tabs-check.cjs [url]. Exits 1 on FAIL.
// Code review 2026-11-28/29: master at 69b4262 fails it, the release branch passes.
// Two tabs in one browser: tab B opens first, tab A saves a game, then tab B
// is switched away from (hidden, then shown) and finally closed. The game must
// be in storage, listed in both tabs, and still there after reloading tab A.
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:4321/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.route(/google-analytics|googletagmanager/, r => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('dieButtonsShown', '1'); } catch {} });
  const tabB = await ctx.newPage(); await tabB.goto(URL); await sleep(800);
  const tabA = await ctx.newPage(); await tabA.goto(URL); await sleep(800);

  // Tab A saves "Catan night"
  await tabA.bringToFront();
  await tabA.getByRole('button', { name: 'Open menu' }).click(); await sleep(300);
  await tabA.getByRole('button', { name: /^Save/ }).click(); await sleep(300);
  await tabA.getByRole('textbox', { name: /name for this game/i }).fill('Catan night');
  await tabA.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click(); await sleep(500);
  const games = p => p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('diceConfigs') || '{}')));
  console.log('after A saves:', JSON.stringify(await games(tabA)));

  // Switch to tab B and away again: bring B to the front, then A, and also
  // fire B's hidden/visible the way a phone does when the tab goes to the back
  await tabB.bringToFront(); await sleep(300);
  await tabA.bringToFront(); await sleep(300);
  await tabB.evaluate(() => {
    const set = v => Object.defineProperty(document, 'visibilityState', { value: v, configurable: true });
    set('hidden'); document.dispatchEvent(new Event('visibilitychange'));
    set('visible'); document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
  });
  await sleep(300);
  console.log('after B hidden/shown:', JSON.stringify(await games(tabA)));

  // Tab B's own Games list
  await tabB.getByRole('button', { name: 'Open menu' }).click(); await sleep(300);
  await tabB.getByRole('button', { name: 'Games' }).click(); await sleep(400);
  const inB = await tabB.getByRole('button', { name: 'Delete Catan night' }).count();
  console.log('listed in tab B:', inB === 1);

  // Close tab B (runs its pagehide/beforeunload autosave for real)
  await tabB.close({ runBeforeUnload: true }); await sleep(400);
  console.log('after B closed:', JSON.stringify(await games(tabA)));

  await tabA.reload(); await sleep(800);
  await tabA.getByRole('button', { name: 'Open menu' }).click(); await sleep(300);
  await tabA.getByRole('button', { name: 'Games' }).click(); await sleep(400);
  const inA = await tabA.getByRole('button', { name: 'Delete Catan night' }).count();
  console.log('listed in tab A after reload:', inA === 1);
  const ok = inA === 1 && inB === 1 && (await games(tabA)).includes('Catan night');
  console.log(ok ? 'PASS' : 'FAIL');
  await b.close();
  process.exit(ok ? 0 : 1);
})();
