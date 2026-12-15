import { describe, it, expect } from 'vitest';
import { World, MODES, dailyMode, ARENA_R, START_MASS, MIN_BOOST_MASS, lengthOf, SP, radiusOf, THEME_COUNT, POWER_TYPES, SKIN_COUNT, turnRate, speedFactor, hitLimit, BLOOM_EVERY, DROP_LIFE, upkeepRate, UPKEEP, UPKEEP_FREE, WHITE_HUE, type Eel } from '../src/world';
import { THEMES, SKINS, BASE_SKINS, BEAD_SKIN, BEADS, FREE_BEADS } from '../src/render';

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
      expect(m.bots).toBeLessThanOrEqual(45);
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

  it('swift turns faster; ghost is gone; power-ups can be switched off', () => {
    const w = new World(quiet(), 19);
    w.food.length = 0; w.powerups.length = 0;
    expect(POWER_TYPES).not.toContain('ghost');
    const off = new World(MODES[1], 4); off.setPowers(false);
    for (let i = 0; i < 600; i++) off.step(1 / 60);
    expect(off.powerups.length).toBe(0);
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
    const w = new World({ ...blitz, bots: 0, food: 0 }, 3);
    w.food.length = 0; w.powerups.length = 0;
    const me = w.spawnPlayer('me', 0);
    placeEel(w, me, 0, 0, 0);
    const before = me.mass;
    w.spawnFood(me.pts[0].x + 20, me.pts[0].y, 1);
    for (let i = 0; i < 30; i++) w.step(1 / 60);
    expect(me.mass - before).toBeCloseTo(1.4, 5);
  });

  it('has a look for every theme index, seven power-ups, and earned pattern skins', () => {
    expect(THEMES.length).toBe(THEME_COUNT);
    // bots wear only the base skins; the six pattern skins are earned through missions
    expect(BASE_SKINS).toBe(SKIN_COUNT);
    expect(SKINS.length).toBe(SKIN_COUNT + 7);
    for (const s of SKINS.slice(BASE_SKINS, BEAD_SKIN)) expect(s.bands!.length).toBeGreaterThan(1);
    const w = new World(MODES[2], 5);
    expect(w.eels.every(e => e.skin < SKIN_COUNT)).toBe(true);
    expect(POWER_TYPES.length).toBe(7);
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

  it('collides on a thin line down the middle: a head can slip through a gap narrower than the bodies look', () => {
    const w = new World(quiet(), 21); w.food.length = 0; w.powerups.length = 0;
    const a = w.spawnPlayer('a', 0), b = w.spawnPlayer('b', 1), c = w.spawnPlayer('c', 2);
    for (const e of [a, b, c]) { w.setMass(e, 60); e.graceUntil = 0; }
    const r = radiusOf(60);
    // two parallel bodies whose drawn edges overlap the gap the head runs down
    const gap = hitLimit(r, r) * 2 + 4;           // centre-to-centre spacing
    expect(gap).toBeLessThan(r * 2 + r * 2);       // visibly the bodies would touch the head
    placeEel(w, b, 400, -gap / 2, Math.PI); placeEel(w, c, 400, gap / 2, Math.PI);
    b.want = c.want = Math.PI;
    placeEel(w, a, -300, 0, 0);
    for (let i = 0; i < 120; i++) { b.angle = b.want = Math.PI; c.angle = c.want = Math.PI; a.want = 0; w.step(1 / 60); }
    expect(a.alive).toBe(true);
    // but a head that meets the middle of a body is out
    w.setMass(b, 400); placeEel(w, a, 0, 300, -Math.PI / 2); placeEel(w, b, -100, 0, Math.PI); placeEel(w, c, 400, 900, Math.PI);
    for (let i = 0; i < 120 && a.alive; i++) { a.want = -Math.PI / 2; b.want = Math.PI; w.step(1 / 60); }
    expect(a.alive).toBe(false);
  });

  it('a loop tightens as it moves toward the tail', () => {
    const w = new World(quiet(), 22); w.food.length = 0; w.powerups.length = 0;
    const a = w.spawnPlayer('a', 0); w.setMass(a, 600); a.graceUntil = 0;
    // lay the body on a circle of radius 260 round the middle
    const R0 = 260, n = a.pts.length;
    a.pts = a.pts.map((_, i) => { const t = -i * SP / R0; return { x: Math.cos(t) * R0, y: Math.sin(t) * R0 }; });
    expect(n * SP).toBeGreaterThan(2 * Math.PI * R0);
    const tailR = () => { let s = 0; const q = a.pts.slice(Math.floor(a.pts.length * 0.75)); for (const p of q) s += Math.hypot(p.x, p.y); return s / q.length; };
    const r0 = tailR();
    for (let i = 0; i < 180; i++) { a.want = a.angle + 1; w.step(1 / 60); }
    expect(tailR()).toBeLessThan(r0 * 0.85);
  });

  it('a snake trapped inside a coil is squeezed until it crashes', () => {
    let squeezed = 0;
    for (const seed of [31, 32, 33]) {
      const w = new World(quiet(), seed); w.food.length = 0; w.powerups.length = 0;
      const big = w.spawnPlayer('big', 0), small = w.spawnPlayer('small', 1);
      w.setMass(big, 1000); big.graceUntil = 0; small.graceUntil = 0;   // a 10k coil; shorter ones only pinch
      const R0 = 230;
      big.pts = big.pts.map((_, i) => { const t = -i * SP / R0; return { x: Math.cos(t) * R0, y: Math.sin(t) * R0 }; });
      big.angle = Math.PI / 2;
      placeEel(w, small, 0, 0, 0);
      for (let i = 0; i < 60 * 30 && small.alive; i++) {
        // the big one keeps circling; the small one circles inside, never touching on purpose
        const h = big.pts[0]; big.want = Math.atan2(h.y, h.x) + Math.PI / 2 + (Math.hypot(h.x, h.y) - R0) * 0.01;   // hold the circle
        const s = small.pts[0]; small.want = Math.atan2(s.y, s.x) + Math.PI / 2 + (Math.hypot(s.x, s.y) > 60 ? 0.6 : 0);
        w.step(1 / 60);
      }
      if (!small.alive && small.killedBy === 'big') squeezed++;
    }
    expect(squeezed).toBeGreaterThanOrEqual(2);
  });

  it('small snakes are nimbler: tighter turns and a bit more speed', () => {
    const small = radiusOf(20), big = radiusOf(2000);
    expect(turnRate(small)).toBeGreaterThan(turnRate(big) * 1.8);
    expect(speedFactor(small)).toBeGreaterThan(speedFactor(big) * 1.15);
  });

  it('bots come back across a real size range, including challengers when a giant leads', () => {
    const w = new World(MODES[1], 41);
    w.setMass(w.eels[0], 2500);
    const ms: number[] = [];
    for (let i = 0; i < 400; i++) ms.push(w.respawnMass());
    expect(ms.filter(m => m < 60).length).toBeGreaterThan(150);
    expect(ms.filter(m => m > 500).length).toBeGreaterThan(20);
    expect(Math.max(...ms)).toBeGreaterThan(900);
  });

  it('food stays spread out: the middle is never grazed bare', () => {
    const w = new World(MODES[1], 42);
    for (let i = 0; i < 60 * 45; i++) w.step(1 / 60);
    const rings = [0, 0, 0];
    for (const g of w.food) if (!g.dead) { const r = Math.hypot(g.x, g.y) / ARENA_R; rings[r < 0.577 ? 0 : r < 0.816 ? 1 : 2]++; }
    expect(Math.min(...rings) / Math.max(...rings)).toBeGreaterThan(0.45);
  }, 120000);

  it('glow blooms open on a timer, and rich drops dry up', () => {
    const w = new World(quiet(), 43);
    let blooms = 0;
    for (let i = 0; i < 60 * (BLOOM_EVERY + 40); i++) { w.step(1 / 60); blooms += w.events.filter(e => e.type === 'bloom').length; }
    expect(blooms).toBeGreaterThanOrEqual(1);
    const g = w.spawnFood(0, 0, 5, true);
    for (let i = 0; i < 60 * (DROP_LIFE + 1); i++) w.step(1 / 60);
    expect(g.dead).toBe(true);
  }, 60000);

  it('toppling the king pays a bounty above an ordinary knockout', () => {
    const w = new World(quiet(), 44); w.food.length = 0; w.powerups.length = 0;
    const king = w.spawnPlayer('king', 0), hunter = w.spawnPlayer('h', 1);
    w.setMass(king, 800); w.setMass(hunter, 100);
    placeEel(w, king, 0, 0, 0); placeEel(w, hunter, 600, 600, 0);
    w.kill(king, hunter);
    expect(w.events.some(e => e.type === 'king' && e.eel === hunter)).toBe(true);
    const dropped = w.food.reduce((s, g) => s + g.v, 0);
    expect(dropped).toBeGreaterThan(800 * 1.05);
  });
  it('upkeep stays gentle for giants: a 120k snake loses only a few thousand length in 30 s', () => {
    expect(upkeepRate(UPKEEP_FREE)).toBe(0);
    expect(upkeepRate(1000)).toBeCloseTo((1000 - UPKEEP_FREE) * UPKEEP * 1.25);   // small and mid snakes unchanged
    const lost = upkeepRate(12000) * 30 * 10;   // length lost
    expect(lost).toBeGreaterThan(1500); expect(lost).toBeLessThan(3500);
  });

  it('a giant dies as a compact white river of light', () => {
    const w = new World({ ...MODES[1], bots: 0, food: 0 }, 8);
    w.food.length = 0;
    const g = w.spawnPlayer('g', 0); w.setMass(g, 12000);
    const body = g.pts.slice();
    w.kill(g, null);
    expect(w.food.length).toBeGreaterThan(800);
    expect(w.food.filter(f => f.hue === WHITE_HUE).length / w.food.length).toBeGreaterThan(0.6);
    for (let i = 0; i < 120; i++) w.step(1 / 60);
    const r = radiusOf(12000);
    // every pellet ends up close to where the body was
    let far = 0;
    for (const f of w.food) { let best = 1e9; for (let j = 0; j < body.length; j += 3) best = Math.min(best, Math.hypot(body[j].x - f.x, body[j].y - f.y)); if (best > r * 1.2) far++; }
    expect(far / w.food.length).toBeLessThan(0.05);
  });
});
