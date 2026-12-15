import './style.css';
import { World, MODES, dailyMode, MIN_BOOST_MASS, POWERS, POWER_TYPES, radiusOf, scoreOf, type Eel, type Mode } from './world';
import { Renderer, SKINS, THEMES, BASE_SKINS, BEAD_SKIN, BEADS, FREE_BEADS, beadById } from './render';
import { initAudio, sfx, setMusic, setSfx, setIntensity, setTrack, setUrgency, setHidden } from './audio';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const store = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem('glowcoil.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem('glowcoil.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};

const canvas = $<HTMLCanvasElement>('scene');
const R = new Renderer(canvas);
const daily = dailyMode();
const ALL_MODES: Mode[] = [...MODES, daily.mode];
let mode: Mode = ALL_MODES.find(m => m.id === store.get('mode', 'normal')) ?? MODES[1];
let theme = store.get('theme', 0);
// the daily arena is the same for everyone today: same seed every attempt
// power-ups can be switched off for classic play
let powersOn = store.get<boolean>('powers', true) !== false;
const freshWorld = () => { const w = new World(mode, mode.id === 'daily' ? daily.seed : (Math.random() * 1e9) | 0); w.setPowers(powersOn); return w; };
const themeFor = () => mode.theme ?? theme;
let world = freshWorld();
let me: Eel | null = null;
let state: 'menu' | 'play' | 'dead' | 'paused' = 'menu';
let skin = store.get('skin', 0);
let soundOn = store.get('sound', true);
let musicOn = store.get('music', true);
let peakRank = 99, deadAt = 0, runStart = 0, lastTick = -1, finalRank = 0;
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');

// ---------- menu ----------
const nameInput = $<HTMLInputElement>('name');
nameInput.value = store.get('name', '');
// ---------- missions: each one unlocks a pattern skin ----------
interface RunStats { len: number; kos: number; powers: number; rank1: boolean; blitzTop3: boolean; daily: boolean }
const MISSIONS: { skin: number; text: string; done: (r: RunStats) => boolean; progress?: (best: RunStats) => string }[] = [
  { skin: BASE_SKINS, text: 'Reach 1,000 length in one run', done: r => r.len >= 1000 },
  { skin: BASE_SKINS + 1, text: 'Knock out 3 snakes in one run', done: r => r.kos >= 3 },
  { skin: BASE_SKINS + 2, text: 'Grab 5 power-ups in one run', done: r => r.powers >= 5 },
  { skin: BASE_SKINS + 3, text: 'Finish top 3 in a ⏱ Blitz', done: r => r.blitzTop3 },
  { skin: BASE_SKINS + 4, text: 'Finish a ★ Daily run', done: r => r.daily },
  { skin: BASE_SKINS + 5, text: 'Reach #1 on the leaderboard', done: r => r.rank1 },
];
const unlocked = new Set(store.get<number[]>('unlocks', []));
const isLocked = (i: number) => i >= BASE_SKINS && i !== BEAD_SKIN && !unlocked.has(i);

// ---------- bead skins: your own pattern of up to 10 beads; jewels unlock through achievements ----------
interface Ach { bead: string; text: string; done: (a: RunAch) => boolean }
interface RunAch { len: number; kos: number; streak: number; king: boolean; squeeze: boolean; secs: number; frenzyTop: boolean }
const ACHIEVEMENTS: Ach[] = [
  { bead: 'pearl', text: 'Reach 5,000 length', done: a => a.len >= 5000 },
  { bead: 'gold', text: 'Reach 10,000 length', done: a => a.len >= 10000 },
  { bead: 'sapphire', text: 'Reach 20,000 length', done: a => a.len >= 20000 },
  { bead: 'ruby', text: 'Knock out 5 snakes in one run', done: a => a.kos >= 5 },
  { bead: 'star', text: 'Land a triple KO', done: a => a.streak >= 3 },
  { bead: 'emerald', text: 'Topple the king (the #1 snake)', done: a => a.king },
  { bead: 'amethyst', text: 'Squeeze a snake: it crashes into the back half of your body', done: a => a.squeeze },
  { bead: 'chrome', text: 'Survive 5 minutes in one run', done: a => a.secs >= 300 },
  { bead: 'onyx', text: 'Reach #1 in Frenzy', done: a => a.frenzyTop },
];
const beadUnlocks = new Set(store.get<string[]>('beadUnlocks', []));
const beadLocked = (id: string) => BEADS.findIndex(b => b.id === id) >= FREE_BEADS && !beadUnlocks.has(id);
const cleanBeads = (l: unknown) => (Array.isArray(l) ? l : []).filter((id): id is string => typeof id === 'string' && !!beadById(id) && !beadLocked(id)).slice(0, 10);
let beads = cleanBeads(store.get<unknown>('beads', ['ember', 'solar', 'ember', 'frost']));
if (!beads.length) beads = ['ember', 'solar'];
let runAch: RunAch = { len: 0, kos: 0, streak: 0, king: false, squeeze: false, secs: 0, frenzyTop: false };
function checkAch() {
  for (const a of ACHIEVEMENTS) {
    if (beadUnlocks.has(a.bead) || !a.done(runAch)) continue;
    beadUnlocks.add(a.bead); store.set('beadUnlocks', [...beadUnlocks]);
    const b = beadById(a.bead)!;
    sfx.unlock(); toast(`💎 New bead unlocked: ${b.name}! Add it in the bead maker`);
    if (me && me.alive) R.floatText(me.pts[0].x, me.pts[0].y - 130, `💎 ${b.name.toUpperCase()}`, b.glow);
  }
}
let runPowers = 0;
function checkMissions(r: RunStats) {
  for (const m of MISSIONS) {
    if (unlocked.has(m.skin) || !m.done(r)) continue;
    unlocked.add(m.skin);
    store.set('unlocks', [...unlocked]);
    sfx.unlock();
    toast(`🔓 New skin unlocked: ${SKINS[m.skin].name}!`);
    if (me && me.alive) R.floatText(me.pts[0].x, me.pts[0].y - 110, `🔓 ${SKINS[m.skin].name.toUpperCase()}`, SKINS[m.skin].glow);
    paintSkins();
  }
}
const liveStats = (): RunStats => ({ len: me ? scoreOf(me) : 0, kos: me?.kills ?? 0, powers: runPowers, rank1: peakRank === 1, blitzTop3: false, daily: false });

