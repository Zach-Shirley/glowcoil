// Glowcoil simulation: eels, glimmers (food), bots and collisions. No DOM here, so tests can run it.

export const ARENA_R = 3200;          // arena radius in world px
export const SP = 5;                  // spacing between recorded body points
const CELL = 80;                      // spatial grid cell size
const GRID_N = Math.ceil((ARENA_R * 2 + 400) / CELL);
const GRID_OFF = ARENA_R + 200;
const STRIDE = 4;                     // every 4th body point goes in the grid; hits are then checked exactly around it
export const START_MASS = 12;
export const BASE_SPEED = 175;
export const BOOST_MULT = 2.05;
const BOOST_COST = 4;                 // mass per second while boosting (grows gently with size)
const COIL = 0.5;                     // how hard a body's path smooths out toward the tail, so loops slowly close
export const UPKEEP = 0.001;           // long snakes slowly lose length above UPKEEP_FREE mass, so kings must keep feeding
export const UPKEEP_FREE = 300;
/** mass lost per second to upkeep: unchanged up to 20k length, then it grows only linearly
 *  (a 120k snake loses about 2.4k length per 30 s of cruising) so giants can keep growing */
export const upkeepRate = (m: number) => m <= UPKEEP_FREE ? 0
  : m <= 2000 ? (m - UPKEEP_FREE) * UPKEEP * (1 + m / 4000)
  : 2.55 + (m - 2000) * 0.00055;
export const MIN_BOOST_MASS = 7;     // a fresh snake (12) can boost straight away
export const SPAWN_GRACE = 3;        // seconds a new player can pass through bodies

export interface Pt { x: number; y: number }

export interface Eel {
  id: number;
  name: string;
  skin: number;
  bot: boolean;
  skill: number;               // 0..1, bot cleverness
  alive: boolean;
  mass: number;
  angle: number;
  want: number;                // target heading
  boost: boolean;
  pts: Pt[];                   // pts[0] is the head
  kills: number;
  born: number;                // world time at spawn
  dropAcc: number;
  // bot brain
  think: number;
  target: Pt | null;
  mode: 'feed' | 'hunt' | 'flee' | 'roam';
  huntId: number;
  respawnAt: number;
  killedBy: string;
  bestMass: number;
  graceUntil: number;          // world time until which body hits are ignored (new players)
  spin: number; anchor: Pt; anchorT: number;   // bot loiter check: turning a lot without getting anywhere
  pw: Record<PowerType, number>; // world time each power runs until (shield: until used or expired)
}

export interface Glimmer {
  x: number; y: number;
  v: number;                   // mass value
  hue: number;                 // palette index
  ph: number;                  // pulse phase
  vx: number; vy: number;      // drift (dropped glimmers scatter a little)
  big: boolean;
  dead: boolean;
  eatenBy: number;             // -1, or eel id (for the suck-in animation)
  t: number;                   // life of the suck-in
  born: number;                // world time it appeared (rich drops fade after a while)
}

export interface WorldEvent { type: 'eat' | 'die' | 'kill' | 'boostStart' | 'power' | 'bloom' | 'king'; eel: Eel; other?: Eel; v?: number; power?: PowerType; x?: number; y?: number }

// Power-ups: glowing orbs scattered in the arena. Anyone can grab them, bots included.
export type PowerType = 'magnet' | 'surge' | 'double' | 'shield' | 'frost' | 'feast' | 'swift';
export const POWERS: Record<PowerType, { label: string; icon: string; secs: number; color: string; blurb: string }> = {
  magnet: { label: 'Magnet', icon: '🧲', secs: 10, color: '#38e8ff', blurb: 'pulls food from far away' },
  surge: { label: 'Surge', icon: '⚡', secs: 6, color: '#ffc93b', blurb: 'free, faster boost' },
  double: { label: 'Double', icon: '✖2', secs: 10, color: '#9dff3a', blurb: 'food is worth double' },
  shield: { label: 'Shield', icon: '🛡', secs: 20, color: '#e45bff', blurb: 'survive one crash' },
  frost: { label: 'Frost', icon: '❄', secs: 6, color: '#bfe6ff', blurb: 'nearby rivals slow down' },
  feast: { label: 'Feast', icon: '✦', secs: 0, color: '#ff7a59', blurb: 'a ring of food bursts out' },
  swift: { label: 'Swift', icon: '🌀', secs: 10, color: '#5b8cff', blurb: 'razor-sharp turns' },
};
export const FROST_RANGE = 700;
/** food palette index for the white glow a giant leaves behind (render.ts FOOD_COLORS[7]) */
export const WHITE_HUE = 7;
export const POWER_TYPES = Object.keys(POWERS) as PowerType[];
export interface PowerUp { x: number; y: number; type: PowerType; ph: number }
const POWER_COUNT = 9;
const powerCountOf = (m: Mode) => m.twist?.powerCount ?? POWER_COUNT;

export const radiusOf = (mass: number) => 9 + Math.min(26, Math.sqrt(mass) * 0.75);
/** body length in px: grows half as fast past mass 400, so giants get wider rather than endlessly longer */
export const lengthOf = (mass: number) => 70 + Math.min(mass, 400) * 3.2 + Math.max(0, mass - 400) * 1.6;
export const turnRate = (r: number) => 6.2 / (1 + (r - 9) / 24);
/** small snakes are quicker, so they can loop round a giant */
export const speedFactor = (r: number) => 1.06 - Math.min(0.2, (r - 9) / 130);
/** collisions use a thin line down the middle of a body, so you can slip through a tight gap */
export const hitLimit = (headR: number, bodyR: number) => headR * 0.4 + bodyR * 0.45;

// Small seeded RNG so tests and bot spawns are reproducible.
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

