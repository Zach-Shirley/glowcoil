// Canvas renderer: abyss backdrop, glimmers, eels with pre-rendered glow sprites, arena rim.
import { ARENA_R, MIN_BOOST_MASS, POWERS, radiusOf, type World, type Eel, type PowerType } from './world';

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; text?: string }

export interface Skin { name: string; a: string; b: string; glow: string; bands?: [string, string][] }
export const SKINS: Skin[] = [
  { name: 'Ember', a: '#ff3b4e', b: '#8a0f2a', glow: '#ff2a48' },
  { name: 'Voltage', a: '#38e8ff', b: '#0b4f8a', glow: '#2fd6ff' },
  { name: 'Toxic', a: '#9dff3a', b: '#1f7a2c', glow: '#8cff2a' },
  { name: 'Orchid', a: '#e45bff', b: '#55137a', glow: '#d040ff' },
  { name: 'Solar', a: '#ffc93b', b: '#a1450a', glow: '#ffb020' },
  { name: 'Frost', a: '#e8f6ff', b: '#4a6c9a', glow: '#bfe6ff' },
  { name: 'Coral', a: '#ff7a59', b: '#7a1f3d', glow: '#ff6a4a' },
  { name: 'Abyss', a: '#7b6bff', b: '#1c1658', glow: '#6a5aff' },
  { name: 'Mint', a: '#4dffc3', b: '#0b6b5a', glow: '#2affb4' },
  { name: 'Rose', a: '#ff6fb1', b: '#7d1450', glow: '#ff4fa0' },
  { name: 'Lava', a: '#ff8a1f', b: '#4a0a06', glow: '#ff5a10' },
  { name: 'Phantom', a: '#cbbcff', b: '#251c45', glow: '#a894ff' },
  { name: 'Lagoon', a: '#3bffea', b: '#1b2f8a', glow: '#2ad8ff' },
  { name: 'Bubblegum', a: '#ffb3e6', b: '#a02a8a', glow: '#ff8ad8' },
  { name: 'Midnight', a: '#5a7bff', b: '#0a0a26', glow: '#4a6aff' },
  // unlockable pattern skins (earned through missions; bots never wear them)
  { name: 'Gold', a: '#ffe27a', b: '#a86a00', glow: '#ffc83a', bands: [['#fff3b0', '#c48a10'], ['#ffd34a', '#8a5600'], ['#ffe68a', '#a87010']] },
  { name: 'Candy', a: '#ff3b5c', b: '#8a0f2a', glow: '#ff5a7a', bands: [['#ff4a66', '#8a0f2a'], ['#ffffff', '#c9b0c8']] },
  { name: 'Rainbow', a: '#ff4a5e', b: '#7a1030', glow: '#ff8ad8', bands: [['#ff4a5e', '#7a1030'], ['#ff9a2a', '#7a3a06'], ['#ffe24a', '#8a6a06'], ['#5aff6a', '#106a20'], ['#3ad8ff', '#0b4f8a'], ['#9a6aff', '#3a1a80']] },
  { name: 'Aurora', a: '#4dffc3', b: '#0b6b5a', glow: '#38e8ff', bands: [['#4dffc3', '#0b6b5a'], ['#38e8ff', '#0b4f8a'], ['#b46bff', '#3a1470'], ['#38e8ff', '#0b4f8a']] },
  { name: 'Galaxy', a: '#9a8aff', b: '#2a1f6a', glow: '#8a7aff', bands: [['#9a8aff', '#2a1f6a'], ['#4a3aa0', '#140c40'], ['#ff8ad8', '#5a1450'], ['#4a3aa0', '#140c40']] },
  { name: 'Tiger', a: '#ff9a1f', b: '#8a3a06', glow: '#ff8a10', bands: [['#ffa52a', '#8a3a06'], ['#ffa52a', '#8a3a06'], ['#3a2414', '#120a06']] },
  // your own bead pattern (built in the bead maker); its beads are filled in from your saved profile
  { name: 'Beads', a: '#ff3b4e', b: '#8a0f2a', glow: '#ff2a48', bands: [['#ff3b4e', '#8a0f2a']] },
];
export const BASE_SKINS = 15;
export const BEAD_SKIN = 21;
export type BeadKind = 'glow' | 'pearl' | 'gem' | 'metal' | 'star';
export interface Bead { id: string; name: string; a: string; b: string; glow: string; kind: BeadKind }
/** The first ten are free; the jewels after them unlock through achievements. */
export const BEADS: Bead[] = [
  { id: 'ember', name: 'Ember', a: '#ff3b4e', b: '#8a0f2a', glow: '#ff2a48', kind: 'glow' },
  { id: 'volt', name: 'Voltage', a: '#38e8ff', b: '#0b4f8a', glow: '#2fd6ff', kind: 'glow' },
  { id: 'toxic', name: 'Toxic', a: '#9dff3a', b: '#1f7a2c', glow: '#8cff2a', kind: 'glow' },
  { id: 'orchid', name: 'Orchid', a: '#e45bff', b: '#55137a', glow: '#d040ff', kind: 'glow' },
  { id: 'solar', name: 'Solar', a: '#ffc93b', b: '#a1450a', glow: '#ffb020', kind: 'glow' },
  { id: 'frost', name: 'Frost', a: '#e8f6ff', b: '#4a6c9a', glow: '#bfe6ff', kind: 'glow' },
  { id: 'coral', name: 'Coral', a: '#ff7a59', b: '#7a1f3d', glow: '#ff6a4a', kind: 'glow' },
  { id: 'abyss', name: 'Abyss', a: '#7b6bff', b: '#2a2070', glow: '#6a5aff', kind: 'glow' },
  { id: 'mint', name: 'Mint', a: '#4dffc3', b: '#0b6b5a', glow: '#2affb4', kind: 'glow' },
  { id: 'rose', name: 'Rose', a: '#ff6fb1', b: '#7d1450', glow: '#ff4fa0', kind: 'glow' },
  { id: 'pearl', name: 'Pearl', a: '#fffaf2', b: '#b9a6cc', glow: '#ffe8f6', kind: 'pearl' },
  { id: 'gold', name: 'Gold', a: '#ffe68a', b: '#9a6000', glow: '#ffc83a', kind: 'metal' },
  { id: 'chrome', name: 'Chrome', a: '#ffffff', b: '#5a6a7e', glow: '#cfe8ff', kind: 'metal' },
  { id: 'ruby', name: 'Ruby', a: '#ff5a78', b: '#7a0820', glow: '#ff2a48', kind: 'gem' },
  { id: 'emerald', name: 'Emerald', a: '#6affa8', b: '#0a5a2a', glow: '#2aff8a', kind: 'gem' },
  { id: 'sapphire', name: 'Sapphire', a: '#6aa6ff', b: '#0a1a7a', glow: '#3a7aff', kind: 'gem' },
  { id: 'amethyst', name: 'Amethyst', a: '#cf8aff', b: '#3a0a6a', glow: '#a05aff', kind: 'gem' },
  { id: 'onyx', name: 'Onyx', a: '#8a8aa6', b: '#0a0a14', glow: '#b8b8ff', kind: 'gem' },
  { id: 'star', name: 'Starlight', a: '#fff6b0', b: '#c08a10', glow: '#ffe24a', kind: 'star' },
];
export const FREE_BEADS = 10;
export const beadById = (id: string) => BEADS.find(b => b.id === id);
export interface Theme { name: string; bg: [string, string, string]; snow: string; dots: string; outside: string; rim: string; swatch: string }
export const THEMES: Theme[] = [
  { name: 'Crimson Abyss', bg: ['#1a0b1f', '#0d0612', '#040207'], snow: '#c9a8ff', dots: '#5a2a6a', outside: 'rgba(70,6,18,0.55)', rim: '255,60,90', swatch: '#ff3b4e' },
  { name: 'Nebula', bg: ['#0f0d2e', '#070618', '#020208'], snow: '#9fd4ff', dots: '#2d3a7a', outside: 'rgba(16,10,60,0.6)', rim: '120,140,255', swatch: '#7b6bff' },
  { name: 'Toxic Bog', bg: ['#0b1d12', '#06100a', '#020503'], snow: '#b8ff9a', dots: '#1f5a2c', outside: 'rgba(20,50,8,0.55)', rim: '140,255,80', swatch: '#9dff3a' },
  { name: 'Solar Deep', bg: ['#22120a', '#120905', '#050302'], snow: '#ffd59a', dots: '#6a3a14', outside: 'rgba(70,30,4,0.55)', rim: '255,170,50', swatch: '#ffb020' },
  { name: 'Glacier', bg: ['#123848', '#08202c', '#020c12'], snow: '#f0fdff', dots: '#2f7088', outside: 'rgba(10,60,90,0.6)', rim: '140,240,255', swatch: '#5fe0ff' },
  { name: 'Synthwave', bg: ['#30103a', '#180820', '#060208'], snow: '#ffb0ee', dots: '#7a2878', outside: 'rgba(80,6,70,0.6)', rim: '255,90,210', swatch: '#ff4fc8' },
];
export const FOOD_COLORS = ['#ff3b5c', '#38e8ff', '#9dff3a', '#e45bff', '#ffc93b', '#ff7a59', '#4dffc3'];