const skinsEl = $('skins');
SKINS.forEach((s, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.title = s.name;
  b.setAttribute('aria-label', `${s.name} skin`);
  b.style.background = `radial-gradient(circle at 38% 34%, #fff 0 6%, ${s.a} 20%, ${s.b} 78%)`;
  b.style.color = s.glow;
  b.onclick = () => {
    if (i === BEAD_SKIN) { skin = i; store.set('skin', i); sfx.click(); paintSkins(); openBeads(); return; }
    if (isLocked(i)) { sfx.click(); $('skin-name').textContent = `🔒 ${s.name}: ${MISSIONS.find(m => m.skin === i)!.text}`; return; }
    skin = i; store.set('skin', i); sfx.click(); paintSkins();
  };
  if (i === BEAD_SKIN) b.classList.add('beadbtn');
  else if (s.bands) b.style.background = `conic-gradient(from 30deg, ${s.bands.map(([a]) => a).join(', ')}, ${s.bands[0][0]})`;
  skinsEl.appendChild(b);
});
if (typeof skin !== 'number' || !SKINS[skin] || isLocked(skin)) skin = 0;
R.setBeads(beads);
function paintSkins() {
  [...skinsEl.children].forEach((c, i) => { c.classList.toggle('sel', i === skin); c.classList.toggle('locked', isLocked(i)); });
  $('skin-name').textContent = skin === BEAD_SKIN ? 'Your beads' : SKINS[skin].name;
  const bb = skinsEl.children[BEAD_SKIN] as HTMLElement;
  bb.style.background = `conic-gradient(${beads.map(id => beadById(id)!.a).join(', ')}, ${beadById(beads[0])!.a})`;
}
// the bead maker
const slotsEl = $('bead-slots'), palEl = $('bead-pal'), prevEl = $<HTMLCanvasElement>('bead-preview');
function openBeads() { paintBeads(); show('beads'); }
function paintBeads() {
  slotsEl.innerHTML = Array.from({ length: 10 }, (_, i) => {
    const b = beads[i] ? beadById(beads[i])! : null;
    return `<button type="button" data-i="${i}" class="slot${b ? ' full k-' + b.kind : ''}" ${b ? `style="--a:${b.a};--b:${b.b};--g:${b.glow}" aria-label="Remove ${b.name} bead ${i + 1}"` : 'aria-label="Empty slot" disabled'}></button>`;
  }).join('');
  palEl.innerHTML = BEADS.map(b => `<button type="button" data-id="${b.id}" class="bead k-${b.kind}${beadLocked(b.id) ? ' locked' : ''}" style="--a:${b.a};--b:${b.b};--g:${b.glow}" aria-label="${b.name}${beadLocked(b.id) ? ' (locked)' : ''}"></button>`).join('');
  $('bead-count').textContent = `${beads.length}/10`;
  R.setBeads(beads); store.set('beads', beads); paintSkins();
}
slotsEl.onclick = e => {
  const t = (e.target as HTMLElement).closest('button'); if (!t || !t.dataset.i) return;
  if (beads.length > 1) { beads.splice(+t.dataset.i, 1); sfx.click(); paintBeads(); }
  else $('bead-name').textContent = 'A pattern needs at least one bead';
};
palEl.onclick = e => {
  const t = (e.target as HTMLElement).closest('button'); if (!t || !t.dataset.id) return;
  const b = beadById(t.dataset.id)!;
  if (beadLocked(b.id)) { sfx.click(); $('bead-name').textContent = `🔒 ${b.name}: ${ACHIEVEMENTS.find(a => a.bead === b.id)!.text}`; return; }
  $('bead-name').textContent = b.name;
  if (beads.length >= 10) { $('bead-name').textContent = 'The pattern is full (10). Tap a slot to remove a bead'; return; }
  beads.push(b.id); sfx.click(); paintBeads();
};
$('bead-clear').onclick = () => { beads = beads.slice(0, 1); sfx.click(); paintBeads(); };
$('bead-mirror').onclick = () => { if (beads.length > 1 && beads.length <= 5) { beads = [...beads, ...beads.slice(1, -1).reverse()].slice(0, 10); sfx.click(); paintBeads(); } };
$('bead-done').onclick = () => { skin = BEAD_SKIN; store.set('skin', skin); sfx.click(); paintSkins(); show('menu'); };
paintSkins();
const modesEl = $('modes');
for (const m of ALL_MODES) {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = m.id === 'daily' ? `★ Daily<small>${m.twist!.name}</small>` : m.timed ? `⏱ ${m.label}<small>${m.timed / 60} minutes</small>` : `${m.label}<small>${m.bots} snakes</small>`;
  b.onclick = () => {
    if (mode === m) return;
    mode = m; store.set('mode', m.id); sfx.click(); paintModes();
    world = freshWorld();
    R.theme = themeFor();
  };
  b.dataset.mode = m.id;
  modesEl.appendChild(b);
}
function paintModes() {
  [...modesEl.children].forEach(c => c.classList.toggle('sel', (c as HTMLElement).dataset.mode === mode.id));
  const d = $('daily-info');
  d.hidden = mode.id !== 'daily';
  if (mode.id === 'daily') {
    const db = store.get<Record<string, number>>('daily', {})[daily.key] ?? 0;
    d.innerHTML = `<b>Daily challenge · ${daily.key}</b> ${mode.twist!.name}: ${mode.twist!.blurb}. ${mode.bots} bots in the ${THEMES[mode.theme!].name}. Same arena for everyone today.${db ? ` Your best today: <b>${db.toLocaleString()}</b>` : ''}`;
  }
  themesEl.classList.toggle('locked', mode.id === 'daily');
  $('theme-label').textContent = mode.id === 'daily' ? "Arena look · set by today's Daily" : 'Arena look';
  if (themesEl.children.length) paintThemes();
}
const themesEl = $('themes');
THEMES.forEach((t, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.title = t.name; b.setAttribute('aria-label', `${t.name} arena`);
  b.style.background = `radial-gradient(circle at 50% 40%, ${t.bg[0]}, ${t.bg[2]})`;
  b.style.setProperty('--rim', `rgb(${t.rim})`);
  b.textContent = t.name;
  b.onclick = () => { theme = i; store.set('theme', i); sfx.click(); paintThemes(); };
  themesEl.appendChild(b);
});
function paintThemes() {
  [...themesEl.children].forEach((c, i) => c.classList.toggle('sel', i === themeFor()));
  R.theme = themeFor();
}
paintModes();
paintThemes();
function paintBest() {
  const b = store.get<number>('best', 0);
  $('best').textContent = b ? `Your best length: ${b.toLocaleString()}` : '';
}
paintBest();
function paintSound() {
  $('snd-btn').textContent = `Sound: ${soundOn ? 'On' : 'Off'}`;
  $('mute').classList.toggle('off', !(soundOn && musicOn));
  setSfx(soundOn); setMusic(soundOn && musicOn);
}
paintSound();
function paintPowers() { $('pow-btn').textContent = powersOn ? 'Power-ups: On' : 'Power-ups: Off (classic)'; $('pow-btn').classList.toggle('off', !powersOn); }
paintPowers();
$('pow-btn').onclick = () => { powersOn = !powersOn; store.set('powers', powersOn); world.setPowers(powersOn); paintPowers(); sfx.click(); };

