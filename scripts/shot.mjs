// Headless check: menu, a run, HUD, death. Usage: node scripts/shot.mjs <url> <folder-with-playwright>
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
const url = process.argv[2];
const req = createRequire(path.resolve(process.argv[3], 'package.json'));
const { chromium } = req('playwright');
fs.mkdirSync('test-shots', { recursive: true });
const b = await chromium.launch();
const errors = [];
for (const [name, vp, touch] of [['desk', { width: 1280, height: 760 }, false], ['phone', { width: 375, height: 740 }, true]]) {
  const p = await b.newPage({ viewport: vp, hasTouch: touch, isMobile: touch });
  p.on('pageerror', e => errors.push(name + ': ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(name + ': ' + m.text()); });
  await p.goto(url);
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `test-shots/${name}-menu.png` });
  const sw = await p.evaluate(() => document.documentElement.scrollWidth);
  console.log(name, 'scrollWidth', sw);
  await p.click('#play');
  await p.waitForTimeout(400);
  if (!touch) await p.mouse.move(vp.width * 0.8, vp.height * 0.4);
  await p.waitForTimeout(3500);
  await p.screenshot({ path: `test-shots/${name}-play.png` });
  const st = await p.evaluate(() => { const g = window.__glow; return { state: g.state, alive: g.me?.alive, mass: g.me?.mass, eels: g.world.eels.length }; });
  console.log(name, JSON.stringify(st));
  // grow the player to check the zoomed-out view
  await p.evaluate(() => { const g = window.__glow; g.world.setMass(g.me, 400); });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `test-shots/${name}-big.png` });
  await p.evaluate(() => { const g = window.__glow; g.world.kill(g.me, g.world.eels[0]); g.world.events.push({ type: 'die', eel: g.me }); });
  await p.waitForTimeout(1800);
  await p.screenshot({ path: `test-shots/${name}-over.png` });
  console.log(name, 'over visible', await p.isVisible('#over'));
}
console.log('errors', errors);
await b.close();
