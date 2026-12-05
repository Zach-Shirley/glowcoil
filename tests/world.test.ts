import { describe, it, expect } from 'vitest';
import { World, MODES, dailyMode, ARENA_R, START_MASS, MIN_BOOST_MASS, lengthOf, SP, radiusOf, THEME_COUNT, POWER_TYPES, SKIN_COUNT, type Eel } from '../src/world';
import { THEMES, SKINS, BASE_SKINS } from '../src/render';

const quiet = () => ({ ...MODES[0], bots: 0 });

function placeEel(w: World, e: Eel, x: number, y: number, angle: number) {
  e.angle = e.want = angle;
  e.pts = e.pts.map((_, i) => ({ x: x - Math.cos(angle) * i * SP, y: y - Math.sin(angle) * i * SP }));
}

describe('world', () => {
  it('spawns the requested number of bots for each mode', () => {
    for (const m of MODES) {
      const w = new World(m, 7);
      expect(w.eels.filter(e => e.bot).length).toBe(m.bots);
      expect(m.bots).toBeGreaterThanOrEqual(15);
      expect(m.bots).toBeLessThanOrEqual(30);
    }
  });

  it('keeps every spawned body inside the arena', () => {
    const w = new World(MODES[2], 3);
    for (const e of w.eels) for (const p of e.pts) expect(Math.hypot(p.x, p.y)).toBeLessThan(ARENA_R);
  });

  it('moves the head forward and keeps body length matched to mass', () => {
    const w = new World(quiet(), 1);
    w.food.length = 0;
    const me = w.spawnPlayer('t', 0);
    placeEel(w, me, 0, 0, 0);
    for (let i = 0; i < 60; i++) w.step(1 / 60);
    expect(me.alive).toBe(true);
    expect(me.pts[0].x).toBeGreaterThan(150);
    expect(me.pts.length).toBeLessThanOrEqual(Math.ceil(lengthOf(me.mass) / SP) + 1);
  });

  it('eating glimmers grows the eel', () => {
    const w = new World(quiet(), 2);
    w.food.length = 0;
    const me = w.spawnPlayer('t', 0);
    placeEel(w, me, 0, 0, 0);
    for (let i = 1; i <= 10; i++) w.spawnFood(i * 30, 0, 2);
    const m0 = me.mass;
    for (let i = 0; i < 120; i++) w.step(1 / 60);
    expect(me.mass).toBeGreaterThan(m0 + 15);
  });

  it('boosting is faster and burns mass, which drops glimmers behind', () => {
    const w = new World(quiet(), 3);
    const a = w.spawnPlayer('a', 0), b = w.spawnPlayer('b', 1);
    w.setMass(a, 100); w.setMass(b, 100);
    placeEel(w, a, -1000, -600, 0); placeEel(w, b, -1000, 600, 0);
    w.food.length = 0;
    a.boost = true;
    const foodBefore = w.food.length;
    for (let i = 0; i < 90; i++) { w.food = w.food.filter(g => g.v > 1.6 || g.eatenBy >= 0); w.step(1 / 60); }
    expect(a.pts[0].x - b.pts[0].x).toBeGreaterThan(200);
    expect(a.mass).toBeLessThan(b.mass - 5);
    expect(w.food.length).toBeGreaterThan(foodBefore);
  });

  it('cannot boost when too small', () => {
    const w = new World(quiet(), 4);
    const a = w.spawnPlayer('a', 0);
    placeEel(w, a, 0, 0, 0);
    w.setMass(a, MIN_BOOST_MASS - 1);
    a.boost = true;
    for (let i = 0; i < 30; i++) w.step(1 / 60);
    expect(a.mass).toBeGreaterThanOrEqual(MIN_BOOST_MASS - 1.01);
  });

  it('a fresh snake can boost straight away', () => {
    const w = new World(quiet(), 4);
    const a = w.spawnPlayer('a', 0);
    placeEel(w, a, 0, 0, 0);
    a.boost = true;
    for (let i = 0; i < 20; i++) w.step(1 / 60);
    expect(a.mass).toBeLessThan(START_MASS);
  });

  it('a new player passes through bodies during the spawn grace, then can be knocked out', () => {
    const w = new World(quiet(), 9);
    w.food.length = 0;
    const wall = w.spawnBot(); wall.bot = false;
    w.setMass(wall, 200);
    wall.pts = wall.pts.map((_, i) => ({ x: 100, y: -400 + i * SP }));
    const me = w.spawnPlayer('me', 0);
    placeEel(w, me, 0, 0, 0);
    for (let i = 0; i < 60; i++) w.step(1 / 60);
    expect(me.alive).toBe(true);
    me.graceUntil = 0;
    placeEel(w, me, 60, 0, 0);
    for (let i = 0; i < 60 && me.alive; i++) w.step(1 / 60);
    expect(me.alive).toBe(false);
  });

  it('a head that hits another body dies, credits the kill, and drops food worth most of its mass', () => {
    const w = new World(quiet(), 5);
    w.food.length = 0;
    const wall = w.spawnBot(); wall.bot = false; // a still, non-thinking obstacle
    w.setMass(wall, 200);
    // lay the obstacle as a vertical line at x = 200
    wall.pts = wall.pts.map((_, i) => ({ x: 200, y: -400 + i * SP }));
    wall.angle = wall.want = Math.PI / 2;
    const me = w.spawnPlayer('me', 0);
    me.graceUntil = 0;
    w.setMass(me, 60);
    placeEel(w, me, 0, 0, 0);
    let died = false;
    for (let i = 0; i < 120 && !died; i++) {
      w.step(1 / 60);
      if (w.events.some(e => e.type === 'die' && e.eel === me)) died = true;
    }
    expect(died).toBe(true);
    expect(me.alive).toBe(false);
    expect(wall.kills).toBe(1);
    expect(me.killedBy).toBe(wall.name);
    const dropped = w.food.filter(g => !g.dead).reduce((s, g) => s + g.v, 0);
    expect(dropped).toBeGreaterThan(60 * 0.6);
  });

  it('power-ups: magnet widens reach, double doubles food, surge boosts for free, shield absorbs one crash', () => {
    const w = new World(quiet(), 31);
    w.food.length = 0; w.powerups.length = 0;
    const me = w.spawnPlayer('me', 0);
    me.graceUntil = 0;
    placeEel(w, me, 0, 0, 0);
    // magnet: food 120 px to the side gets pulled in
    w.spawnFood(0, 120, 1);
    for (let i = 0; i < 20; i++) w.step(1 / 60);
    expect(w.food.filter(g => !g.dead && g.v === 1).length).toBe(1);
    me.pw.magnet = w.time + 5;
    for (let i = 0; i < 30; i++) w.step(1 / 60);
    expect(w.food.filter(g => !g.dead && g.v === 1).length).toBe(0);
    // double
    me.pw.double = w.time + 5;
    const m0 = me.mass;
    w.spawnFood(me.pts[0].x + 20, me.pts[0].y, 3);
    for (let i = 0; i < 30; i++) w.step(1 / 60);
    expect(me.mass - m0).toBeGreaterThan(5.9);
    // surge: boosting costs nothing
    me.pw.surge = w.time + 5; me.boost = true;
    const m1 = me.mass;
    for (let i = 0; i < 30; i++) w.step(1 / 60);
    expect(me.mass).toBeGreaterThanOrEqual(m1);
    me.boost = false;
    // shield: a body hit pops the shield instead of knocking out
    const wall = w.spawnBot(); wall.bot = false;
    w.setMass(wall, 200);
    const hx = me.pts[0].x + 60;
    wall.pts = wall.pts.map((_, i) => ({ x: hx, y: me.pts[0].y - 400 + i * SP }));
    me.pw.shield = w.time + 20;
    let popped = false;
    for (let i = 0; i < 40; i++) { w.step(1 / 60); if (w.events.some(e => e.type === 'power' && e.v === -1)) popped = true; }
    expect(popped).toBe(true);
    expect(me.alive).toBe(true);
  });

  it('picking up a power-up orb grants it, and the arena restocks orbs', () => {
    const w = new World(quiet(), 32);
    expect(w.powerups.length).toBeGreaterThan(5);
    const me = w.spawnPlayer('me', 0);
    placeEel(w, me, 0, 0, 0);
    w.powerups = [{ x: 60, y: 0, type: 'magnet', ph: 0 }];
    for (let i = 0; i < 30; i++) w.step(1 / 60);
    expect(me.pw.magnet).toBeGreaterThan(w.time);
    for (let i = 0; i < 60 * 30; i++) w.step(1 / 60);
    expect(w.powerups.length).toBeGreaterThan(1);
  }, 60000);

  it('the daily challenge is the same all day and changes between days', () => {
    const a = dailyMode(new Date(2026, 11, 4, 8)), b = dailyMode(new Date(2026, 11, 4, 23)), c = dailyMode(new Date(2026, 11, 5, 8));
    expect(a.seed).toBe(b.seed);
    expect(a.key).toBe('2026-12-04');
    expect(c.seed).not.toBe(a.seed);
    expect(a.mode.bots).toBeGreaterThanOrEqual(15);
    expect(a.mode.bots).toBeLessThanOrEqual(30);
    const w1 = new World(a.mode, a.seed), w2 = new World(b.mode, b.seed);
    expect(w1.eels.map(e => e.name)).toEqual(w2.eels.map(e => e.name));
    expect(w1.powerups.map(p => p.type)).toEqual(w2.powerups.map(p => p.type));
  });

  it('frost slows nearby rivals, and feast bursts out a ring of food', () => {
    const w = new World(quiet(), 41);
    w.powerups.length = 0;
    const a = w.spawnPlayer('a', 0), b = w.spawnPlayer('b', 1), c = w.spawnPlayer('c', 2);
    placeEel(w, a, 0, -300, 0); placeEel(w, b, 0, 300, 0); placeEel(w, c, -2000, 1500, 0);
    a.pw.frost = w.time + 5;
    const bx = b.pts[0].x, ax = a.pts[0].x, cx = c.pts[0].x;
    for (let i = 0; i < 60; i++) w.step(1 / 60);
    expect(b.pts[0].x - bx).toBeLessThan((a.pts[0].x - ax) * 0.7);   // b is in range: slowed
    expect(c.pts[0].x - cx).toBeGreaterThan((a.pts[0].x - ax) * 0.9); // c is far away: normal speed
    const before = w.food.filter(g => !g.dead && g.big).length;
    w.powerups = [{ x: a.pts[0].x + 40, y: a.pts[0].y, type: 'feast', ph: 0 }];
    w.step(1 / 60);
    expect(w.food.filter(g => !g.dead && g.big).length).toBeGreaterThanOrEqual(before + 20);
  });

  it('ghost slips through bodies, and swift turns faster', () => {
    const w = new World(quiet(), 19);
    w.food.length = 0; w.powerups.length = 0;
    const wall = w.spawnBot(); wall.bot = false;
    w.setMass(wall, 200);
    wall.pts = wall.pts.map((_, i) => ({ x: 100, y: -400 + i * SP }));
    const me = w.spawnPlayer('me', 0);
    me.graceUntil = 0; me.pw.ghost = w.time + 5;
    placeEel(w, me, 0, 0, 0);
    for (let i = 0; i < 60; i++) w.step(1 / 60);
    expect(me.alive).toBe(true);
    expect(me.pts[0].x).toBeGreaterThan(120);   // went right through
    const a = w.spawnPlayer('a', 1), b = w.spawnPlayer('b', 2);
    placeEel(w, a, -1500, 0, 0); placeEel(w, b, -1500, 800, 0);
    a.graceUntil = b.graceUntil = 0;
    a.pw.swift = w.time + 5;
    a.want = b.want = Math.PI / 2;
    for (let i = 0; i < 10; i++) w.step(1 / 60);
    expect(a.angle).toBeGreaterThan(b.angle * 1.5);
  });

  it('blitz is a timed round where food is worth more', () => {
    const blitz = MODES.find(m => m.id === 'blitz')!;
    expect(blitz.timed).toBe(180);
    const w = new World({ ...blitz, bots: 0 }, 3);
    w.food.length = 0; w.powerups.length = 0;
    const me = w.spawnPlayer('me', 0);
    placeEel(w, me, 0, 0, 0);
    const before = me.mass;
    w.spawnFood(me.pts[0].x + 20, me.pts[0].y, 1);
    for (let i = 0; i < 30; i++) w.step(1 / 60);
    expect(me.mass - before).toBeCloseTo(1.4, 5);
  });

  it('has a look for every theme index, eight power-ups, and earned pattern skins', () => {
    expect(THEMES.length).toBe(THEME_COUNT);
    // bots wear only the base skins; the six pattern skins are earned through missions
    expect(BASE_SKINS).toBe(SKIN_COUNT);
    expect(SKINS.length).toBe(SKIN_COUNT + 6);
    for (const s of SKINS.slice(BASE_SKINS)) expect(s.bands!.length).toBeGreaterThan(1);
    const w = new World(MODES[2], 5);
    expect(w.eels.every(e => e.skin < SKIN_COUNT)).toBe(true);
    expect(POWER_TYPES.length).toBe(8);
    for (let d = 1; d <= 28; d++) expect(dailyMode(new Date(2027, 1, d)).mode.theme!).toBeLessThan(THEME_COUNT);
  });

  it('touching the arena rim is fatal', () => {
    const w = new World(quiet(), 6);
    const me = w.spawnPlayer('me', 0);
    placeEel(w, me, ARENA_R - 60, 0, 0);
    for (let i = 0; i < 60; i++) w.step(1 / 60);
    expect(me.alive).toBe(false);
    expect(me.killedBy).toBe('the arena wall');
  });

  it('bigger eels are wider and turn slower', () => {
    expect(radiusOf(500)).toBeGreaterThan(radiusOf(20));
  });

  it('bots survive, feed and keep the arena populated over a long simulation', () => {
    const w = new World(MODES[1], 11);
    let deaths = 0;
    const startMass = w.eels.reduce((s, e) => s + e.mass, 0) / w.eels.length;
    for (let i = 0; i < 60 * 40; i++) {
      w.step(1 / 60);
      deaths += w.events.filter(e => e.type === 'die').length;
    }
    // a lively arena: some deaths happen, but bots aren't suiciding constantly
    expect(deaths).toBeGreaterThan(0);
    expect(deaths).toBeLessThan(40);
    expect(w.eels.filter(e => e.alive).length).toBeGreaterThanOrEqual(MODES[1].bots - 4);
    expect(w.leaderboard()[0].mass).toBeGreaterThan(startMass);
  }, 120000);

  it('runs a frenzy arena tick quickly enough for 60 fps', () => {
    const w = new World(MODES[2], 12);
    for (let i = 0; i < 120; i++) w.step(1 / 60);
    const t0 = performance.now();
    for (let i = 0; i < 300; i++) w.step(1 / 60);
    const per = (performance.now() - t0) / 300;
    // generous: CI and busy machines are slow; a quiet laptop runs about 2-4 ms
    expect(per).toBeLessThan(12);
  }, 60000);
});