interface RunRecord { name: string; len: number; kos: number; mode: string; date: number }
function show(id: 'menu' | 'how' | 'over' | 'paused' | 'records' | 'beads' | null) {
  for (const o of ['menu', 'how', 'over', 'paused', 'records', 'beads']) $(o).hidden = o !== id;
  $('hud').hidden = !(state === 'play' || state === 'paused' || state === 'dead') || id === 'menu' || id === 'how' || id === 'records' || id === 'beads';
}

function startRun() {
  if (state === 'play') return;   // Enter on a focused button fires both a click and a keypress
  (document.activeElement as HTMLElement | null)?.blur();
  initAudio();
  paintSound();
  const name = nameInput.value.trim().slice(0, 16) || 'You';
  store.set('name', nameInput.value.trim());
  // a fresh world for the daily (identical every attempt) and Blitz (a fair start); otherwise keep the living
  // arena, unless its biggest snakes have grown so far past the opening sizes that a new dive has no chance
  const outgrown = (world.leaderboard()[0]?.mass ?? 0) > Math.max(mode.seedMass * 6, 5000);
  if (world.mode !== mode || mode.id === 'daily' || mode.timed || outgrown) world = freshWorld();
  else world.eels = world.eels.filter(e => e.alive || e.bot);   // clear away your last snake
  R.theme = themeFor();
  me = world.spawnPlayer(name, skin);
  R.snap(me);
  runAch = { len: 0, kos: 0, streak: 0, king: false, squeeze: false, secs: 0, frenzyTop: false }; kingName = ''; peakRank = 99; runPowers = 0; streak = 0; milestone = 0; crowned = false; runStart = world.time; lastTick = -1; finalRank = 0;
  $('timer').hidden = !mode.timed;
  setTrack(mode.timed ? 'blitz' : 'main'); setUrgency(false);
  input.boost = false; input.keyTurn = 0;
  state = 'play';
  show(null);
  $('feed').innerHTML = '';
  // first dives ever: say what to do, in order, without stopping the game
  const dives = store.get<number>('dives', 0);
  store.set('dives', dives + 1);
  if (dives < 2) {
    const run = me, tips = isTouch
      ? ['Drag anywhere to steer', 'Eat the glowing dots to grow', 'Hold ⚡ to boost. Keep your head off other snakes!']
      : ['Move the mouse to steer', 'Eat the glowing dots to grow', 'Hold click or Space to boost. Keep your head off other snakes!'];
    tips.forEach((t, i) => setTimeout(() => { if (me === run && run.alive && state === 'play') toast(t); }, 500 + i * 3200));
  }
}