const BOT_NAMES = [
  'Noodle', 'Zappy', 'Captain Coil', 'Squiggle', 'Lumen', 'Moray Monday', 'Sparky', 'Wigglebyte', 'Neon Nora',
  'Glowworm Greg', 'Abyss Andy', 'Slinky', 'Zigzag', 'Pixel Eel', 'Twisty', 'Professor Wiggle', 'Static',
  'Jellybean', 'Volt', 'Ribbon', 'Mx. Glimmer', 'Deep Dave', 'Fizz', 'Spaghetto', 'Shimmer', 'Turbo Tube',
  'Bubbles', 'Nightlight', 'Kelp Kid', 'Echo', 'Quasar', 'Trenchcoat', 'Sir Slither', 'Glimbo', 'Ziggy',
  'Coily McCoilface', 'Murk', 'Ember', 'Snorkel', 'Doodle',
];

export interface Twist { name: string; blurb: string; foodMult?: number; powerCount?: number; boostCost?: number }
export interface Mode { id: string; label: string; bots: number; skill: [number, number]; seedMass: number; twist?: Twist; theme?: number; timed?: number; food?: number }

const TWISTS: Twist[] = [
  { name: 'Power Storm', blurb: 'three times the power-ups', powerCount: 27 },
  { name: 'Feast Day', blurb: 'all food is worth 50% more', foodMult: 1.5 },
  { name: 'Turbo Day', blurb: 'boosting costs half', boostCost: 0.5 },
  { name: 'Classic', blurb: 'no tricks, just snakes' },
];
/** Today's challenge: everyone gets the same arena, bots and twist for the day. */
export function dailyMode(d = new Date()): { mode: Mode; seed: number; key: string } {
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  let seed = 2166136261;
  for (const c of key) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0;
  const R = rng(seed);
  // twists rotate day by day (from a seeded start) so they don't come in streaks
  const dayNo = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  const twist = TWISTS[(dayNo + Math.floor(R() * 2)) % TWISTS.length];
  const bots = 18 + Math.floor(R() * 9);
  const lo = 0.3 + R() * 0.2;
  return { key, seed, mode: { id: 'daily', label: 'Daily', bots, skill: [lo, lo + 0.45], seedMass: 300 + Math.floor(R() * 200), twist, theme: Math.floor(R() * THEME_COUNT) } };
}
export const MODES: Mode[] = [
  { id: 'chill', label: 'Chill', bots: 22, skill: [0.15, 0.55], seedMass: 350, food: 2200 },
  { id: 'normal', label: 'Normal', bots: 30, skill: [0.35, 0.85], seedMass: 600, food: 2600 },
  { id: 'frenzy', label: 'Frenzy', bots: 42, skill: [0.55, 1], seedMass: 800, food: 3000 },
  // a 3-minute round: richer food, and you're ranked where you stand when the clock runs out
  { id: 'blitz', label: 'Blitz', bots: 22, skill: [0.35, 0.85], seedMass: 400, food: 2800, timed: 180, twist: { name: 'Blitz', blurb: 'food is worth 40% more', foodMult: 1.4 } },
];

export const SKIN_COUNT = 15;
export const THEME_COUNT = 6;
const FOOD_TARGET = 2600;
const foodTargetOf = (m: Mode) => m.food ?? FOOD_TARGET;
export const DROP_LIFE = 45;            // seconds a rich drop lasts
export const BLOOM_EVERY = 45;          // seconds between glow blooms: a field of rich food somewhere in the arena

export class World {
  eels: Eel[] = [];
  food: Glimmer[] = [];
  time = 0;
  events: WorldEvent[] = [];
  rand: () => number;
  mode: Mode;
  private nextId = 1;
  private gridEels: Eel[] = [];          // snapshot of eels the body grid indexes into
  private nameBag: string[] = [];

  constructor(mode: Mode = MODES[1], seed = 1234) {
    this.mode = mode;
    this.rand = rng(seed);
    for (let i = 0; i < foodTargetOf(mode); i++) this.spawnFood();
    this.nextBloom = 20 + this.rand() * 10;
    for (let i = 0; i < powerCountOf(mode); i++) this.spawnPower();
    for (let i = 0; i < mode.bots; i++) {
      const e = this.spawnBot();
      // seed a spread of sizes so the leaderboard looks alive straight away
      this.setMass(e, i < 2 ? mode.seedMass * (0.6 + this.rand() * 0.6) : START_MASS + Math.pow(this.rand(), 2.2) * mode.seedMass);
    }
  }

  powerups: PowerUp[] = [];
  /** Classic play: no power-up orbs at all */
  powersOn = true;
  setPowers(on: boolean) { this.powersOn = on; if (!on) this.powerups.length = 0; }
  has(e: Eel, p: PowerType) { return e.pw[p] > this.time; }
  private frostOwners: Eel[] = [];
  /** Slowed by someone else's Frost? */
  frozen(e: Eel) {
    for (const o of this.frostOwners) {
      if (o === e) continue;
      const dx = o.pts[0].x - e.pts[0].x, dy = o.pts[0].y - e.pts[0].y;
      if (dx * dx + dy * dy < FROST_RANGE * FROST_RANGE) return true;
    }
    return false;
  }
  spawnPower() {
    const p = this.randomPoint(400);
    this.powerups.push({ x: p.x, y: p.y, type: POWER_TYPES[Math.floor(this.rand() * POWER_TYPES.length)], ph: this.rand() * 6 });
  }

  // ---------- spawning ----------
  randomPoint(margin = 300): Pt {
    const a = this.rand() * Math.PI * 2;
    const r = Math.sqrt(this.rand()) * (ARENA_R - margin);
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  }

  spawnFood(x?: number, y?: number, v?: number, big = false): Glimmer {
    let p = x === undefined ? this.randomPoint(40) : { x, y: y! };
    if (x === undefined && this.gridEels.length) {
      // natural food lands where food is thinnest (of a few tries), so grazed areas refill first
      let best = this.foodCount(p.x, p.y);
      for (let k = 0; k < 3 && best > 0; k++) { const q = this.randomPoint(40), c = this.foodCount(q.x, q.y); if (c < best) { best = c; p = q; } }
    }
    const g: Glimmer = {
      x: p.x, y: p.y, v: v ?? 0.6 + this.rand() * 0.9, hue: Math.floor(this.rand() * 7), ph: this.rand() * 6.28,
      vx: 0, vy: 0, big, dead: false, eatenBy: -1, t: 0, born: this.time,
    };
    this.food.push(g);
    return g;
  }

