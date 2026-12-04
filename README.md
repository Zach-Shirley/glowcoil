# Snake Arena.io

**Status: v1.0 (December 2026).** Single-player against bots. Playable on desktop and phones, installable, and plays offline.

A neon snake arena. Eat the glowing dots to grow, boost to get in front of rivals, and don't let your head touch anyone else's body. Knock a snake out and it bursts into glow you can eat. Fight your way to the top of the leaderboard against 15 to 30 bots.

**Play:** https://zach-shirley.github.io/glowcoil/ · also in the [Foundry Arcade](https://foundry-arcade.vercel.app)

![Snake Arena.io: a long red snake at the top of the leaderboard](docs/screenshot.png)

## How to play

- **Steer:** mouse (your snake heads toward the cursor), A/D or ←/→, or drag a thumb anywhere on a phone.
- **Boost:** hold the mouse button, Space, W or ↑, or the ⚡ button on touch. It's fast, but it burns length and leaves a trail of glow behind you.
- If your **head** touches another snake's body, you're out. Cut in front of rivals so *they* hit *you*.
- Stay inside the glowing red ring.
- For your first 3 seconds a dashed ring and a SAFE countdown show you can pass through other snakes. Boost works from the start, and a tap on ⚡ gives a short burst.
- **Power-ups** sit in spinning rings around the arena, and bots grab them too:
  - 🧲 Magnet (10 s) pulls food from about three times as far.
  - ⚡ Surge (6 s) makes boost free and 20% faster.
  - ✖2 Double (10 s) makes food worth twice as much.
  - 🛡 Shield (20 s) absorbs one crash and gives a second of ghosting to slip free.
- 15 skins.
- P or Esc pauses. M mutes the music. Enter dives again after a run.
- **Arenas:** Chill (15 bots, gentler), Normal (22), Frenzy (30 smarter, hungrier bots).
- Your best length is saved on your device.

## Run it locally

```
npm install
npm run dev        # http://127.0.0.1:5793
npm test
npm run build      # base "/"
BASE_PATH=/play/glowcoil/ npm run build   # or: npx vite build --base=/play/glowcoil/
```

On Git Bash for Windows, set `MSYS_NO_PATHCONV=1` before passing `BASE_PATH`.

## How it works

Vite and TypeScript, drawn on a 2D canvas, with no runtime dependencies.

- `src/world.ts` is the simulation, apart from drawing. A snake is a head plus body points laid at fixed spacing; length and width come from mass. Boosting doubles speed and burns mass, which drops as food. A spatial grid handles collisions and food lookups. Hitting a body knocks you out and scatters about 80% of your mass as food.
- **Bots** pick a target every 0.2–0.5 s: food worth the trip, a smaller snake to cut off, or an escape from a big snake bearing down on them. Each tick they score a fan of headings for danger. The check samples densely enough that a thin body can't slip between samples, and it projects other snakes' heads forward. Skill varies per bot and per arena. A hunt is called off when the cut-off stops being safe. Big, clever bots coil around much smaller snakes instead of chasing them. Power-ups count as worth a detour.
- `src/render.ts` draws with pre-rendered glow and body sprites, with culling, zoom-out as you grow, and a minimap.
- `src/audio.ts` synthesises all music and sound with Web Audio: an original minor-key groove with a pad, arpeggio and pulse that brightens while you boost, plus eat chimes that climb as you chain them.
- `build/pwa-plugin.ts` writes a service worker that precaches the build relative to its own scope, so the same build works at `/`, `/glowcoil/` or `/play/glowcoil/`.

## Verification

- `npm test` (15 tests) covers:
  - bot counts per arena, and spawns inside the arena
  - movement and length tracking mass, eating and growth
  - boost speed and cost, boost from the first second, no boost when nearly empty, and the spawn grace
  - head-on-body knockouts with kill credit and dropped food, and the arena wall
  - a 40-second Normal arena that stays populated without mass bot crashes
  - each power-up's effect, orb pickup and restocking
  - a Frenzy tick budget
- Headless Chromium (Playwright, `scripts/shot.mjs`) at 1280×760 and 375×740 (touch) covers the menu, a run, a big snake, a knockout, the end screen with Enter to restart, no sideways scroll, and an offline reload. No console errors.
- A separate AI agent play-tested the live site in a browser.

## Rights

All rights reserved; source is public to read.