function endRun() {
  setTrack('main'); setUrgency(false);
  if (!me) return;
  state = 'dead';
  deadAt = performance.now();
  const timeUp = me.killedBy === 'time';
  // Blitz counts the length you finish with; everything else counts your peak
  const len = Math.floor((timeUp ? me.mass : me.bestMass) * 10);
  const best = store.get<number>('best', 0);
  const isBest = len > best;
  if (isBest) store.set('best', len);
  // per-arena bests
  const bests = store.get<Record<string, number>>('bests', {});
  const arenaBest = bests[mode.id] ?? 0;
  if (len > arenaBest) { bests[mode.id] = len; store.set('bests', bests); }
  // local records: top 10 runs on this device
  const runs = store.get<RunRecord[]>('runs', []);
  runs.push({ name: me.name, len, kos: me.kills, mode: mode.id === 'daily' ? `Daily ${daily.key.slice(5)}` : mode.label, date: Date.now() });
  runs.sort((a, b) => b.len - a.len);
  store.set('runs', runs.slice(0, 10));
  let dailyNote = '';
  if (mode.id === 'daily') {
    const dm = store.get<Record<string, number>>('daily', {});
    if (len > (dm[daily.key] ?? 0)) { dm[daily.key] = len; dailyNote = ' · ★ Daily best!'; }
    else dailyNote = ` · Today's best: ${(dm[daily.key] ?? 0).toLocaleString()}`;
    for (const k of Object.keys(dm)) if (k < daily.key && Object.keys(dm).length > 30) delete dm[k];
    store.set('daily', dm);
  }
  const left = mode.timed ? Math.max(0, Math.ceil(mode.timed - (world.time - runStart))) : 0;
  $('over-why').textContent = timeUp ? `⏱ Time! You finished ${['🥇 ', '🥈 ', '🥉 '][finalRank - 1] ?? ''}#${finalRank} of ${world.leaderboard().length + 1}`
    : mode.timed && me.killedBy !== 'quit' ? `${me.killedBy === 'the arena wall' ? 'You touched the arena wall' : `Knocked out by ${me.killedBy}`} with ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left`
    : me.killedBy === 'quit' ? 'Run ended' : me.killedBy === 'the arena wall' ? 'You touched the arena wall' : `Knocked out by ${me.killedBy}`;
  $('over-len').textContent = len.toLocaleString();
  $('over-rank').textContent = `#${timeUp ? finalRank : peakRank}`;
  $('over-rank-l').textContent = timeUp ? 'finish' : 'best rank';
  $('over-len-l').textContent = timeUp ? 'final length' : 'peak length';
  $('over-kills').textContent = String(me.kills);
  const secs = Math.floor(Math.min(world.time - me.born, timeUp ? mode.timed! : Infinity));
  $('over-time').textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  const arenaName = mode.id === 'daily' ? 'Daily' : mode.label;
  $('over-best').textContent = (isBest ? '★ New best length!' : len > arenaBest && arenaBest ? `★ New ${arenaName} best!` : `${arenaName} best: ${Math.max(arenaBest, len).toLocaleString()}`) + (mode.id === 'daily' ? dailyNote : '');
  runAch.len = Math.max(runAch.len, len); runAch.kos = me.kills; checkAch();
  checkMissions({ len, kos: me.kills, powers: runPowers, rank1: peakRank === 1 || (timeUp && finalRank === 1), blitzTop3: timeUp && finalRank <= 3, daily: mode.id === 'daily' });
  paintModes();
  paintBest();
  setTimeout(() => { if (state === 'dead') show('over'); }, 1100);
}

