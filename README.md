# Snake Arena.io

**Status: v2.0 (December 2026).** Single-player against bots. Playable on desktop and phones, installable, and plays offline.

A neon snake arena. Eat the glowing dots to grow, boost to get in front of rivals, and don't let your head touch anyone else's body. Knock a snake out and it bursts into glow you can eat. Fight your way to the top of the leaderboard against 22 to 42 bots, some of them giants.

**Play:** https://zach-shirley.github.io/glowcoil/ · also in the [Foundry Arcade](https://foundry-arcade.vercel.app)

![Snake Arena.io: a long red snake at the top of the leaderboard](docs/screenshot.png)

## How to play

- **Steer:** mouse (your snake heads toward the cursor), A/D or ←/→, or drag a thumb anywhere on a phone.
- **Boost:** hold the mouse button, Space, W or ↑, or the ⚡ button on touch. It's fast, but it burns length and leaves a trail of glow behind you.
- If your **head** touches the middle of another snake's body, you're out. Only a thin line down the centre counts, so you can thread a tight gap in a coil. Cut in front of rivals so *they* hit *you*.
- **Coils tighten.** A body's path smooths out toward its tail, so a loop slowly closes as it moves down your length. A snake trapped in your circle gets squeezed until it crashes. The squeeze is gentle: a 10,000-long coil finishes a trapped snake in about 6 seconds, while shorter coils only pinch.
- **Small is nimble.** Small snakes turn about twice as tight as a giant and move about 20% faster, so they can loop round a king. Snakes over 3,000 length slowly lose length unless they keep eating.
- **Growth:** food is dense everywhere and refills where it has been grazed thinnest, so the middle never goes bare. About every 35-55 s a **✦ glow bloom** opens somewhere: a field of rich food, marked with a gold ring on the map. Knockouts drop about 92% of the snake as food, and toppling the 👑 king drops a 115% bounty. Boost costs about 4 mass a second plus a little more for giants, so a 10-second chase costs a 15,000 snake about 500 length. Rich drops dry up after 45 seconds. A knocked-out snake's food lands tight along its body, and a giant (30,000+) leaves a thick white river of light. Snakes over 3,000 length slowly lose length unless they keep eating; the drain is gentle at the top (a 120,000 snake loses about 2,400 length in 30 seconds of cruising), so giants can keep growing.
- **Bots** come back at every size, from fresh hatchlings to challengers up to half or more of the leader's size, so a new king can always appear.
- Stay inside the glowing red ring.
- For your first 3 seconds a dashed ring and a SAFE countdown show you can pass through other snakes. Boost works from the start, and a tap on ⚡ gives a short burst.
- **Power-ups** sit in spinning rings around the arena, and bots grab them too. Switch **Power-ups: Off** on the menu for classic play with none at all. (Ghost was removed: it let a trapped snake escape any coil.)
  - 🧲 Magnet (10 s) pulls food from about three times as far.
  - ⚡ Surge (6 s) makes boost free and 20% faster.
  - ✖2 Double (10 s) makes food worth twice as much.
  - 🛡 Shield (20 s) absorbs one crash and gives a second of ghosting to slip free.
  - ❄ Frost (6 s) slows every rival within 700 px to 55% speed.
  - ✦ Feast (instant) bursts a ring of rich food around you.
  - 🌀 Swift (10 s) makes your turns 80% sharper.