  private foodCount(x: number, y: number) {
    const cx = Math.floor((x + GRID_OFF) / CELL), cy = Math.floor((y + GRID_OFF) / CELL);
    let n = 0;
    for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) if (i >= 0 && j >= 0 && i < GRID_N && j < GRID_N) { const c = j * GRID_N + i; n += this.foodStart[c + 1] - this.foodStart[c]; }
    return n;
  }
  /** a glow bloom: a dense field of rich food, which bots smell from afar */
  blooms: { x: number; y: number; until: number }[] = [];
  private nextBloom = 25;
  bloom(at?: Pt) {
    const c = at ?? this.randomPoint(700);
    for (let k = 0; k < 70; k++) {
      const a = this.rand() * 6.283, d = Math.sqrt(this.rand()) * 260;
      const g = this.spawnFood(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, 2.4 + this.rand() * 2, true);
      g.hue = k % 7;
    }
    this.blooms.push({ x: c.x, y: c.y, until: this.time + 25 });
    this.drops.push({ x: c.x, y: c.y, v: 220, until: this.time + 20 });
    this.events.push({ type: 'bloom', eel: null as unknown as Eel, x: c.x, y: c.y });
  }

  private safeSpawnPoint(): Pt {
    let best = this.randomPoint(500), bestD = -1;
    for (let k = 0; k < 14; k++) {
      const p = this.randomPoint(500);
      let d = 1e9;
      for (const e of this.eels) {
        if (!e.alive) continue;
        for (let i = 0; i < e.pts.length; i += 8) {
          const dx = e.pts[i].x - p.x, dy = e.pts[i].y - p.y;
          d = Math.min(d, dx * dx + dy * dy);
        }
      }
      if (d > bestD) { bestD = d; best = p; }
      if (d > 600 * 600) break;
    }
    return best;
  }

  private pickName(): string {
    const used = new Set(this.eels.filter(e => e.alive).map(e => e.name));
    if (!this.nameBag.length) this.nameBag = [...BOT_NAMES];
    for (let k = 0; k < 6; k++) {
      const i = Math.floor(this.rand() * this.nameBag.length);
      const n = this.nameBag[i];
      if (!used.has(n)) { this.nameBag.splice(i, 1); return n; }
    }
    return this.nameBag.pop()!;
  }

  private makeEel(name: string, skin: number, bot: boolean, skill: number): Eel {
    const p = this.safeSpawnPoint();
    const a = Math.atan2(-p.y, -p.x) + (this.rand() - 0.5) * 1.6; // face roughly inward
    const e: Eel = {
      id: this.nextId++, name, skin, bot, skill, alive: true, mass: START_MASS, angle: a, want: a, boost: false,
      pts: [], kills: 0, born: this.time, dropAcc: 0, think: 0, target: null, mode: 'roam', huntId: 0,
      respawnAt: 0, killedBy: '', bestMass: START_MASS, graceUntil: 0, spin: 0, anchor: { x: p.x, y: p.y }, anchorT: this.time, pw: { magnet: 0, surge: 0, double: 0, shield: 0, frost: 0, feast: 0, swift: 0 },
    };
    const n = Math.ceil(lengthOf(START_MASS) / SP);
    for (let i = 0; i < n; i++) e.pts.push({ x: p.x - Math.cos(a) * i * SP, y: p.y - Math.sin(a) * i * SP });
    return e;
  }

  spawnBot(): Eel {
    const [lo, hi] = this.mode.skill;
    const e = this.makeEel(this.pickName(), Math.floor(this.rand() * SKIN_COUNT), true, lo + this.rand() * (hi - lo));
    this.eels.push(e);
    return e;
  }

  /** Bots come back across a real size range, scaled to the biggest snake around, so a new king can always appear. */
  respawnMass(): number {
    let lead = 0, bigs = 0;
    for (const e of this.eels) if (e.alive) { lead = Math.max(lead, e.mass); if (e.mass > 900) bigs++; }
    const top = Math.min(2400, Math.max(this.mode.seedMass, lead * 0.6));
    const q = this.rand();
    if (q < 0.1 && bigs < 4) return top * (0.4 + this.rand() * 0.5);      // a challenger
    if (q < 0.45) return START_MASS + Math.pow(this.rand(), 2) * top * 0.2;
    return START_MASS + this.rand() * 40;                                   // plenty of fresh little ones too
  }

  spawnPlayer(name: string, skin: number): Eel {
    const e = this.makeEel(name || 'You', skin, false, 1);
    e.graceUntil = this.time + SPAWN_GRACE;
    this.eels.push(e);
    // a trail of food just ahead, so the first seconds are busy
    const h = e.pts[0];
    for (let k = 0; k < 26; k++) {
      const d = 90 + k * 16, a = e.angle + Math.sin(k * 0.5) * 0.5;
      const g = this.spawnFood(h.x + Math.cos(a) * d + (this.rand() - 0.5) * 30, h.y + Math.sin(a) * d + (this.rand() - 0.5) * 30, 1.5);
      g.hue = k % 7;
    }
    return e;
  }

  setMass(e: Eel, m: number) {
    e.mass = m;
    e.bestMass = Math.max(e.bestMass, m);
    const n = Math.ceil(lengthOf(m) / SP);
    const last = e.pts[e.pts.length - 1];
    const prev = e.pts[e.pts.length - 2] ?? e.pts[0];
    const dx = last.x - prev.x, dy = last.y - prev.y, d = Math.hypot(dx, dy) || 1;
    let ux = dx / d, uy = dy / d;
    while (e.pts.length < n) {
      const tail = e.pts[e.pts.length - 1];
      // extend the tail in a slow curl so long seeded bodies stay compact and inside the arena
      const c = Math.cos(0.012), s = Math.sin(0.012);
      [ux, uy] = [ux * c - uy * s, ux * s + uy * c];
      if (Math.hypot(tail.x, tail.y) > ARENA_R - 250) { const cd = Math.hypot(tail.x, tail.y); ux = -tail.x / cd; uy = -tail.y / cd; }
      e.pts.push({ x: tail.x + ux * SP, y: tail.y + uy * SP });
    }
    if (e.pts.length > n) e.pts.length = n;
  }

  // ---------- grids ----------
  private cellOf(x: number, y: number) {
    const cx = Math.max(0, Math.min(GRID_N - 1, Math.floor((x + GRID_OFF) / CELL)));
    const cy = Math.max(0, Math.min(GRID_N - 1, Math.floor((y + GRID_OFF) / CELL)));
    return cy * GRID_N + cx;
  }

  // Grids are flat "counting sort" tables (cell start offsets + one item array), rebuilt every tick without allocating.
  private rebuildGrids() {
    const N = GRID_N * GRID_N;
    this.gridEels = this.eels.slice();
    let total = 0;
    for (const e of this.gridEels) if (e.alive) total += Math.ceil(e.pts.length / STRIDE);
    if (this.bodyItems.length < total) { this.bodyItems = new Int32Array(total * 2); this.bodyCellOf = new Int32Array(total * 2); }
    const bs = this.bodyStart; bs.fill(0);
    let k = 0;
    for (let ei = 0; ei < this.gridEels.length; ei++) {
      const e = this.gridEels[ei];
      if (!e.alive) continue;
      const P = e.pts;
      for (let i = 0; i < P.length; i += STRIDE) { const c = this.cellOf(P[i].x, P[i].y); this.bodyCellOf[k++] = c; bs[c + 1]++; }
    }
    for (let c = 0; c < N; c++) bs[c + 1] += bs[c];
    const fill = this.fillTmp; fill.set(bs.subarray(0, N));
    k = 0;
    for (let ei = 0; ei < this.gridEels.length; ei++) {
      const e = this.gridEels[ei];
      if (!e.alive) continue;
      const n = e.pts.length;
      for (let i = 0; i < n; i += STRIDE) this.bodyItems[fill[this.bodyCellOf[k++]]++] = ei * 65536 + i;
    }
    // food
    const F = this.food, fs = this.foodStart; fs.fill(0);
    if (this.foodItems.length < F.length) { this.foodItems = new Int32Array(F.length * 2); this.foodCellOf = new Int32Array(F.length * 2); }
    for (let i = 0; i < F.length; i++) {
      const g = F[i];
      if (g.dead || g.eatenBy >= 0) { this.foodCellOf[i] = -1; continue; }
      const c = this.cellOf(g.x, g.y); this.foodCellOf[i] = c; fs[c + 1]++;
    }
    for (let c = 0; c < N; c++) fs[c + 1] += fs[c];
    fill.set(fs.subarray(0, N));
    for (let i = 0; i < F.length; i++) { const c = this.foodCellOf[i]; if (c >= 0) this.foodItems[fill[c]++] = i; }
    this.gridFood = F;
  }
  private bodyStart = new Int32Array(GRID_N * GRID_N + 1);
  private foodStart = new Int32Array(GRID_N * GRID_N + 1);
  private fillTmp = new Int32Array(GRID_N * GRID_N);
  private bodyItems = new Int32Array(0); private bodyCellOf = new Int32Array(0);
  private foodItems = new Int32Array(0); private foodCellOf = new Int32Array(0);
  private gridFood: Glimmer[] = [];

  /** Visit body points of other eels within r of (x,y). Return true from fn to stop. */
  forBodyNear(x: number, y: number, r: number, fn: (e: Eel, i: number, p: Pt) => boolean | void) {
    const c0x = Math.max(0, Math.floor((x - r + GRID_OFF) / CELL)), c1x = Math.min(GRID_N - 1, Math.floor((x + r + GRID_OFF) / CELL));
    const c0y = Math.max(0, Math.floor((y - r + GRID_OFF) / CELL)), c1y = Math.min(GRID_N - 1, Math.floor((y + r + GRID_OFF) / CELL));
    const bs = this.bodyStart, items = this.bodyItems, E = this.gridEels;
    for (let cy = c0y; cy <= c1y; cy++)
      for (let cx = c0x; cx <= c1x; cx++) {
        const c = cy * GRID_N + cx;
        for (let j = bs[c], end = bs[c + 1]; j < end; j++) {
          const packed = items[j], e = E[packed >>> 16], i = packed & 65535, p = e.pts[i];
          if (!p) continue;
          if (fn(e, i, p)) return;
        }
      }
  }

  forFoodNear(x: number, y: number, r: number, fn: (g: Glimmer) => void) {
    const c0x = Math.max(0, Math.floor((x - r + GRID_OFF) / CELL)), c1x = Math.min(GRID_N - 1, Math.floor((x + r + GRID_OFF) / CELL));
    const c0y = Math.max(0, Math.floor((y - r + GRID_OFF) / CELL)), c1y = Math.min(GRID_N - 1, Math.floor((y + r + GRID_OFF) / CELL));
    const fs = this.foodStart, items = this.foodItems, F = this.gridFood;
    for (let cy = c0y; cy <= c1y; cy++)
      for (let cx = c0x; cx <= c1x; cx++) {
        const c = cy * GRID_N + cx;
        for (let j = fs[c], end = fs[c + 1]; j < end; j++) { const g = F[items[j]]; if (g && !g.dead && g.eatenBy < 0) fn(g); }
      }
  }

  // ---------- tick ----------
  tick = 0;
  step(dt: number) {
    this.time += dt;
    this.tick++;
    this.events.length = 0;
    if (!this.gridEels.length) this.rebuildGrids();

    // bots read last tick's grid (one frame old), which is plenty for steering
    for (const e of this.eels) if (e.alive && e.bot) this.botThink(e, dt);
    this.frostOwners = this.eels.filter(e => e.alive && this.has(e, 'frost'));
    for (const e of this.eels) if (e.alive) this.move(e, dt);
    this.rebuildGrids();
    for (const e of this.eels) if (e.alive) this.eat(e, dt);
    this.collide();
    this.updateFood(dt);
    for (const p of this.powerups) p.ph += dt * 2;
    if (this.drops.length && this.tick % 30 === 0) this.drops = this.drops.filter(d => d.until > this.time);
    if (this.powersOn && this.powerups.length < powerCountOf(this.mode) && this.rand() < dt / 4 * (powerCountOf(this.mode) / POWER_COUNT)) this.spawnPower();

    // respawn bots after a short pause so the arena keeps its crowd
    for (let i = this.eels.length - 1; i >= 0; i--) {
      const e = this.eels[i];
      if (!e.alive && e.bot && this.time >= e.respawnAt) {
        this.eels.splice(i, 1);
        const b = this.spawnBot(), m = this.respawnMass();
        if (m > START_MASS) this.setMass(b, m);
      }
    }
  }

  private move(e: Eel, dt: number) {
    const r = radiusOf(e.mass);
    // turn toward wanted heading
    let d = e.want - e.angle;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const tr = turnRate(r) * (e.boost ? 0.8 : 1) * (this.has(e, 'swift') ? 1.8 : 1) * dt;
    const turn = Math.max(-tr, Math.min(tr, d));
    e.angle += turn;
    if (e.bot) e.spin += Math.abs(turn);

    const surge = this.has(e, 'surge');
    const boosting = e.boost && (e.mass > MIN_BOOST_MASS || surge);
    const spd = BASE_SPEED * (boosting ? BOOST_MULT * (surge ? 1.2 : 1) : 1) * speedFactor(r) * (this.frozen(e) ? 0.55 : 1);
    const h = e.pts[0];
    h.x += Math.cos(e.angle) * spd * dt;
    h.y += Math.sin(e.angle) * spd * dt;

    // lay body points behind the head at fixed spacing (pts[1] trails pts[0])
    let ax = e.pts[1].x, ay = e.pts[1].y;
    let dx = h.x - ax, dy = h.y - ay, dist = Math.hypot(dx, dy);
    for (let guard = 0; dist >= SP * 2 && guard < 40; guard++) {
      ax += (dx / dist) * SP; ay += (dy / dist) * SP;
      e.pts.splice(1, 0, { x: ax, y: ay });
      dx = h.x - ax; dy = h.y - ay; dist = Math.hypot(dx, dy);
    }

    if (boosting && !surge) {
      const lose = BOOST_COST * dt * (1 + e.mass / 5000) * (this.mode.twist?.boostCost ?? 1);
      e.mass -= lose;
      e.dropAcc += lose;
      if (e.dropAcc > 1.4) {
        const t = e.pts[e.pts.length - 1];
        const g = this.spawnFood(t.x + (this.rand() - 0.5) * 8, t.y + (this.rand() - 0.5) * 8, e.dropAcc * 0.75);
        g.hue = e.skin % 7;
        e.dropAcc = 0;
      }
    }
    if (e.mass > UPKEEP_FREE) e.mass -= upkeepRate(e.mass) * dt;
    const n = Math.ceil(lengthOf(e.mass) / SP);
    if (e.pts.length > n) e.pts.length = Math.max(n, 3);
    this.tighten(e);

    if (Math.hypot(h.x, h.y) > ARENA_R - r * 0.5) this.kill(e, null);
  }

  /** The body's path smooths out toward the tail, so a tight loop slowly closes as it moves down the snake. */
  private tighten(e: Eel) {
    const P = e.pts, n = P.length;
    if (n < 40) return;
    const s0 = Math.max(6, Math.floor(n * 0.25)), span = n - s0;
    for (let i = s0; i < n - 6; i++) {
      const w = COIL * (i - s0) / span, a = P[i - 6], b = P[i + 6], p = P[i];
      p.x += w * ((a.x + b.x) / 2 - p.x); p.y += w * ((a.y + b.y) / 2 - p.y);
    }
  }

  private eat(e: Eel, _dt: number) {
    const h = e.pts[0];
    const r = radiusOf(e.mass);
    const reach = (r + 26 + r * 0.6) * (this.has(e, 'magnet') ? 3.2 : 1);
    this.forFoodNear(h.x, h.y, reach, g => {
      const dx = g.x - h.x, dy = g.y - h.y;
      if (dx * dx + dy * dy < reach * reach) { g.eatenBy = e.id; g.t = 0; }
    });
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const p = this.powerups[i], dx = p.x - h.x, dy = p.y - h.y, lim = r + 36;   // matches the drawn orb ring
      if (dx * dx + dy * dy < lim * lim) {
        e.pw[p.type] = this.time + POWERS[p.type].secs;
        this.powerups.splice(i, 1);
        if (p.type === 'feast') {
          // a ring of rich food just ahead of you
          for (let k = 0; k < 28; k++) {
            const a = (k / 28) * Math.PI * 2, d = 90 + this.rand() * 140;
            const g = this.spawnFood(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 2.2, true);
            g.hue = k % 7;
            g.vx = Math.cos(a) * 60; g.vy = Math.sin(a) * 60;
          }
        }
        this.events.push({ type: 'power', eel: e, power: p.type });
      }
    }
  }

  private grow(e: Eel, v: number) {
    const before = e.mass;
    e.mass += v;
    e.bestMass = Math.max(e.bestMass, e.mass);
    // tail grows naturally because the trim target is larger; nothing else to do
    if (Math.floor(e.mass / 10) > Math.floor(before / 10)) { /* milestone hook */ }
  }

  private updateFood(dt: number) {
    let alive = 0;
    for (const g of this.food) {
      if (g.dead) continue;
      g.ph += dt * 3;
      if (g.vx || g.vy) {
        g.x += g.vx * dt; g.y += g.vy * dt;
        g.vx *= Math.pow(0.04, dt); g.vy *= Math.pow(0.04, dt);
        if (Math.abs(g.vx) + Math.abs(g.vy) < 2) { g.vx = 0; g.vy = 0; }
      }
      if (g.eatenBy >= 0) {
        const e = this.eels.find(x => x.id === g.eatenBy);
        if (!e || !e.alive) { g.eatenBy = -1; continue; }
        g.t += dt;
        const h = e.pts[0];
        const k = Math.min(1, dt * 14);
        g.x += (h.x - g.x) * k; g.y += (h.y - g.y) * k;
        if (g.t > (this.has(e, 'magnet') ? 0.22 : 0.12)) {
          g.dead = true;
          const v = g.v * (this.has(e, 'double') ? 2 : 1) * (this.mode.twist?.foodMult ?? 1);
          this.grow(e, v);
          this.events.push({ type: 'eat', eel: e, v });
        }
        continue;
      }
      if ((g.big || g.v >= 1.6) && this.time - g.born > DROP_LIFE) { g.dead = true; continue; }   // rich drops dry up if nobody eats them
      alive++;
    }
    // compact occasionally
    if (this.food.length > alive + 600) this.food = this.food.filter(g => !g.dead);
    // keep the arena stocked with natural glimmers
    const natural = this.food.reduce((n, g) => n + (!g.dead && !g.big && g.v < 1.6 ? 1 : 0), 0);
    const target = foodTargetOf(this.mode);
    for (let i = natural; i < target && i < natural + 30; i++) this.spawnFood();
    if (this.time >= this.nextBloom) { this.nextBloom = this.time + BLOOM_EVERY * (0.8 + this.rand() * 0.4); this.bloom(); }
    if (this.blooms.length && this.blooms[0].until < this.time) this.blooms.shift();
  }

  private collide() {
    for (const e of this.eels) {
      if (!e.alive || this.time < e.graceUntil ) continue;
      const h = e.pts[0];
      const r = radiusOf(e.mass);
      let hit: Eel | null = null, at = 0;
      this.forBodyNear(h.x, h.y, r + 60, (o, i) => {
        if (o === e || !o.alive || this.time < o.graceUntil) return;   // spawn grace is harmless both ways
        const lim = hitLimit(r, radiusOf(o.mass)), P = o.pts;
        for (let j = Math.max(0, i - 2), end = Math.min(P.length, i + STRIDE + 2); j < end; j++) {
          const dx = P[j].x - h.x, dy = P[j].y - h.y;
          if (dx * dx + dy * dy < lim * lim) { hit = o; at = j / P.length; return true; }
        }
      });
      if (hit && this.has(e, 'shield')) {
        // the shield pops instead: a moment of ghosting to slip free
        e.pw.shield = 0;
        e.graceUntil = this.time + 1.2;
        this.events.push({ type: 'power', eel: e, power: 'shield', v: -1 });
      } else if (hit) this.kill(e, hit, at);
    }
  }

  /** `at`: where along the killer's body the crash was (0 head, 1 tail) */
  kill(e: Eel, by: Eel | null, at = 0) {
    if (!e.alive) return;
    e.alive = false;
    e.boost = false;
    e.killedBy = by ? by.name : 'the arena wall';
    e.respawnAt = this.time + 1.5 + this.rand() * 2.5;
    let king = true;
    for (const o of this.eels) if (o !== e && o.alive && o.mass > e.mass) { king = false; break; }
    king = king && e.mass > 150;
    if (by) { by.kills++; this.events.push({ type: 'kill', eel: by, other: e, v: at }); if (king) this.events.push({ type: 'king', eel: by, other: e }); }
    // remember where the feast is: bots smell fresh drops from far off
    if (e.mass > 40) { const mid = e.pts[Math.floor(e.pts.length / 3)]; this.drops.push({ x: mid.x, y: mid.y, v: e.mass * 0.8, until: this.time + 6 }); }
    this.events.push({ type: 'die', eel: e, other: by ?? undefined });
    // scatter glimmers along the body: worth most of the mass
    // the king's fall pays a bounty on top
    const total = e.mass * (king ? 1.15 : 0.92);
    const r = radiusOf(e.mass);
    // giants (30k+) drop a dense white river of light along the body instead of a few huge blobs
    const giant = e.mass > 3000;
    const step = Math.max(1, Math.floor(e.pts.length / Math.min(giant ? 1400 : 260, Math.max(8, e.mass / 2.5))));
    const count = Math.ceil(e.pts.length / step);
    const each = total / count;
    const spread = giant ? r * 0.7 : r * 0.55;
    let k = 0;
    for (let i = 0; i < e.pts.length; i += step, k++) {
      const p = e.pts[i];
      if (Math.hypot(p.x, p.y) > ARENA_R - 20) continue;
      const g = this.spawnFood(p.x + (this.rand() - 0.5) * spread, p.y + (this.rand() - 0.5) * spread, each, each > 2.2);
      g.hue = giant ? (k % 4 === 0 ? e.skin % 7 : WHITE_HUE) : (e.skin + (i % 3 === 0 ? 0 : 1)) % 7;
      const a = this.rand() * 6.28, s = 4 + this.rand() * 14;
      g.vx = Math.cos(a) * s; g.vy = Math.sin(a) * s;
    }
  }

  // ---------- bots ----------
  /** Danger score for travelling from p along angle a. 0 = clear, 1 = certain crash. */
  private danger(e: Eel, a: number, look: number, r: number, spd: number): number {
    const h = e.pts[0];
    let worst = 0;
    // sample densely enough that a thin body can't slip between two samples
    const steps = Math.min(8, Math.max(4, Math.ceil(look / (r + 30))));
    for (let s = 1; s <= steps; s++) {
      const t = (s / steps) * look;
      const x = h.x + Math.cos(a) * t, y = h.y + Math.sin(a) * t;
      // wall
      const wall = Math.hypot(x, y) - (ARENA_R - r * 2 - 30);
      if (wall > 0) worst = Math.max(worst, 1 - (s - 1) / steps * 0.5);
      let found = false;
      this.forBodyNear(x, y, r + 60, (o, _i, p) => {
        if (o === e || !o.alive || this.time < o.graceUntil) return;
        const or = radiusOf(o.mass);
        const dx = p.x - x, dy = p.y - y;
        const lim = r + or + 20;
        if (dx * dx + dy * dy < lim * lim) { found = true; return true; }
      });
      // other heads, projected forward to when we'd arrive at this sample
      if (!found) {
        const tArrive = t / spd;
        for (const o of this.nearHeads) {
          const or = radiusOf(o.mass);
          const os = BASE_SPEED * (o.boost ? BOOST_MULT : 1);
          for (const k of [0.5, 1]) {
            const px = o.pts[0].x + Math.cos(o.angle) * os * tArrive * k, py = o.pts[0].y + Math.sin(o.angle) * os * tArrive * k;
            const dx = px - x, dy = py - y, lim = r + or + 26;
            if (dx * dx + dy * dy < lim * lim) { found = true; break; }
          }
          if (found) break;
        }
      }
      if (found) { worst = Math.max(worst, 1 - (s - 1) / steps * 0.6); break; }
    }
    return worst;
  }
  private nearHeads: Eel[] = [];
  drops: { x: number; y: number; v: number; until: number }[] = [];

  private botThink(e: Eel, dt: number) {
    e.think -= dt;
    const h = e.pts[0];
    const r = radiusOf(e.mass);
    const spd = BASE_SPEED * (e.boost ? BOOST_MULT : 1);
    // skilled bots look further ahead and re-think more often
    const look = r * 3 + spd * (0.55 + e.skill * 0.6);

    // steering runs every other tick per bot (alternating), target choice every ~0.2-0.5 s
    if ((this.tick + e.id) % 3 && !e.boost) return;   // steering runs every third tick per bot
    this.nearHeads.length = 0;
    for (const o of this.eels) {
      if (o === e || !o.alive) continue;
      const dx = o.pts[0].x - h.x, dy = o.pts[0].y - h.y, lim = look + 260;
      if (dx * dx + dy * dy < lim * lim) this.nearHeads.push(o);
    }
    // circling on the spot (turned a full lap or more, went nowhere)? break out toward open water
    if (this.time - e.anchorT > 3) {
      const moved = Math.hypot(h.x - e.anchor.x, h.y - e.anchor.y);
      if (e.spin > Math.PI * 2 && moved < 220 && e.mode !== 'hunt') {   // coiling round prey is on purpose
        const a = e.angle + (this.rand() - 0.5) * 1.2, d = 700;
        let tx = h.x + Math.cos(a) * d, ty = h.y + Math.sin(a) * d;
        if (Math.hypot(tx, ty) > ARENA_R * 0.8) { tx = h.x * 0.4; ty = h.y * 0.4; }
        e.target = { x: tx, y: ty }; e.mode = 'roam'; e.think = 1.4;
      }
      e.spin = 0; e.anchor = { x: h.x, y: h.y }; e.anchorT = this.time;
    }
    if (e.think <= 0) {
      e.think = 0.18 + (1 - e.skill) * 0.25 + this.rand() * 0.1;
      this.botChooseTarget(e, r);
    }

    // preferred heading toward the current target
    let pref = e.angle;
    if (e.target) pref = Math.atan2(e.target.y - h.y, e.target.x - h.x);
    // drift back toward the middle when roaming near the wall
    const fromC = Math.hypot(h.x, h.y);
    if (fromC > ARENA_R * 0.82 && e.mode !== 'hunt') pref = Math.atan2(-h.y, -h.x) + Math.sin(this.time + e.id) * 0.5;

    // check a fan of headings and take the best mix of "toward target" and "safe"
    const fan = e.skill > 0.6 ? 9 : 7;
    const spread = Math.PI * (0.55 + e.skill * 0.4);
    let best = pref, bestScore = -1e9, prefDanger = 0;
    for (let k = 0; k < fan; k++) {
      const off = (k / (fan - 1) - 0.5) * 2 * spread;
      const a = e.angle + off;
      const dang = this.danger(e, a, look, r, spd);
      let dd = a - pref; dd = Math.atan2(Math.sin(dd), Math.cos(dd));
      const score = -Math.abs(dd) * 0.5 - dang * (5 + e.skill * 6);
      if (score > bestScore) { bestScore = score; best = a; }
      if (Math.abs(off) < spread / fan) prefDanger = dang;
    }
    // also check the target heading directly
    const dPref = this.danger(e, pref, look, r, spd);
    if (-dPref * (5 + e.skill * 6) > bestScore) best = pref;
    // boxed in? clever bots scan all the way round, shorter range, for any gap at all
    if (bestScore < -0.6 * (5 + e.skill * 6) && e.skill > 0.3) {
      let leastD = 2;
      for (let k = 0; k < 16; k++) {
        const a = e.angle + (k / 16) * Math.PI * 2;
        const d = this.danger(e, a, look * 0.6, r, spd) + Math.abs(Math.atan2(Math.sin(a - e.angle), Math.cos(a - e.angle))) * 0.05;
        if (d < leastD) { leastD = d; best = a; }
      }
    }
    e.want = best;

    // boost: chasing a hunt target, fleeing danger, or sprinting to a juicy drop
    const ahead = prefDanger;
    let boost = false;
    if (e.mode === 'hunt') {
      if (dPref > (this.has(e, 'shield') ? 0.5 : 0.25)) { e.mode = 'roam'; e.think = 0; }   // the cut-off isn't safe: give up the chase
      else if (e.mass > 40) boost = true;
    }
    if (e.mode === 'flee' && e.skill > 0.45 && e.mass > 25) boost = true;
    if (e.mode === 'feed' && e.target && e.mass > 30 && e.skill > 0.5) {
      const dx = e.target.x - h.x, dy = e.target.y - h.y;
      const far = (e.target as any).drop ? 750 : 400;
      if (dx * dx + dy * dy < far * far && (e.target as any).rich) boost = true;
    }
    if (ahead > 0.7 && e.skill < 0.4) boost = false;
    // look before leaping: unless it's an escape, only boost when the way to the target is completely clear
    // (reckless boosting was what killed the clever bots; this halves their deaths)
    if (boost && e.mode !== 'flee' && dPref > 0) boost = false;
    e.boost = boost && e.mass > MIN_BOOST_MASS + 12;
  }

  private botChooseTarget(e: Eel, r: number) {
    const h = e.pts[0];
    // 1) hunt: a smaller eel's head nearby that we can cut off
    if (e.skill > 0.35 && e.mass > 60) {
      let prey: Eel | null = null, pd = 1e12;
      for (const o of this.eels) {
        if (o === e || !o.alive || o.mass > e.mass * (this.has(e, 'shield') ? 1.1 : 0.8) || this.has(o, 'shield') || this.time < o.graceUntil) continue;
        const dx = o.pts[0].x - h.x, dy = o.pts[0].y - h.y, d = dx * dx + dy * dy;
        const range = 260 + e.skill * 320;
        if (d < range * range && d < pd) { pd = d; prey = o; }
      }
      // humans are fair game but not favoured: same rules as for bots
      const ahead = prey ? Math.cos(Math.atan2(prey.pts[0].y - h.y, prey.pts[0].x - h.x) - e.angle) : -1;
      if (prey && ahead > 0.1 && this.rand() < 0.2 + e.skill * 0.4 + (this.has(e, 'shield') || this.has(e, 'frost') ? 0.3 : 0)) {
        const lead = 90 + radiusOf(prey.mass) * 4 + e.skill * 80;
        e.target = { x: prey.pts[0].x + Math.cos(prey.angle) * lead, y: prey.pts[0].y + Math.sin(prey.angle) * lead };
        // a much bigger, clever snake coils around its prey instead: orbit the prey's head so its body closes the ring
        if (e.skill > 0.6 && e.mass > prey.mass * 3 && e.pts.length * SP > 900) {
          const bearing = Math.atan2(h.y - prey.pts[0].y, h.x - prey.pts[0].x);
          const ring = radiusOf(prey.mass) + radiusOf(e.mass) * 2 + 70;
          e.target = { x: prey.pts[0].x + Math.cos(bearing + 0.8) * ring, y: prey.pts[0].y + Math.sin(bearing + 0.8) * ring };
        }
        e.mode = 'hunt';
        e.huntId = prey.id;
        return;
      }
    }
    // 2) flee: a much bigger head close and pointed our way
    for (const o of this.eels) {
      if (o === e || !o.alive || o.mass < e.mass * 1.5) continue;
      const dx = h.x - o.pts[0].x, dy = h.y - o.pts[0].y, d = Math.hypot(dx, dy);
      if (d < 180 + r * 4) {
        const facing = Math.cos(Math.atan2(dy, dx) - o.angle);
        if (facing > 0.6 && this.rand() < e.skill) {
          const a = Math.atan2(dy, dx) + (this.rand() < 0.5 ? 1.2 : -1.2);
          e.target = { x: h.x + Math.cos(a) * 400, y: h.y + Math.sin(a) * 400 };
          e.mode = 'flee';
          return;
        }
      }
    }
    // 3) feed: best value-per-distance glimmer nearby
    // 3a) scavenge: a fresh knockout is the richest food in the arena
    if (e.skill > 0.4) {
      let drop: { x: number; y: number; v: number } | null = null, ds = 0;
      const smell = 700 + e.skill * 700;
      for (const d of this.drops) {
        if (d.until < this.time) continue;
        const dist = Math.hypot(d.x - h.x, d.y - h.y);
        if (dist > smell || dist < 160) continue;   // once there, ordinary feeding takes over
        // a pile-up is a death trap: skip a drop that's already crowded with other heads
        let crowd = 0;
        for (const o of this.eels) if (o !== e && o.alive && (o.pts[0].x - d.x) ** 2 + (o.pts[0].y - d.y) ** 2 < 320 * 320) crowd++;
        if (crowd >= 2) continue;
        const s = d.v / (dist + 200);
        if (s > ds) { ds = s; drop = d; }
      }
      if (drop && ds > 0.08 && this.rand() < e.skill) {
        e.target = { x: drop.x, y: drop.y, rich: true, drop: true } as Pt;
        e.mode = 'feed';
        return;
      }
    }
    let best: Glimmer | null = null, bestS = 0;
    const range = 300 + e.skill * 260;
    // food inside our own turning circle can't be reached without looping round it forever: skip it
    const turnR = BASE_SPEED / (turnRate(r) * (this.has(e, 'swift') ? 1.8 : 1));
    const px = -Math.sin(e.angle), py = Math.cos(e.angle);
    const lcx = h.x + px * turnR, lcy = h.y + py * turnR, rcx = h.x - px * turnR, rcy = h.y - py * turnR;
    const lim2 = (turnR * 0.92) ** 2;
    this.forFoodNear(h.x, h.y, range, g => {
      if ((g.x - lcx) ** 2 + (g.y - lcy) ** 2 < lim2 || (g.x - rcx) ** 2 + (g.y - rcy) ** 2 < lim2) return;
      const dx = g.x - h.x, dy = g.y - h.y, d = Math.hypot(dx, dy) + 30;
      let dd = Math.atan2(dy, dx) - e.angle; dd = Math.atan2(Math.sin(dd), Math.cos(dd));
      const s = (g.v / d) * (1.2 - Math.abs(dd) / Math.PI * (0.4 + e.skill * 0.5));
      if (s > bestS) { bestS = s; best = g; }
    });
    // power-ups are worth a detour
    for (const p of this.powerups) {
      const dx = p.x - h.x, dy = p.y - h.y, d = Math.hypot(dx, dy) + 30;
      if (d > range) continue;
      const s = 18 / d;
      if (s > bestS) { bestS = s; best = { x: p.x, y: p.y, v: 18 } as Glimmer; }
    }
    if (best) {
      const g = best as Glimmer;
      e.target = { x: g.x, y: g.y, rich: g.v > 2 } as Pt;
      e.mode = 'feed';
      return;
    }
    // 4) roam
    if (!e.target || e.mode !== 'roam' || this.rand() < 0.1) {
      const p = this.randomPoint(600);
      e.target = { x: (p.x + h.x * 2) / 3, y: (p.y + h.y * 2) / 3 };
    }
    e.mode = 'roam';
  }

  // ---------- queries ----------
  leaderboard(): Eel[] {
    return this.eels.filter(e => e.alive).sort((a, b) => b.mass - a.mass);
  }
}

export const scoreOf = (e: Eel) => Math.floor(e.mass * 10);
