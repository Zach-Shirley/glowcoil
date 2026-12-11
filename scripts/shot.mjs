// Headless check: menu, a run, HUD, death. Usage: node scripts/shot.mjs <url> <folder-with-playwright>
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
const url = process.argv[2];
const offline = process.argv[4] === 'offline';
const req = createRequire(path.resolve(process.argv[3], 'package.json'));
const { chromium } = req('playwright');
fs.mkdirSync('test-shots', { recursive: true });
const b = await chromium.launch({ args: ['--mute-audio'] });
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
  await p.evaluate(() => { const g = window.__glow, w = g.world, m = g.me; w.setMass(m, 400); m.pw.shield = w.time + 20; m.pw.magnet = w.time + 10;
    const h = m.pts[0]; w.powerups.push({ x: h.x + Math.cos(m.angle + 0.6) * 260, y: h.y + Math.sin(m.angle + 0.6) * 260, type: 'surge', ph: 0 }, { x: h.x + Math.cos(m.angle - 0.6) * 300, y: h.y + Math.sin(m.angle - 0.6) * 300, type: 'double', ph: 0 }); });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `test-shots/${name}-big.png` });
  await p.evaluate(() => { const m = window.__glow.me; const dx = 3195 - Math.hypot(m.pts[0].x, m.pts[0].y); const a = Math.atan2(m.pts[0].y, m.pts[0].x); for (const q of m.pts) { q.x += Math.cos(a) * dx; q.y += Math.sin(a) * dx; } });
  await p.waitForTimeout(2200);
  await p.screenshot({ path: `test-shots/${name}-over.png` });
  if (await p.isVisible('#over')) { await p.keyboard.press('Enter'); await p.waitForTimeout(500); console.log(name, 'restart state', await p.evaluate(() => window.__glow.state)); }
  console.log(name, 'over visible', await p.isVisible('#over'));
}
if (offline) {
  const ctx = await b.newContext();
  const p = await ctx.newPage();
  await p.goto(url); await p.waitForTimeout(3000);
  await p.reload(); await p.waitForTimeout(1500);
  await ctx.setOffline(true);
  await p.reload(); await p.waitForTimeout(2000);
  console.log('offline title', await p.title(), 'menu visible', await p.isVisible('#play'));
}
console.log('errors', errors);
await b.close();
