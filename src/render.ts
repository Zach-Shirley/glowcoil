// Canvas renderer: abyss backdrop, glimmers, eels with pre-rendered glow sprites, arena rim.
import { ARENA_R, MIN_BOOST_MASS, radiusOf, type World, type Eel } from './world';

export interface Skin { name: string; a: string; b: string; glow: string }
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
const ballSprite = (a: string, b: string) => sprite(96, (g, s) => {
  const gr = g.createRadialGradient(s * 0.4, s * 0.36, s * 0.04, s / 2, s / 2, s / 2);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.16, a); gr.addColorStop(0.72, b); gr.addColorStop(1, '#05030a');
  g.fillStyle = gr; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 1, 0, 6.29); g.fill();
});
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
  private balls: HTMLCanvasElement[][];
  private foods: HTMLCanvasElement[];
  private snow: { x: number; y: number; z: number; s: number }[] = [];
  shake = 0;
  graceLeft = 0;

  constructor(public canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.glows = SKINS.map(s => glowSprite(s.glow));
    this.balls = SKINS.map(s => [ballSprite(s.a, s.b), ballSprite(s.b, '#0a0412')]);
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

  draw(world: World, me: Eel | null, t: number) {
    const { ctx, w, h, dpr, cam } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // backdrop: deep trench gradient
    const bg = ctx.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h / 2, Math.max(w, h) * 0.8);
    bg.addColorStop(0, '#1a0b1f'); bg.addColorStop(0.55, '#0d0612'); bg.addColorStop(1, '#040207');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    let sx = 0, sy = 0;
    if (this.shake > 0) { sx = (Math.random() - 0.5) * this.shake; sy = (Math.random() - 0.5) * this.shake; this.shake *= 0.88; if (this.shake < 0.3) this.shake = 0; }

    // marine snow (parallax, screen space)
    ctx.fillStyle = '#c9a8ff';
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
    ctx.fillStyle = '#5a2a6a';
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
    ctx.fillStyle = 'rgba(70,6,18,0.55)'; ctx.fill('evenodd');
    ctx.restore();
    const pulse = 0.6 + Math.sin(t * 2) * 0.15;
    ctx.lineWidth = 26; ctx.strokeStyle = `rgba(255,40,70,${0.12 * pulse})`;
    ctx.beginPath(); ctx.arc(0, 0, ARENA_R + 6, 0, 6.29); ctx.stroke();
    ctx.lineWidth = 5; ctx.strokeStyle = `rgba(255,70,100,${0.75 * pulse})`;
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

    // eels: smaller first, the player last so it stays readable
    const order = world.eels.filter(e => e.alive).sort((a, b) => (a === me ? 1 : b === me ? -1 : a.mass - b.mass));
    for (const e of order) this.drawEel(e, t, vx0, vx1, vy0, vy1, e === me);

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
    ctx.restore();

    // vignette
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
  }

  private drawEel(e: Eel, t: number, vx0: number, vx1: number, vy0: number, vy1: number, isMe: boolean) {
    const ctx = this.ctx;
    const r = radiusOf(e.mass);
    const pts = e.pts;
    const step = Math.max(1, Math.round((r * 0.42) / 5));
    const glow = this.glows[e.skin], [ballA, ballB] = this.balls[e.skin];
    const boosting = e.boost && e.mass > MIN_BOOST_MASS;
    // glow halo (additive), sparser
    ctx.globalCompositeOperation = 'lighter';
    const gs = r * (boosting ? 4.2 : 3);
    ctx.globalAlpha = boosting ? 0.55 + Math.sin(t * 20) * 0.1 : 0.32;
    for (let i = pts.length - 1; i >= 0; i -= step * 3) {
      const p = pts[i];
      if (p.x < vx0 - gs || p.x > vx1 + gs || p.y < vy0 - gs || p.y > vy1 + gs) continue;
      ctx.drawImage(glow, p.x - gs, p.y - gs, gs * 2, gs * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    // body: tail to head, banded stripes, tapering tail
    const n = pts.length;
    const ghost = isMe && this.graceLeft > 0;
    if (ghost) ctx.globalAlpha = 0.45 + 0.25 * Math.sin(t * 14);
    for (let i = n - 1; i >= 0; i -= step) {
      const p = pts[i];
      if (p.x < vx0 - r || p.x > vx1 + r || p.y < vy0 - r || p.y > vy1 + r) continue;
      const tail = Math.min(1, (n - i) / 14);
      const rr = r * (0.55 + 0.45 * tail);
      const band = Math.floor(i / (step * 3)) % 4 === 0;
      ctx.drawImage(band ? ballB : ballA, p.x - rr, p.y - rr, rr * 2, rr * 2);
    }
    ctx.globalAlpha = 1;
    // head + eyes
    const hd = pts[0];
    if (hd.x < vx0 - 50 || hd.x > vx1 + 50 || hd.y < vy0 - 50 || hd.y > vy1 + 50) return;
    ctx.drawImage(ballA, hd.x - r * 1.08, hd.y - r * 1.08, r * 2.16, r * 2.16);
    const a = e.angle, ex = Math.cos(a), ey = Math.sin(a), px = -ey, py = ex;
    const lookA = e.want;
    for (const side of [-1, 1]) {
      const cx = hd.x + ex * r * 0.42 + px * side * r * 0.45, cy = hd.y + ey * r * 0.42 + py * side * r * 0.45;
      ctx.fillStyle = '#fbf7ff';
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.34, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#0a0410';
      ctx.beginPath(); ctx.arc(cx + Math.cos(lookA) * r * 0.13, cy + Math.sin(lookA) * r * 0.13, r * 0.19, 0, 6.29); ctx.fill();
    }
    if (isMe) {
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
    g.strokeStyle = 'rgba(255,70,100,0.6)'; g.lineWidth = 1.5; g.stroke();
    // big eels as faint trails
    for (const e of world.eels) {
      if (!e.alive || e === me || e.mass < 120) continue;
      g.fillStyle = SKINS[e.skin].glow + '66';
      for (let i = 0; i < e.pts.length; i += 20) g.fillRect(e.pts[i].x * k - 1, e.pts[i].y * k - 1, 2, 2);
    }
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