$('play').onclick = () => { sfx.click(); startRun(); };
$('how-btn').onclick = () => { initAudio(); sfx.click(); show('how'); };
$('how-close').onclick = () => { sfx.click(); show('menu'); };
$('rec-btn').onclick = () => { initAudio(); sfx.click(); paintRecords(); show('records'); };
$('rec-close').onclick = () => { sfx.click(); show('menu'); };
function paintAch() {
  $('rec-ach').innerHTML = ACHIEVEMENTS.map(a => {
    const b = beadById(a.bead)!, got = beadUnlocks.has(a.bead);
    return `<li class="${got ? 'got' : ''}"><i class="msw bead k-${b.kind}" style="--a:${b.a};--b:${b.b};--g:${b.glow}"></i><span class="nm">${a.text}<small>${got ? `${b.name} bead unlocked` : `Unlocks the ${b.name} bead`}</small></span><b>${got ? '✓' : '🔒'}</b></li>`;
  }).join('');
}
function paintMissions() {
  paintAch();
  $('rec-missions').innerHTML = MISSIONS.map(m => {
    const s = SKINS[m.skin], got = unlocked.has(m.skin);
    const sw = `conic-gradient(${s.bands!.map(([a]) => a).join(', ')}, ${s.bands![0][0]})`;
    return `<li class="${got ? 'got' : ''}"><i class="msw" style="background:${sw}"></i><span class="nm">${m.text}<small>${got ? `${s.name} skin unlocked` : `Unlocks the ${s.name} skin`}</small></span><b>${got ? '✓' : '🔒'}</b></li>`;
  }).join('');
}
function paintRecords() {
  paintMissions();
  const runs = store.get<RunRecord[]>('runs', []);
  const esc = (t: string) => t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  $('rec-list').innerHTML = runs.length
    ? runs.map((r, i) => `<li><span class="n">${i + 1}</span><span class="nm">${esc(r.name)}<small>${esc(r.mode)} · ${new Date(r.date).toLocaleDateString()}</small></span><span class="k">${r.kos} KO</span><b>${r.len.toLocaleString()}</b></li>`).join('')
    : '<li class="empty">No runs yet. Dive in!</li>';
  const bests = store.get<Record<string, number>>('bests', {});
  $('rec-bests').innerHTML = MODES.map(m => `<div><small>${m.label}</small><b>${bests[m.id] ? bests[m.id].toLocaleString() : '–'}</b></div>`).join('')
    + `<div><small>Daily</small><b>${bests.daily ? bests.daily.toLocaleString() : '–'}</b></div>`;
  const dm = store.get<Record<string, number>>('daily', {});
  const days = Object.keys(dm).sort().reverse().slice(0, 7);
  $('rec-daily').innerHTML = days.length
    ? days.map(k => `<li><span class="nm">${k === daily.key ? 'Today' : new Date(k + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}<small>${k === daily.key ? daily.mode.twist!.name : k}</small></span><b>${dm[k].toLocaleString()}</b></li>`).join('')
    : '<li class="empty">Play the ★ Daily to start your history.</li>';
}
$('snd-btn').onclick = () => { initAudio(); soundOn = !soundOn; store.set('sound', soundOn); paintSound(); sfx.click(); };
$('mute').onclick = () => {
  initAudio();
  if (!soundOn) { soundOn = true; musicOn = true; } else musicOn = !musicOn;
  store.set('sound', soundOn); store.set('music', musicOn); paintSound();
};
$('again').onclick = () => { sfx.click(); startRun(); };
$('to-menu').onclick = () => { sfx.click(); goMenu(); };
$('pause').onclick = () => togglePause();
$('resume').onclick = () => togglePause();
$('quit').onclick = () => {
  if (!me || !me.alive) return;
  world.kill(me, null);
  me.killedBy = 'quit';
  state = 'play';
  endRun();
};
nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); startRun(); } e.stopPropagation(); });

function goMenu() {
  setTrack('main'); setUrgency(false);
  me = null; state = 'menu'; show('menu'); paintBest();
}
function togglePause() {
  if (state === 'play') { state = 'paused'; show('paused'); }
  else if (state === 'paused') { state = 'play'; show(null); last = performance.now(); }
}

// ---------- input ----------
const input = { mx: 0, my: 0, mouseActive: false, boost: false, keyTurn: 0, keys: new Set<string>(), stickId: -1, sx: 0, sy: 0, stickA: null as number | null };