function sprite(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  return c;
}
const glowSprite = (col: string) => sprite(128, (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, col + 'aa'); gr.addColorStop(0.35, col + '44'); gr.addColorStop(1, col + '00');
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
});
// colour helpers: dark skins get their shadows lifted so they never melt into the black arena
const rgbOf = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hexOf = (c: number[]) => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a: string, b: string, t: number) => { const x = rgbOf(a), y = rgbOf(b); return hexOf(x.map((v, i) => v + (y[i] - v) * t)); };
const lum = (h: string) => { const [r, g, b] = rgbOf(h); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
/** The skin's shade colour, lifted toward its bright colour when it's too dark to read on black. */
const shadeOf = (sk: Skin) => { const l = lum(sk.b); return l < 0.16 ? mix(sk.b, sk.a, Math.min(0.55, (0.16 - l) * 4 + 0.2)) : sk.b; };
const ballSprite = (a: string, b: string, rim: string) => sprite(96, (g, s) => {
  const gr = g.createRadialGradient(s * 0.4, s * 0.36, s * 0.04, s / 2, s / 2, s / 2);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.16, a); gr.addColorStop(0.72, b); gr.addColorStop(1, mix(b, '#05030a', 0.6));
  g.fillStyle = gr; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 1, 0, 6.29); g.fill();
  // a faint coloured rim so every segment has an edge against the dark
  g.strokeStyle = rim + '66'; g.lineWidth = s * 0.035; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - s * 0.03, 0, 6.29); g.stroke();
});
/** One bead of a bead skin, drawn in its own style. */
export const beadSprite = (bd: Bead) => {
  if (bd.kind === 'glow') return ballSprite(bd.a, bd.b, bd.glow);
  return sprite(96, (g, s) => {
    const c = s / 2, R = s / 2 - 1;
    g.save(); g.beginPath(); g.arc(c, c, R, 0, 6.29); g.clip();
    if (bd.kind === 'pearl') {
      const gr = g.createRadialGradient(s * 0.38, s * 0.34, s * 0.02, c, c, R);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, bd.a); gr.addColorStop(0.85, bd.b); gr.addColorStop(1, mix(bd.b, '#05030a', 0.5));
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
      g.globalAlpha = 0.35; g.strokeStyle = '#9ff0ff'; g.lineWidth = s * 0.08; g.beginPath(); g.arc(c, c, R * 0.72, 0.4, 1.9); g.stroke();
      g.strokeStyle = '#ffb0e8'; g.beginPath(); g.arc(c, c, R * 0.72, 3.5, 4.6); g.stroke(); g.globalAlpha = 1;
    } else if (bd.kind === 'metal') {
      const gr = g.createLinearGradient(0, 0, s * 0.3, s);
      gr.addColorStop(0, bd.a); gr.addColorStop(0.3, bd.b); gr.addColorStop(0.48, bd.a); gr.addColorStop(0.62, mix(bd.b, '#000000', 0.35)); gr.addColorStop(0.85, bd.a); gr.addColorStop(1, bd.b);
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
    } else if (bd.kind === 'gem') {
      // faceted: eight wedges around a bright table
      g.fillStyle = bd.b; g.fillRect(0, 0, s, s);
      for (let k = 0; k < 8; k++) {
        const a0 = k / 8 * 6.283 - 0.39, a1 = a0 + 0.785, lit = 0.5 + 0.5 * Math.cos(a0 + 0.39 + 2.3);
        g.fillStyle = mix(bd.b, bd.a, 0.25 + lit * 0.7);
        g.beginPath(); g.moveTo(c + Math.cos(a0) * R * 0.45, c + Math.sin(a0) * R * 0.45); g.lineTo(c + Math.cos(a0) * R * 1.05, c + Math.sin(a0) * R * 1.05);
        g.lineTo(c + Math.cos(a1) * R * 1.05, c + Math.sin(a1) * R * 1.05); g.lineTo(c + Math.cos(a1) * R * 0.45, c + Math.sin(a1) * R * 0.45); g.closePath(); g.fill();
      }
      g.fillStyle = mix(bd.a, '#ffffff', 0.25); g.beginPath();
      for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283 - 0.39; g[k ? 'lineTo' : 'moveTo'](c + Math.cos(a) * R * 0.45, c + Math.sin(a) * R * 0.45); }
      g.closePath(); g.fill();
    } else {
      const gr = g.createRadialGradient(s * 0.4, s * 0.36, s * 0.04, c, c, R);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.2, bd.a); gr.addColorStop(0.8, bd.b); gr.addColorStop(1, mix(bd.b, '#05030a', 0.6));
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
    }
    g.restore();
    // shine and sparkle
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.ellipse(s * 0.36, s * 0.3, s * 0.11, s * 0.06, -0.7, 0, 6.29); g.fill();
    if (bd.kind === 'star' || bd.kind === 'gem') {
      const x = bd.kind === 'star' ? c : s * 0.66, y = bd.kind === 'star' ? c : s * 0.62, q = bd.kind === 'star' ? s * 0.3 : s * 0.13;
      g.fillStyle = '#ffffff'; g.beginPath();
      g.moveTo(x, y - q); g.quadraticCurveTo(x, y, x + q, y); g.quadraticCurveTo(x, y, x, y + q); g.quadraticCurveTo(x, y, x - q, y); g.quadraticCurveTo(x, y, x, y - q); g.fill();
    }
    g.strokeStyle = bd.glow + '88'; g.lineWidth = s * 0.035; g.beginPath(); g.arc(c, c, R - s * 0.02, 0, 6.29); g.stroke();
  });
};
const foodSprite = (col: string) => sprite(64, (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.14, col); gr.addColorStop(0.32, col + '88'); gr.addColorStop(1, col + '00');
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
});