- **★ Daily challenge:** one seeded arena per day, identical for everyone and on every attempt. It has its own bot count, difficulty, arena look and a twist (Power Storm, Feast Day, Turbo Day or Classic). Your best for the day is saved.
- **Arena looks:** Crimson Abyss, Nebula, Toxic Bog, Solar Deep, Glacier, Synthwave.
- **Records:** your best length in each arena (Blitz counts the length you finish with), your top 10 runs on this device (name, length, KOs, mode, date), and your last 7 daily scores.
- **Bead skins:** the last button in the skin picker opens the bead maker. Build a pattern of up to 10 beads that repeats down your body. Ten glow beads are free. Nine jewel beads (Pearl, Gold, Chrome, Ruby, Emerald, Sapphire, Amethyst, Onyx, Starlight) unlock through achievements: reach 5k, 10k and 20k length, 5 KOs in a run, a triple KO, topple the king, squeeze a snake in your coil, survive 5 minutes, and reach #1 in Frenzy. Your pattern is saved with your profile.
- 15 skins, plus 6 pattern skins (Gold, Candy, Rainbow, Aurora, Galaxy, Tiger) that you unlock through **missions**: reach 1,000 length in one run, knock out 3 snakes in one run, grab 5 power-ups in one run, finish top 3 in a Blitz, finish a Daily run, and reach #1 on the leaderboard. Bots never wear them. Missions and progress are listed in Records.
- A 👑 crown floats over whoever is #1. Knockouts close together call out DOUBLE KO, TRIPLE KO and RAMPAGE, and every 1,000 length gets a small celebration.
- P or Esc pauses. M mutes the music. Enter dives again after a run.
- **Arenas:** Chill (22 bots, gentler), Normal (30), Frenzy (42 smarter, hungrier bots). Old saves keep their arena choice.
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

- `src/world.ts` is the simulation, apart from drawing. A snake is a head plus body points laid at fixed spacing; length and width come from mass. Boosting doubles speed and burns mass, which drops as food. Flat counting-sort grids, rebuilt every tick without allocating, handle collisions and food lookups; every 4th body point is indexed and hits are checked exactly around it. Hitting a body knocks you out and scatters about 92% of your mass as food (115% for the king).
- **Bots** pick a target every 0.2–0.5 s: food worth the trip, a smaller snake to cut off, or an escape from a big snake bearing down on them. Each tick they score a fan of headings for danger. The check samples densely enough that a thin body can't slip between samples, and it projects other snakes' heads forward. Skill varies per bot and per arena. A hunt is called off when the cut-off stops being safe. Big, clever bots coil around much smaller snakes instead of chasing them. Power-ups count as worth a detour. Skilled bots smell fresh knockouts from far off and race to the drop, skip food inside their own turning circle (so they don't loop round it), scan all the way round for a gap when boxed in, play braver with a Shield or Frost, and never chase a snake they can't hurt. Bots boost only when the way ahead is clear, or to escape.
- `src/render.ts` draws with pre-rendered glow and body sprites, with culling, zoom-out as you grow, and a minimap.
- `src/audio.ts` synthesises all music and sound with Web Audio: two original minor-key grooves (a calm one, and a faster one for Blitz) with a pad, arpeggio and pulse that brightens while you boost, plus eat chimes that climb as you chain them.
- `build/pwa-plugin.ts` writes a service worker that precaches the build relative to its own scope, so the same build works at `/`, `/glowcoil/` or `/play/glowcoil/`.

## Verification

- `npm test` (30 tests) covers:
  - the thin hitbox (slipping between two bodies whose drawn edges overlap the gap), coils that tighten toward the tail, a trapped snake squeezed until it crashes, small snakes turning and moving faster, bot respawns across a real size range, food staying spread out, glow blooms, rich drops drying up, and the king's bounty
  - bot counts per arena, and spawns inside the arena
  - movement and length tracking mass, eating and growth
  - boost speed and cost, boost from the first second, no boost when nearly empty, and the spawn grace
  - head-on-body knockouts with kill credit and dropped food, and the arena wall
  - a 40-second Normal arena that stays populated without mass bot crashes
  - each power-up's effect (including Frost range, the Feast ring, Swift turning, the power-ups switch), orb pickup and restocking
  - a look for every arena theme, including every daily, and pattern skins that bots never wear
  - Blitz being a 3-minute round with richer food
  - the daily seed being stable within a day and different between days
  - a Frenzy tick budget
- Headless Chromium (Playwright, `scripts/shot.mjs`) at 1280×760 and 375×740 (touch) covers the menu, a run, a big snake, a knockout, the end screen with Enter to restart, no sideways scroll, and an offline reload. No console errors.
- A separate AI agent play-tested the live site in a browser.

## Rights

All rights reserved; source is public to read.
