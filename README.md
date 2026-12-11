# Snake Arena.io

**Status: v1.4 (December 2026).** Single-player against bots. Playable on desktop and phones, installable, and plays offline.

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
  - ❄ Frost (6 s) slows every rival within 700 px to 55% speed.
  - ✦ Feast (instant) bursts a ring of rich food around you.
  - 👻 Ghost (5 s) lets you slip straight through other snakes, with a moment's grace when it ends.
  - 🌀 Swift (10 s) makes your turns 80% sharper.
- **★ Daily challenge:** one seeded arena per day, identical for everyone and on every attempt. It has its own bot count, difficulty, arena look and a twist (Power Storm, Feast Day, Turbo Day or Classic). Your best for the day is saved.
- **Arena looks:** Crimson Abyss, Nebula, Toxic Bog, Solar Deep, Glacier, Synthwave.
- **Records:** your best length in each arena (Blitz counts the length you finish with), your top 10 runs on this device (name, length, KOs, mode, date), and your last 7 daily scores.
- 15 skins, plus 6 pattern skins (Gold, Candy, Rainbow, Aurora, Galaxy, Tiger) that you unlock through **missions**: reach 1,000 length in one run, knock out 3 snakes in one run, grab 5 power-ups in one run, finish top 3 in a Blitz, finish a Daily run, and reach #1 on the leaderboard. Bots never wear them. Missions and progress are listed in Records.
- A 👑 crown floats over whoever is #1. Knockouts close together call out DOUBLE KO, TRIPLE KO and RAMPAGE, and every 1,000 length gets a small celebration.
- P or Esc pauses. M mutes the music. Enter dives again after a run.
- **Arenas:** Chill (15 bots, gentler), Normal (22), Frenzy (30 smarter, hungrier bots).
- **⏱ Blitz:** a 3-minute round with food worth 40% more. When the clock hits zero you're ranked by the length you have right then (🥇🥈🥉 for the top three), so playing safe at the end matters. A countdown ticks through the last five seconds.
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
- **Bots** pick a target every 0.2–0.5 s: food worth the trip, a smaller snake to cut off, or an escape from a big snake bearing down on them. Each tick they score a fan of headings for danger. The check samples densely enough that a thin body can't slip between samples, and it projects other snakes' heads forward. Skill varies per bot and per arena. A hunt is called off when the cut-off stops being safe. Big, clever bots coil around much smaller snakes instead of chasing them. Power-ups count as worth a detour. Skilled bots smell fresh knockouts from far off and race to the drop, skip food inside their own turning circle (so they don't loop round it), scan all the way round for a gap when boxed in, play braver with a Shield or Frost, and never chase a snake they can't hurt. A Ghost bot only minds the wall. Bots boost only when the way ahead is clear, or to escape.
- `src/render.ts` draws with pre-rendered glow and body sprites, with culling, zoom-out as you grow, and a minimap.
- `src/audio.ts` synthesises all music and sound with Web Audio: two original minor-key grooves (a calm one, and a faster one for Blitz) with a pad, arpeggio and pulse that brightens while you boost, plus eat chimes that climb as you chain them.
- `build/pwa-plugin.ts` writes a service worker that precaches the build relative to its own scope, so the same build works at `/`, `/glowcoil/` or `/play/glowcoil/`.

## Verification

- `npm test` (20 tests) covers:
  - bot counts per arena, and spawns inside the arena
  - movement and length tracking mass, eating and growth
  - boost speed and cost, boost from the first second, no boost when nearly empty, and the spawn grace
  - head-on-body knockouts with kill credit and dropped food, and the arena wall
  - a 40-second Normal arena that stays populated without mass bot crashes
  - each power-up's effect (including Frost range, the Feast ring, Ghost pass-through and Swift turning), orb pickup and restocking
  - a look for every arena theme, including every daily, and pattern skins that bots never wear
  - Blitz being a 3-minute round with richer food
  - the daily seed being stable within a day and different between days
  - a Frenzy tick budget
- Headless Chromium (Playwright, `scripts/shot.mjs`) at 1280×760 and 375×740 (touch) covers the menu, a run, a big snake, a knockout, the end screen with Enter to restart, no sideways scroll, and an offline reload. No console errors.
- A separate AI agent play-tested the live site in a browser.

## Rights

All rights reserved; source is public to read.