canvas.addEventListener('mousemove', e => { input.mx = e.clientX; input.my = e.clientY; input.mouseActive = true; });
canvas.addEventListener('mousedown', e => { if (e.button === 0) input.boost = true; input.mouseActive = true; });
window.addEventListener('mouseup', () => { if (!input.keys.has('boost')) input.boost = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

const stick = $('stick'), knob = $('knob');
canvas.addEventListener('touchstart', e => {
  e.preventDefault();
  for (const t of Array.from(e.changedTouches)) {
    if (input.stickId === -1) {
      input.stickId = t.identifier; input.sx = t.clientX; input.sy = t.clientY;
      stick.hidden = state !== 'play';
      stick.style.left = t.clientX + 'px'; stick.style.top = t.clientY + 'px';
      knob.style.transform = '';
    }
  }
}, { passive: false });
canvas.addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of Array.from(e.changedTouches)) {
    if (t.identifier !== input.stickId) continue;
    const dx = t.clientX - input.sx, dy = t.clientY - input.sy, d = Math.hypot(dx, dy);
    if (d > 10) input.stickA = Math.atan2(dy, dx);
    const k = Math.min(1, 40 / (d || 1));
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    input.mouseActive = false;
  }
}, { passive: false });
const endTouch = (e: TouchEvent) => {
  for (const t of Array.from(e.changedTouches)) if (t.identifier === input.stickId) { input.stickId = -1; stick.hidden = true; }
};
canvas.addEventListener('touchend', endTouch);
canvas.addEventListener('touchcancel', endTouch);