export class Renderer {
  ctx: CanvasRenderingContext2D;
  w = 0; h = 0; dpr = 1;
  cam = { x: 0, y: 0, z: 1 };
  private glows: HTMLCanvasElement[];
  private balls: HTMLCanvasElement[][];   // sprites cycled band by band along the body
  private beadCache = new Map<string, HTMLCanvasElement>();
  private beadSprite(id: string) { let c = this.beadCache.get(id); if (!c) { c = beadSprite(beadById(id) ?? BEADS[0]); this.beadCache.set(id, c); } return c; }
  /** Fill in the bead skin from a saved pattern. */
  setBeads(ids: string[]) {
    const L = ids.map(id => beadById(id) ?? BEADS[0]), f = L[0], sk = SKINS[BEAD_SKIN];
    sk.a = f.a; sk.b = f.b; sk.glow = f.glow; sk.bands = L.map(b => [b.a, b.b]);
    this.balls[BEAD_SKIN] = ids.map(id => this.beadSprite(id)); this.heads[BEAD_SKIN] = this.balls[BEAD_SKIN][0]; this.glows[BEAD_SKIN] = glowSprite(f.glow);
  }
  /** A little wavy snake wearing a bead pattern, for the bead maker. */
  previewBeads(cv: HTMLCanvasElement, ids: string[], t: number) {
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    if (!ids.length) return;
    const r = Math.min(15, H * 0.2), sp = r * 0.84, n = Math.floor((W - r * 4) / sp);
    for (let i = n - 1; i >= 0; i--) {
      const x = r * 2 + (n - 1 - i) * sp, y = H / 2 + Math.sin((n - i) * 0.28 - t * 3) * H * 0.18;
      const rr = r * (0.6 + 0.4 * Math.min(1, (n - i) / 8));
      g.drawImage(i === 0 ? this.beadSprite(ids[0]) : this.beadSprite(ids[i % ids.length]), x - rr, y - rr, rr * 2, rr * 2);
    }
  }
  private heads: HTMLCanvasElement[];
  private foods: HTMLCanvasElement[];
  private snow: { x: number; y: number; z: number; s: number }[] = [];
  shake = 0;
  graceLeft = 0;
  theme = 0;
  parts: Particle[] = [];
  private powerGlows: Record<string, HTMLCanvasElement> = {};
  private pulses = new Map<number, number>();   // eel id -> world time of last eat
  private rings: { x: number; y: number; color: string; size: number; life: number }[] = [];

