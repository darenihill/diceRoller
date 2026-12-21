// Run: npx vite build, serve dist (python3 -m http.server 4321 in dist), then
// NODE_PATH=$(npm root -g) node scripts/undo-settings-check.cjs [url] [screenshot prefix].
// Code review 2026-12-05: master d8781fd blanks (FAIL); fixed on the release branch.
// Load a game (Undo offered), open a new die's settings, tap Undo: does the app blank?
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:4321/';
const out = process.argv[3];
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await ctx.route(/google-analytics|googletagmanager/, r => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('dieButtonsShown', '1'); } catch {} });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(URL); await sleep(1000);
  await p.getByRole('button', { name: 'Open menu' }).click(); await sleep(300);
  await p.getByRole('button', { name: 'Games' }).click(); await sleep(400);
  await p.getByRole('button', { name: 'Catan', exact: true }).first().click(); await sleep(600);
  const undo = p.getByRole('button', { name: /^Undo/ });
  console.log('undo offered:', await undo.count());
  await p.getByRole('button', { name: /^Settings for / }).first().click(); await sleep(500);
  if (out) await p.screenshot({ path: `${out}-1-settings-open.png` });
  console.log('settings dialog:', await p.getByRole('dialog').count());
  await undo.first().click({ force: true }); await sleep(600);
  if (out) await p.screenshot({ path: `${out}-2-after-undo.png` });
  const rootChildren = await p.evaluate(() => document.getElementById('root')?.children.length ?? 0);
  const rollBtn = await p.locator('[data-roll-button]').count();
  console.log('root children:', rootChildren, 'roll button:', rollBtn, 'errors:', JSON.stringify(errors.slice(0, 2)));
  const ok = rollBtn === 1 && errors.length === 0;
  console.log(ok ? 'PASS' : 'FAIL (app blanked)');
  await b.close();
  process.exit(ok ? 0 : 1);
})();