const boostBtn = $('boost');
// a quick tap still gives a short burst (at least 300 ms), holding keeps boosting
let boostDownAt = 0, boostTimer = 0;
const boostOn = (e: Event) => { e.preventDefault(); clearTimeout(boostTimer); boostDownAt = performance.now(); input.boost = true; boostBtn.classList.add('on'); };
const boostOff = (e: Event) => {
  e.preventDefault();
  const left = 300 - (performance.now() - boostDownAt);
  const stop = () => { input.boost = false; boostBtn.classList.remove('on'); };
  if (left > 0) boostTimer = window.setTimeout(stop, left); else stop();
};
boostBtn.addEventListener('touchstart', boostOn, { passive: false });
boostBtn.addEventListener('touchend', boostOff);
boostBtn.addEventListener('touchcancel', boostOff);
boostBtn.addEventListener('mousedown', boostOn);
boostBtn.addEventListener('mouseup', boostOff);

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (state === 'play') {
    if (k === 'arrowleft' || k === 'a') { input.keys.add('l'); input.mouseActive = false; }
    if (k === 'arrowright' || k === 'd') { input.keys.add('r'); input.mouseActive = false; }
    if (k === ' ' || k === 'w' || k === 'arrowup' || k === 'shift') { if (!e.repeat) { clearTimeout(boostTimer); boostDownAt = performance.now(); } input.keys.add('boost'); input.boost = true; e.preventDefault(); }
    if (k === 'p' || k === 'escape') togglePause();
  } else if (state === 'paused') {
    if (k === 'p' || k === 'escape') togglePause();
  } else if (state === 'dead') {
    if (k === 'enter' && !$('over').hidden) startRun();
    if (k === 'escape' && !$('over').hidden) goMenu();
  } else if (state === 'menu') {
    if (k === 'enter' && !$('menu').hidden) startRun();
    if (k === 'escape' && (!$('how').hidden || !$('records').hidden || !$('beads').hidden)) show('menu');
  }
  if (k === 'm') { initAudio(); $('mute').click(); }
});
window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') input.keys.delete('l');
  if (k === 'arrowright' || k === 'd') input.keys.delete('r');
  if (k === ' ' || k === 'w' || k === 'arrowup' || k === 'shift') {
    input.keys.delete('boost');
    // same as the touch button: a quick tap still gives a short burst
    const left = 300 - (performance.now() - boostDownAt);
    if (left > 0) boostTimer = window.setTimeout(() => { if (!input.keys.has('boost')) input.boost = false; }, left); else input.boost = false;
  }
});
window.addEventListener('blur', () => { input.keys.clear(); input.boost = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') togglePause(); setHidden(document.hidden); });
window.addEventListener('resize', () => R.resize());

function applyInput(dt: number) {
  if (!me || !me.alive) return;
  const turnL = input.keys.has('l'), turnR = input.keys.has('r');
  if (turnL || turnR) {
    me.want = me.angle + (turnR ? 1 : 0) * 0.9 - (turnL ? 1 : 0) * 0.9;
  } else if (input.stickId !== -1 && input.stickA !== null) {
    me.want = input.stickA;
  } else if (input.mouseActive) {
    // aim from the head's screen position toward the cursor
    const hx = R.w / 2 + (me.pts[0].x - R.cam.x) * R.cam.z, hy = R.h / 2 + (me.pts[0].y - R.cam.y) * R.cam.z;
    const dx = input.mx - hx, dy = input.my - hy;
    if (dx * dx + dy * dy > 64) me.want = Math.atan2(dy, dx);
  }
  const was = me.boost;
  me.boost = input.boost;
  if (me.boost && !was && me.mass > MIN_BOOST_MASS) sfx.boost();
  boostBtn.classList.toggle('empty', me.mass <= MIN_BOOST_MASS);
  void dt;
}

function blitzClock() {
  const left = mode.timed! - (world.time - runStart);
  const sec = Math.ceil(left);
  if (sec !== lastTick) {
    lastTick = sec;
    const el = $('timer');
    el.textContent = `⏱ ${Math.floor(Math.max(0, sec) / 60)}:${String(Math.max(0, sec) % 60).padStart(2, '0')}`;
    el.classList.toggle('hurry', sec <= 10);
    setUrgency(sec <= 10 && sec > 0);
    if (sec <= 5 && sec > 0) sfx.click();
    if (sec === 30) toast('⏱ 30 seconds left!');
    if (sec === 10) toast('⏱ 10 seconds! Grab what you can');
  }
  if (left <= 0 && me) {
    const lb = world.leaderboard();
    finalRank = lb.indexOf(me) + 1;
    me.alive = false; me.boost = false; me.killedBy = 'time';
    if (finalRank <= 3) sfx.kill(); else sfx.power();
    endRun();
  }
}

let streak = 0, streakAt = -99, milestone = 0, crowned = false, kingName = '', kingAt = -99;

// ---------- HUD ----------
const boardEl = $('board');
let hudTimer = 0;
function paintHud() {
  const lb = world.leaderboard();
  const rank = me && me.alive ? lb.indexOf(me) + 1 : 0;
  if (rank) peakRank = Math.min(peakRank, rank);
  if (me && me.alive && state === 'play') {
    // every 1,000 length is a little celebration
    const ms = Math.floor(scoreOf(me) / 1000);
    if (ms > milestone) {
      if (milestone > 0 || ms > 0) { sfx.milestone(); R.floatText(me.pts[0].x, me.pts[0].y - 70, `${(ms * 1000).toLocaleString()}!`, '#9dfcff'); R.burst(me.pts[0].x, me.pts[0].y, '#9dfcff', 20, 200, 4); }
      milestone = ms;
    }
    if (rank === 1 && peakRank === 1 && !crowned) { crowned = true; toast('👑 You are #1! Hold the crown'); sfx.milestone(); }
    checkMissions(liveStats());
    runAch.len = Math.max(runAch.len, scoreOf(me)); runAch.kos = me.kills; runAch.secs = world.time - me.born;
    if (rank === 1 && mode.id === 'frenzy') runAch.frenzyTop = true;
    checkAch();
    // a new king is news
    const k = lb[0];
    if (k && k !== me && k.name !== kingName && world.time - kingAt > 15 && k.mass > 300) { if (kingName) toast(`👑 ${k.name} is the new king`); kingName = k.name; kingAt = world.time; }
    else if (k === me) kingName = me.name;
  }
  if (me) {
    $('len').textContent = scoreOf(me).toLocaleString();
    $('rank').textContent = rank ? `#${rank} of ${lb.length}` : '-';
    $('kills').textContent = `${me.kills} KOs`;
  }
  // active power-up chips with a draining bar
  let chips = '';
  if (me && me.alive) for (const p of POWER_TYPES) {
    const left = me.pw[p] - world.time;
    if (left <= 0) continue;
    const P = POWERS[p];
    chips += `<div class="chip" style="--c:${P.color}"><span>${P.icon}</span>${P.label}<i style="width:${Math.min(100, left / P.secs * 100)}%"></i></div>`;
  }
  const pe = $('powers');
  if (pe.innerHTML !== chips) pe.innerHTML = chips;
  const top = lb.slice(0, 10);
  let html = '<h4>Leaderboard</h4><ol>';
  top.forEach((e, i) => { html += row(e, i + 1); });
  if (me && me.alive && rank > 10) html += '<li class="sep">⋯</li>' + row(me, rank);
  boardEl.innerHTML = html + '</ol>';
  function row(e: Eel, n: number) {
    const nm = e.name.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
    return `<li class="${e === me ? 'me' : ''}"><span class="n">${n}</span><i class="sw" style="background:${SKINS[e.skin].a}"></i><span class="nm">${nm}</span><span class="sc">${compact(scoreOf(e))}</span></li>`;
  }
}
function compact(n: number) { return n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1) + 'k' : n.toLocaleString(); }
function toast(text: string) {
  const d = document.createElement('div');
  d.textContent = text;
  const f = $('feed');
  f.appendChild(d);
  while (f.children.length > 3) f.firstChild!.remove();
  setTimeout(() => d.remove(), 2700);
}

// ---------- loop ----------
const STEP = 1 / 60;
let last = performance.now(), acc = 0, t = 0;
let attract: Eel | null = null, attractTimer = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.25) dt = 0.25;
  t += dt;
  if (state !== 'paused') {
    acc += dt;
    while (acc >= STEP) {
      applyInput(STEP);
      world.step(STEP);
      for (const ev of world.events) handleEvent(ev);
      if (state === 'play' && me && me.alive && mode.timed) blitzClock();
      acc -= STEP;
    }
  }
  // camera: the player, or a cinematic tour of the leaders on the menu
  let focus: Eel | null = me && (me.alive || state === 'dead') ? me : null;
  if (!focus || state === 'menu') {
    attractTimer -= dt;
    if (!attract || !attract.alive || attractTimer <= 0) {
      const lb = world.leaderboard();
      attract = lb[Math.floor(Math.random() * Math.min(5, lb.length))] ?? null;
      attractTimer = 12;
      if (attract && state === 'menu') R.snap(attract);
    }
    focus = attract;
  }
  if (focus && (focus.alive || focus !== me)) R.follow(focus, dt);
  if (state !== 'paused') R.stepParticles(dt);
  if (me && me.alive) setIntensity(me.boost ? 1 : 0.2); else setIntensity(0);
  R.graceLeft = me && me.alive ? me.graceUntil - world.time : 0;
  R.draw(world, me && me.alive ? me : null, t);
  if (!$('beads').hidden) R.previewBeads(prevEl, beads, t);
  hudTimer -= dt;
  if (state !== 'menu' && hudTimer <= 0) {
    hudTimer = 0.25;
    paintHud();
    R.drawMinimap($<HTMLCanvasElement>('minimap'), world, me);
  }
}