  /** Eat pulse: the snake's head swells ~12% and eases back. */
  pulse(e: Eel) { this.pulses.set(e.id, this.now); }
  /** Knockout shockwave: an expanding, fading ring (~0.5 s) in world space. */
  shockwave(x: number, y: number, color: string, size: number) {
    this.rings.push({ x, y, color, size, life: 0.5 });
    if (this.rings.length > 24) this.rings.shift();
  }

  burst(x: number, y: number, color: string, n: number, speed: number, size = 4) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, s = speed * (0.3 + Math.random() * 0.9);
      const max = 0.5 + Math.random() * 0.6;
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: max, max, size: size * (0.6 + Math.random() * 0.8), color });
    }
    if (this.parts.length > 900) this.parts.splice(0, this.parts.length - 900);
  }
  floatText(x: number, y: number, text: string, color: string) {
    this.parts.push({ x, y, vx: 0, vy: -50, life: 1.3, max: 1.3, size: 20, color, text });
  }
  /** A snake bursting apart: sparks all along its body. */
  deathBurst(e: Eel) {
    const sk = SKINS[e.skin];
    const step = Math.max(3, Math.floor(e.pts.length / 40));
    for (let i = 0; i < e.pts.length; i += step) this.burst(e.pts[i].x, e.pts[i].y, i % 2 ? sk.a : sk.glow, 3, 140, 5);
  }

  constructor(public canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.glows = SKINS.map(s => glowSprite(s.glow));
    this.balls = SKINS.map(s => {
      if (s.bands) return s.bands.map(([a, b]) => ballSprite(a, b, s.glow));
      const sh = shadeOf(s), A = ballSprite(s.a, sh, s.glow), B = ballSprite(mix(sh, s.a, 0.25), mix(sh, '#0a0412', 0.45), s.glow);
      return [B, A, A, A];
    });
    this.heads = this.balls.map((l, i) => SKINS[i].bands ? l[0] : l[1]);
    this.foods = FOOD_COLORS.map(foodSprite);
    for (let i = 0; i < 90; i++) this.snow.push({ x: Math.random(), y: Math.random(), z: 0.2 + Math.random() * 0.6, s: 0.6 + Math.random() * 1.8 });
    this.resize();
  }

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth; this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  }

  /** Base zoom: small screens see a little more of the arena. */
  baseZoom() { return Math.max(0.55, Math.min(1.1, Math.min(this.w, this.h) / 820)); }

  follow(e: Eel | null, dt: number) {
    if (!e) return;
    const h = e.pts[0];
    const r = radiusOf(e.mass);
    const targetZ = this.baseZoom() * Math.max(0.5, 1.05 - (r - 9) / 48);
    const k = Math.min(1, dt * 6);
    this.cam.x += (h.x - this.cam.x) * k;
    this.cam.y += (h.y - this.cam.y) * k;
    this.cam.z += (targetZ - this.cam.z) * Math.min(1, dt * 1.5);
  }

  snap(e: Eel) { this.cam.x = e.pts[0].x; this.cam.y = e.pts[0].y; }

  toWorld(sx: number, sy: number) {
    return { x: this.cam.x + (sx - this.w / 2) / this.cam.z, y: this.cam.y + (sy - this.h / 2) / this.cam.z };
  }

  private now = 0;
  draw(world: World, me: Eel | null, t: number) {
    this.now = world.time;
    const { ctx, w, h, dpr, cam } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // backdrop: deep trench gradient
    const bg = ctx.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h / 2, Math.max(w, h) * 0.8);
    const TH = THEMES[this.theme] ?? THEMES[0];
    bg.addColorStop(0, TH.bg[0]); bg.addColorStop(0.55, TH.bg[1]); bg.addColorStop(1, TH.bg[2]);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    let sx = 0, sy = 0;
    if (this.shake > 0) { sx = (Math.random() - 0.5) * this.shake; sy = (Math.random() - 0.5) * this.shake; this.shake *= 0.88; if (this.shake < 0.3) this.shake = 0; }

    // marine snow (parallax, screen space)
    ctx.fillStyle = TH.snow;
    for (const p of this.snow) {
      const px = ((p.x * w - cam.x * p.z * 0.3 + t * 6 * p.z) % w + w) % w;
      const py = ((p.y * h - cam.y * p.z * 0.3 + t * 4 * p.z) % h + h) % h;
      ctx.globalAlpha = 0.08 + p.z * 0.18;
      ctx.beginPath(); ctx.arc(px, py, p.s * p.z, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.translate(w / 2 + sx, h / 2 + sy);
    ctx.scale(cam.z, cam.z);
    ctx.translate(-cam.x, -cam.y);

    const vx0 = cam.x - w / 2 / cam.z - 60, vx1 = cam.x + w / 2 / cam.z + 60;
    const vy0 = cam.y - h / 2 / cam.z - 60, vy1 = cam.y + h / 2 / cam.z + 60;

    // floor pattern: soft glowing dots on a staggered lattice (rounded, never blocky)
    const gap = 70;
    ctx.fillStyle = TH.dots;
    ctx.globalAlpha = 0.35;
    const gx0 = Math.floor(vx0 / gap), gx1 = Math.ceil(vx1 / gap), gy0 = Math.floor(vy0 / gap), gy1 = Math.ceil(vy1 / gap);
    if ((gx1 - gx0) * (gy1 - gy0) < 9000) {
      for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
        const x = gx * gap + (gy & 1 ? gap / 2 : 0), y = gy * gap * 0.87;
        if (x * x + y * y > ARENA_R * ARENA_R) continue;
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
    }
    ctx.globalAlpha = 1;

    // outside the arena: dark red haze, and a glowing rim
    ctx.save();
    ctx.beginPath(); ctx.rect(vx0 - 10, vy0 - 10, vx1 - vx0 + 20, vy1 - vy0 + 20); ctx.arc(0, 0, ARENA_R, 0, Math.PI * 2, true);
    ctx.fillStyle = TH.outside; ctx.fill('evenodd');
    ctx.restore();
    const pulse = 0.6 + Math.sin(t * 2) * 0.15;
    ctx.lineWidth = 26; ctx.strokeStyle = `rgba(${TH.rim},${0.12 * pulse})`;
    ctx.beginPath(); ctx.arc(0, 0, ARENA_R + 6, 0, 6.29); ctx.stroke();
    ctx.lineWidth = 5; ctx.strokeStyle = `rgba(${TH.rim},${0.75 * pulse})`;
    ctx.beginPath(); ctx.arc(0, 0, ARENA_R, 0, 6.29); ctx.stroke();

    // glimmers
    ctx.globalCompositeOperation = 'lighter';
    for (const g of world.food) {
      if (g.dead || g.x < vx0 || g.x > vx1 || g.y < vy0 || g.y > vy1) continue;
      const s = (7 + Math.sqrt(g.v) * 7) * (1 + Math.sin(g.ph) * 0.15) * (g.eatenBy >= 0 ? 1 - g.t * 5 : 1);
      if (s <= 0) continue;
      ctx.drawImage(this.foods[g.hue], g.x - s, g.y - s, s * 2, s * 2);
    }
    ctx.globalCompositeOperation = 'source-over';

    // power-up orbs: a spinning ring around a bright core with an icon
    for (const p of world.powerups) {
      if (p.x < vx0 || p.x > vx1 || p.y < vy0 || p.y > vy1) continue;
      const P = POWERS[p.type], s = (30 + Math.sin(p.ph * 2) * 4) / Math.max(0.75, Math.sqrt(cam.z));
      if (!this.powerGlows[p.type]) this.powerGlows[p.type] = glowSprite(P.color);
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(this.powerGlows[p.type], p.x - s * 3, p.y - s * 3, s * 6, s * 6);
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = P.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, s, p.ph, p.ph + 4.4); ctx.stroke();
      ctx.fillStyle = 'rgba(10,4,16,0.85)';
      ctx.beginPath(); ctx.arc(p.x, p.y, s * 0.72, 0, 6.29); ctx.fill();
      ctx.font = `700 ${Math.round(s * 0.8)}px system-ui, "Segoe UI Emoji", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = P.color;
      ctx.fillText(P.icon, p.x, p.y + 1);
      ctx.textBaseline = 'alphabetic';
    }

    // eels: smaller first, the player last so it stays readable
    const order = world.eels.filter(e => e.alive).sort((a, b) => (a === me ? 1 : b === me ? -1 : a.mass - b.mass));
    for (const e of order) this.drawEel(e, t, vx0, vx1, vy0, vy1, e === me);

    // power auras on every snake that has one
    for (const e of order) {
      const h = e.pts[0], rr = radiusOf(e.mass);
      if (h.x < vx0 || h.x > vx1 || h.y < vy0 || h.y > vy1) continue;
      const has = (p: PowerType) => e.pw[p] > world.time;
      if (has('shield')) {
        ctx.strokeStyle = 'rgba(228,91,255,0.75)'; ctx.lineWidth = 3 / cam.z + 1;
        ctx.beginPath(); ctx.arc(h.x, h.y, rr * 2.1 + Math.sin(t * 5) * 2, 0, 6.29); ctx.stroke();
        ctx.fillStyle = 'rgba(228,91,255,0.12)'; ctx.fill();
      }
      if (has('magnet')) {
        ctx.strokeStyle = 'rgba(56,232,255,0.35)'; ctx.lineWidth = 2;
        ctx.setLineDash([6, 10]); ctx.lineDashOffset = -t * 40;
        ctx.beginPath(); ctx.arc(h.x, h.y, (rr + 26 + rr * 0.6) * 3.2, 0, 6.29); ctx.stroke();
        ctx.setLineDash([]);
      }
      if (has('frost')) {
        ctx.strokeStyle = `rgba(191,230,255,${0.35 + Math.sin(t * 4) * 0.12})`; ctx.lineWidth = 4 / cam.z;
        ctx.setLineDash([18 / cam.z, 12 / cam.z]); ctx.lineDashOffset = t * 30;
        ctx.beginPath(); ctx.arc(h.x, h.y, 700, 0, 6.29); ctx.stroke();
        ctx.setLineDash([]);
        if (Math.random() < 0.5) this.floatTiny(h.x + (Math.random() - 0.5) * 60, h.y + (Math.random() - 0.5) * 60, '#bfe6ff');
      }
      if (world.frozen(e) && Math.random() < 0.25) this.floatTiny(h.x, h.y, '#bfe6ff');
      if (has('surge') && e.boost && Math.random() < 0.7) this.burst(e.pts[Math.min(6, e.pts.length - 1)].x, e.pts[Math.min(6, e.pts.length - 1)].y, '#ffc93b', 1, 60, 3);
      if (has('double') && Math.random() < 0.15) this.floatTiny(h.x, h.y, '#9dff3a');
      if (e.skin === BASE_SKINS && Math.random() < 0.12) { const q = e.pts[Math.floor(Math.random() * e.pts.length)]; this.floatTiny(q.x, q.y, '#fff3b0'); }
      if (has('ghost')) {
        ctx.save(); ctx.setLineDash([5 / cam.z, 7 / cam.z]); ctx.lineDashOffset = t * 50;
        ctx.strokeStyle = 'rgba(160,255,230,0.7)'; ctx.lineWidth = 2.5 / cam.z;
        ctx.beginPath(); ctx.arc(h.x, h.y, rr * 2.3, 0, 6.29); ctx.stroke(); ctx.restore();
      }
      if (has('swift') && Math.random() < 0.35) {
        const tp = e.pts[Math.min(10, e.pts.length - 1)];
        this.burst(tp.x, tp.y, '#5b8cff', 1, 40, 2.5);
      }
    }

    // particles
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.parts) {
      const a = Math.max(0, p.life / p.max);
      if (p.text) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.6), 0, 6.29); ctx.fill();
    }
    for (const rg of this.rings) {
      const k = 1 - rg.life / 0.5, ease = 1 - (1 - k) * (1 - k);
      ctx.globalAlpha = (1 - k) * 0.85;
      ctx.strokeStyle = rg.color; ctx.lineWidth = Math.max(0.5, (1 - k) * rg.size * 0.14);
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.size * (0.3 + ease * 2.2), 0, 6.29); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const p of this.parts) {
      if (!p.text) continue;
      ctx.globalAlpha = Math.min(1, p.life / p.max * 2);
      ctx.font = `800 ${Math.round(p.size / cam.z)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;

    // names above heads
    ctx.textAlign = 'center';
    ctx.font = `600 ${Math.round(13 / cam.z)}px system-ui, sans-serif`;
    for (const e of order) {
      if (e === me) continue;
      const p = e.pts[0];
      if (p.x < vx0 || p.x > vx1 || p.y < vy0 || p.y > vy1) continue;
      const r = radiusOf(e.mass);
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = '#f3e6ff';
      ctx.fillText(e.name, p.x, p.y - r - 12 / cam.z);
    }
    ctx.globalAlpha = 1;
    // a crown floats over whoever is #1
    let king: Eel | null = null;
    for (const e of order) if (!king || e.mass > king.mass) king = e;
    if (king) {
      const p = king.pts[0], r = radiusOf(king.mass);
      if (p.x > vx0 && p.x < vx1 && p.y > vy0 && p.y < vy1) {
        const s = 10 / cam.z, cx = p.x, cy = p.y - r - (king === me ? 38 : 34) / cam.z - (king === me ? 0 : 13 / cam.z) + Math.sin(t * 3) * 2 / cam.z;
        ctx.fillStyle = '#ffd34a'; ctx.shadowColor = '#ffb020'; ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(cx - s, cy); ctx.lineTo(cx - s, cy - s * 0.9); ctx.lineTo(cx - s * 0.5, cy - s * 0.4); ctx.lineTo(cx, cy - s * 1.2);
        ctx.lineTo(cx + s * 0.5, cy - s * 0.4); ctx.lineTo(cx + s, cy - s * 0.9); ctx.lineTo(cx + s, cy); ctx.closePath(); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ff3b5c'; ctx.beginPath(); ctx.arc(cx, cy - s * 0.35, s * 0.18, 0, 6.29); ctx.fill();
      }
    }
    ctx.restore();

    // vignette
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
  }

  floatTiny(x: number, y: number, color: string) {
    this.parts.push({ x: x + (Math.random() - 0.5) * 20, y, vx: 0, vy: -40, life: 0.6, max: 0.6, size: 2.5, color });
  }
  stepParticles(dt: number) {
    for (const p of this.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy = p.text ? p.vy : p.vy * 0.94; p.life -= dt; }
    if (this.parts.length) this.parts = this.parts.filter(p => p.life > 0);
    if (this.rings.length) {
      for (const rg of this.rings) rg.life -= dt;
      this.rings = this.rings.filter(rg => rg.life > 0);
    }
  }

  private drawEel(e: Eel, t: number, vx0: number, vx1: number, vy0: number, vy1: number, isMe: boolean) {
    const ctx = this.ctx;
    const r = radiusOf(e.mass);
    const pts = e.pts;
    const step = Math.max(1, Math.round((r * 0.42) / 5));
    const glow = this.glows[e.skin], body = this.balls[e.skin], head = this.heads[e.skin];
    const boosting = e.boost && e.mass > MIN_BOOST_MASS;
    // glow halo (additive), sparser
    ctx.globalCompositeOperation = 'lighter';
    const gs = r * (boosting ? 4.2 : 3);
    ctx.globalAlpha = boosting ? 0.55 + Math.sin(t * 20) * 0.1 : 0.32;
    for (let i = pts.length - 1; i >= 0; i -= step * (boosting ? 3 : 4)) {
      const p = pts[i];
      if (p.x < vx0 - gs || p.x > vx1 + gs || p.y < vy0 - gs || p.y > vy1 + gs) continue;
      ctx.drawImage(glow, p.x - gs, p.y - gs, gs * 2, gs * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    // body: tail to head, banded stripes, tapering tail
    const n = pts.length;
    const ghost = (isMe && this.graceLeft > 0) || e.pw.ghost > this.now;
    if (ghost) ctx.globalAlpha = 0.45 + 0.25 * Math.sin(t * 14);
    for (let i = n - 1; i >= 0; i -= step) {
      const p = pts[i];
      if (p.x < vx0 - r || p.x > vx1 + r || p.y < vy0 - r || p.y > vy1 + r) continue;
      const tail = Math.min(1, (n - i) / 14);
      const rr = r * (0.55 + 0.45 * tail);
      const spr = body[Math.floor(i / (e.skin === BEAD_SKIN ? step * 2 : step * 3)) % body.length];
      ctx.drawImage(spr, p.x - rr, p.y - rr, rr * 2, rr * 2);
    }
    ctx.globalAlpha = 1;
    // head + eyes
    const hd = pts[0];
    if (hd.x < vx0 - 50 || hd.x > vx1 + 50 || hd.y < vy0 - 50 || hd.y > vy1 + 50) return;
    if (boosting && n > 1) {
      // faint speed streaks trailing behind the head, in the skin's glow colour
      const bx = -Math.cos(e.angle), by = -Math.sin(e.angle), qx = -by, qy = bx;
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = SKINS[e.skin].glow; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.5, r * 0.14);
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      for (let k = 0; k < 4; k++) {
        const off = (k - 1.5) * r * 0.55, ph = (t * 9 + k * 0.37) % 1;
        const s0 = r * (1.2 + ph * 1.2), s1 = s0 + r * (1.1 + 0.8 * ((k * 5) % 3) / 2);
        ctx.moveTo(hd.x + bx * s0 + qx * off, hd.y + by * s0 + qy * off);
        ctx.lineTo(hd.x + bx * s1 + qx * off, hd.y + by * s1 + qy * off);
      }
      ctx.stroke();
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'butt';
    }
    // eat pulse: quick swell, ease back
    let hs = 1;
    const pt0 = this.pulses.get(e.id);
    if (pt0 !== undefined) {
      const age = this.now - pt0;
      if (age >= 0.38 || age < 0) this.pulses.delete(e.id);
      else { const u = age / 0.38; hs = 1 + 0.12 * (u < 0.2 ? u / 0.2 : (1 - (u - 0.2) / 0.8) ** 2); }
    }
    const hr = r * hs;
    ctx.drawImage(head, hd.x - hr * 1.08, hd.y - hr * 1.08, hr * 2.16, hr * 2.16);
    const a = e.angle, ex = Math.cos(a), ey = Math.sin(a), px = -ey, py = ex;
    const lookA = e.want;
    for (const side of [-1, 1]) {
      const cx = hd.x + ex * hr * 0.42 + px * side * hr * 0.45, cy = hd.y + ey * hr * 0.42 + py * side * hr * 0.45;
      ctx.fillStyle = '#fbf7ff';
      ctx.beginPath(); ctx.arc(cx, cy, hr * 0.34, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#0a0410';
      ctx.beginPath(); ctx.arc(cx + Math.cos(lookA) * hr * 0.13, cy + Math.sin(lookA) * hr * 0.13, hr * 0.19, 0, 6.29); ctx.fill();
    }
    if (isMe) {
      if (this.graceLeft > 0) {
        // spawn grace: a dashed shield ring and a countdown, so it's obvious you're safe for now
        ctx.save();
        ctx.setLineDash([8 / this.cam.z, 8 / this.cam.z]); ctx.lineDashOffset = -t * 60;
        ctx.strokeStyle = 'rgba(160,255,230,0.85)'; ctx.lineWidth = 3 / this.cam.z;
        ctx.beginPath(); ctx.arc(hd.x, hd.y, r * 2.4, 0, 6.29); ctx.stroke();
        ctx.restore();
        ctx.font = `800 ${Math.round(15 / this.cam.z)}px system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(160,255,230,0.95)';
        ctx.fillText(`SAFE ${Math.ceil(this.graceLeft)}`, hd.x, hd.y - r - 30 / this.cam.z);
      }
      // subtle ring marks you
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2 / this.cam.z;
      ctx.beginPath(); ctx.arc(hd.x, hd.y, r * 1.5 + Math.sin(t * 4) * 2, 0, 6.29); ctx.stroke();
      // a small white pointer above your head so you can always find yourself
      const py = hd.y - r - 16 / this.cam.z, s = 7 / this.cam.z;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.moveTo(hd.x - s, py - s * 1.3); ctx.lineTo(hd.x + s, py - s * 1.3); ctx.lineTo(hd.x, py); ctx.closePath(); ctx.fill();
    }
  }

  drawMinimap(mc: HTMLCanvasElement, world: World, me: Eel | null) {
    const s = mc.clientWidth, dpr = this.dpr;
    if (mc.width !== Math.round(s * dpr)) { mc.width = mc.height = Math.round(s * dpr); }
    const g = mc.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, s, s);
    const k = (s / 2 - 4) / ARENA_R;
    g.save(); g.translate(s / 2, s / 2);
    g.fillStyle = 'rgba(20,6,26,0.7)'; g.beginPath(); g.arc(0, 0, s / 2 - 2, 0, 6.29); g.fill();
    g.strokeStyle = `rgba(${(THEMES[this.theme] ?? THEMES[0]).rim},0.6)`; g.lineWidth = 1.5; g.stroke();
    // big eels as faint trails
    for (const e of world.eels) {
      if (!e.alive || e === me || e.mass < 120) continue;
      g.fillStyle = SKINS[e.skin].glow + '66';
      for (let i = 0; i < e.pts.length; i += 20) g.fillRect(e.pts[i].x * k - 1, e.pts[i].y * k - 1, 2, 2);
    }
    // glow blooms: a pulsing gold ring
    for (const b of world.blooms) {
      const ph = (world.time * 1.6) % 1;
      g.strokeStyle = `rgba(255,211,74,${0.9 - ph * 0.7})`; g.lineWidth = 2;
      g.beginPath(); g.arc(b.x * k, b.y * k, 4 + ph * 7, 0, 6.29); g.stroke();
      g.fillStyle = '#ffd34a'; g.beginPath(); g.arc(b.x * k, b.y * k, 2.5, 0, 6.29); g.fill();
    }
    for (const p of world.powerups) { g.fillStyle = POWERS[p.type].color; g.beginPath(); g.arc(p.x * k, p.y * k, 1.8, 0, 6.29); g.fill(); }
    if (me && me.alive) {
      g.fillStyle = '#ffffff';
      for (let i = 0; i < me.pts.length; i += 12) g.fillRect(me.pts[i].x * k - 1, me.pts[i].y * k - 1, 2, 2);
      g.beginPath(); g.arc(me.pts[0].x * k, me.pts[0].y * k, 3.5, 0, 6.29); g.fill();
    }
    // view rectangle
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1;
    g.strokeRect((this.cam.x - this.w / 2 / this.cam.z) * k, (this.cam.y - this.h / 2 / this.cam.z) * k, this.w / this.cam.z * k, this.h / this.cam.z * k);
    g.restore();
  }
}