function onScreen(e: Eel) {
  const p = e.pts[0], z = R.cam.z;
  return Math.abs(p.x - R.cam.x) * z < R.w / 2 + 200 && Math.abs(p.y - R.cam.y) * z < R.h / 2 + 200;
}
function handleEvent(ev: (typeof world.events)[number]) {
  if (ev.type === 'die' && onScreen(ev.eel)) { R.deathBurst(ev.eel); const h = ev.eel.pts[0]; R.shockwave(h.x, h.y, SKINS[ev.eel.skin].glow, radiusOf(ev.eel.mass) * 3); }
  if (ev.type === 'eat' && onScreen(ev.eel)) R.pulse(ev.eel);
  if (ev.type === 'power' && onScreen(ev.eel)) {
    const P = POWERS[ev.power!], h = ev.eel.pts[0];
    R.burst(h.x, h.y, P.color, ev.v === -1 ? 30 : 18, ev.v === -1 ? 260 : 160, 4);
    if (ev.eel === me) {
      if (ev.v === -1) { sfx.pop(); toast('🛡 Shield saved you!'); R.shake = 10; R.floatText(h.x, h.y - 80, 'SAVED!', P.color); }
      else { sfx.power(); runPowers++; toast(`${P.icon} ${P.label}: ${P.blurb}`); R.floatText(h.x, h.y - 80, P.label.toUpperCase(), P.color); }
      hudTimer = 0;
    }
  }
  if (!me) return;
  if (ev.type === 'eat' && ev.eel === me) sfx.eat((ev.v ?? 0) > 2);
  if (ev.type === 'kill' && ev.eel === me && ev.other) {
    sfx.kill(); toast(`You knocked out ${ev.other.name}!`); R.shake = 6;
    R.floatText(me.pts[0].x, me.pts[0].y - 50, '+KO', '#ff6a7d');
    // knockouts close together build a streak
    streak = world.time - streakAt < 6 ? streak + 1 : 1;
    streakAt = world.time;
    runAch.streak = Math.max(runAch.streak, streak);
    if ((ev.v ?? 0) > 0.5) { runAch.squeeze = true; R.floatText(me.pts[0].x, me.pts[0].y - 75, 'SQUEEZED!', '#cf8aff'); }
    if (streak >= 2) {
      const word = streak === 2 ? 'DOUBLE KO!' : streak === 3 ? 'TRIPLE KO!' : 'RAMPAGE!';
      setTimeout(() => { if (me && me.alive) R.floatText(me.pts[0].x, me.pts[0].y - 95, word, '#ffd34a'); }, 250);
      sfx.streak(streak); R.shake = 10;
      R.burst(me.pts[0].x, me.pts[0].y, '#ffd34a', 26, 240, 5);
    }
  }
  if (ev.type === 'bloom') {
    const d = Math.hypot(ev.x! - me.pts[0].x, ev.y! - me.pts[0].y);
    if (me.alive) toast(d < 900 ? '✦ A glow bloom opened near you!' : '✦ A glow bloom opened: look for the ring on the map');
  }
  if (ev.type === 'king') {
    if (ev.eel === me) { runAch.king = true; toast(`👑 You toppled the king, ${ev.other!.name}! Grab the bounty`); R.floatText(me.pts[0].x, me.pts[0].y - 115, 'KINGSLAYER', '#ffd34a'); R.shake = 14; sfx.streak(3); }
    else if (ev.other !== me && me.alive) toast(`👑 ${ev.other!.name} fell to ${ev.eel.name}. Bounty dropped!`);
  }
  if (ev.type === 'die' && ev.eel === me) {
    sfx.die(); R.shake = 18; endRun();
  }
  // nearby big deaths shake the camera a touch
  if (ev.type === 'die' && ev.eel !== me && me.alive && ev.eel.mass > 150) {
    const dx = ev.eel.pts[0].x - me.pts[0].x, dy = ev.eel.pts[0].y - me.pts[0].y;
    if (dx * dx + dy * dy < 600 * 600) R.shake = Math.max(R.shake, 5);
  }
}

show('menu');
requestAnimationFrame(frame);

// PWA: register the worker relative to the page so it works under any base path.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

// test hook for automated play-tests
(window as any).__glow = {
  get world() { return world; }, get me() { return me; }, get state() { return state; },
  start: startRun, radiusOf, menu: goMenu, R,
};
void deadAt;
