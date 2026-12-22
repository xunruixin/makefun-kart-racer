// Turbo Tumble GP — main loop, race modes, collisions, achievements,
// deterministic screenshot scenes and the built-in autotest.
import { TRACKS, RACERS, ITEMS, MODES, DIFFICULTIES, ACHIEVEMENTS, POINTS_TABLE, makeRng, clamp, fmtTime } from './data.js';
import { buildTrack, segAt, wrapZ, loopDelta, SEG_LEN } from './track.js';
import { makeKart, stepKart, applyBoost, spinOut, KART_MAX_SPEED } from './kart.js';
import { setupAi, aiInput } from './ai.js';
import { useItem, updateItems, grantItem, rollItem, itemById } from './items.js';
import { drawScene } from './render.js';
import { drawHud, drawMenu, drawPodium } from './hud.js';
import { audioInit, audioToggleMute, audioEngine, audioMusic, sfx } from './audio.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
canvas.width = W; canvas.height = H;
const g = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = parseInt(params.get('seed') || '7', 10);

const G = {
  state: 'menu', time: 0, skyOffset: 0, rng: makeRng(SEED),
  menu: { mode: 0, track: 0, diff: 1, laps: 3 }, menuHits: [],
  mode: 'single', track: null, karts: [], player: null, ghost: null,
  laps: 3, raceT: 0, countdown: 0, banner: '', bannerT: 0, toasts: [],
  projectiles: [], fx: [], particles: [], paused: false, finished: false, finishWait: 0,
  gpRace: 0, gpPoints: {}, battleT: 90, flashT: 0, unlocked: new Set(), winsByTrack: new Set(),
  ghostBest: 44, mouse: { down: false, x: W / 2, y: H / 2 }, keys: {},
};
try {
  const saved = JSON.parse(localStorage.getItem('turbo-tumble-gp') || '{}');
  (saved.unlocked || []).forEach(id => G.unlocked.add(id));
  (saved.wins || []).forEach(id => G.winsByTrack.add(id));
  if (saved.ghostBest) G.ghostBest = saved.ghostBest;
} catch (e) { /* private mode: play without saving */ }
function saveProgress() {
  try {
    localStorage.setItem('turbo-tumble-gp', JSON.stringify({
      unlocked: [...G.unlocked], wins: [...G.winsByTrack], ghostBest: G.ghostBest,
    }));
  } catch (e) { /* ignore */ }
}
function toast(icon, title, sub) {
  G.toasts.push({ icon, title, sub, t: 0, life: 3.4 });
  if (G.toasts.length > 3) G.toasts.shift();
}
function unlock(id) {
  if (G.unlocked.has(id)) return;
  const a = ACHIEVEMENTS.find(x => x.id === id);
  if (!a) return;
  G.unlocked.add(id); saveProgress();
  toast('🏆', 'Achievement: ' + a.name, a.blurb);
  sfx.achievement();
}
function banner(str, dur) { G.banner = str; G.bannerT = dur || 2.2; }

// --- Race setup -------------------------------------------------------------
function setupRace(modeId, trackIdx, opts) {
  opts = opts || {};
  G.mode = modeId;
  G.track = buildTrack(TRACKS[trackIdx], SEED + trackIdx * 13);
  G.rng = makeRng(SEED * 31 + trackIdx * 7 + G.gpRace * 101);
  G.laps = modeId === 'battle' ? 99 : (opts.laps || G.menu.laps);
  G.raceT = 0; G.countdown = opts.countdown != null ? opts.countdown : 3.2;
  G.finished = false; G.finishWait = 0; G.paused = false;
  G.projectiles = []; G.fx = []; G.particles = []; G.toasts = []; G.banner = ''; G.bannerT = 0;
  G.battleT = 90;
  const difficulty = DIFFICULTIES[G.menu.diff];
  G.karts = RACERS.map((def, i) => makeKart(def, i, i === 0));
  G.player = G.karts[0];
  // Starting grid: two columns ahead of the player, shuffled rivals.
  const rivals = G.karts.slice(1);
  for (let i = rivals.length - 1; i > 0; i--) {
    const j = Math.floor(G.rng() * (i + 1));
    [rivals[i], rivals[j]] = [rivals[j], rivals[i]];
  }
  // Grid sits behind the finish gantry; lap boundaries offset by the run-up.
  G.gridOffset = 9000;
  rivals.forEach((k, i) => {
    const row = Math.floor(i / 2);
    k.dist = -G.gridOffset + 3800 + (3 - row) * 1400;
    k.x = (i % 2 === 0 ? -1 : 1) * (row % 2 === 0 ? 0.66 : 0.36);
    setupAi(k, difficulty, G.rng);
  });
  G.player.dist = -G.gridOffset; G.player.x = 0;
  if (modeId === 'trial') {
    const ghost = makeKart({ name: 'Ghost', color: '#cfd4e0', suit: '#8a8fa3', helmet: '#ffffff' }, 8, false);
    ghost.ghost = true; ghost.dist = -G.gridOffset + 2600; ghost.x = 0.2;
    G.ghost = ghost;
    G.karts = [G.player, ghost];
  } else G.ghost = null;
  if (modeId === 'battle') G.karts.forEach(k => { k.balloons = 3; k.pops = 0; k.items = [rollItem(5, 8, G.rng)]; });
  computeRanks();
  G.state = 'race';
  updateStatus();
}
function computeRanks() {
  const sorted = [...G.karts].sort((a, b) => {
    if (G.mode === 'battle') return (b.pops - a.pops) || (b.balloons - a.balloons) || (b.dist - a.dist);
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.dist - a.dist;
  });
  sorted.forEach((k, i) => { k.rank = i + 1; });
  if (G.player) G.player.stats.worstRank = Math.max(G.player.stats.worstRank, G.player.rank);
  return sorted;
}

// --- Item context callbacks ---------------------------------------------------
const itemCtx = {
  get karts() { return G.karts; },
  get track() { return G.track; },
  get projectiles() { return G.projectiles; },
  get fx() { return G.fx; },
  get rng() { return G.rng; },
  onHit(owner, victim, itemId, spun) {
    if (G.mode === 'battle' && spun && victim.balloons > 0) {
      victim.balloons--;
      if (owner) owner.pops++;
      sfx.pop();
      toast('🎈', (owner ? owner.name : 'Someone') + ' popped ' + victim.name + '!', victim.balloons + ' balloons left');
      if (victim.balloons <= 0) { victim.balloons = 3; victim.speed = 0; }
      if (owner && owner.isPlayer && owner.pops >= 5) unlock('battle-ace');
    } else if (victim.isPlayer && spun) {
      toast('💫', 'You got hit!', itemById(itemId) ? itemById(itemId).name : 'Ouch');
      sfx.hit();
    } else if (owner && owner.isPlayer && spun) {
      toast('🎯', 'Direct hit on ' + victim.name + '!', itemById(itemId) ? itemById(itemId).name : '');
      sfx.hit();
    }
    computeRanks();
  },
  onEvent(name, kart) {
    if (name === 'lightning') { G.flashT = 0.35; sfx.thunder(); if (!kart.isPlayer) toast('⚡', kart.name + ' called the storm!', 'Everyone shrinks and spins'); }
    if (name === 'ink' && !kart.isPlayer) toast('🦑', kart.name + ' splattered ink!', 'Wipe your visor and keep driving');
    if (name === 'shrink' && !kart.isPlayer) toast('🔫', kart.name + ' shrank the leaders!', '');
    if (name.startsWith('get:') && kart.isPlayer) {
      sfx.itemGet();
      toast(itemById(name.slice(4)).icon, 'Got ' + itemById(name.slice(4)).name, itemById(name.slice(4)).blurb + ' — press E');
    }
  },
};

// --- Input --------------------------------------------------------------------
function playerInput() {
  const k = G.keys;
  let steer = 0;
  if (k.ArrowLeft || k.KeyA) steer -= 1;
  if (k.ArrowRight || k.KeyD) steer += 1;
  if (G.mouse.down) steer = clamp((G.mouse.x - W / 2) / 320, -1, 1);
  return {
    steer,
    throttle: !!(k.ArrowUp || k.KeyW || G.mouse.down),
    brake: !!(k.ArrowDown || k.KeyS),
    drift: !!(k.ShiftLeft || k.ShiftRight || k.Space),
    nitro: !!(k.KeyQ || k.KeyN),
  };
}
addEventListener('keydown', e => {
  audioInit();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  G.keys[e.code] = true;
  if (e.code === 'KeyM') toast('🔊', audioToggleMute() ? 'Sound off' : 'Sound on', '');
  if (G.state === 'menu') {
    if (e.code === 'Enter' || e.code === 'Space') startFromMenu();
    if (e.code === 'ArrowLeft') G.menu.track = (G.menu.track + 2) % 3;
    if (e.code === 'ArrowRight') G.menu.track = (G.menu.track + 1) % 3;
    if (e.code === 'ArrowUp') G.menu.mode = (G.menu.mode + 3) % 4;
    if (e.code === 'ArrowDown') G.menu.mode = (G.menu.mode + 1) % 4;
  } else if (G.state === 'race') {
    if ((e.code === 'KeyE' || e.code === 'KeyF') && G.countdown <= 0 && G.mode !== 'trial') {
      const used = useItem(itemCtx, G.player);
      if (used) sfx.itemUse();
    }
    if (e.code === 'KeyP' || e.code === 'Escape') G.paused = !G.paused;
    if (e.code === 'KeyR') setupRace(G.mode, TRACKS.indexOf(G.track.def));
  } else if (G.state === 'podium') {
    if (e.code === 'Enter' || e.code === 'Space') nextAfterPodium();
  }
});
addEventListener('keyup', e => { G.keys[e.code] = false; });
function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
canvas.addEventListener('pointerdown', e => {
  audioInit();
  const p = canvasPos(e);
  G.mouse.down = true; G.mouse.x = p.x; G.mouse.y = p.y;
  if (G.state === 'menu' || G.state === 'podium') {
    const hit = G.menuHits.find(hh => p.x >= hh.x && p.x <= hh.x + hh.w && p.y >= hh.y && p.y <= hh.y + hh.h);
    if (hit) {
      sfx.click();
      if (hit.action === 'start') startFromMenu();
      else if (hit.action === 'next') nextAfterPodium();
      else if (hit.action === 'mode') G.menu.mode = hit.value;
      else if (hit.action === 'track') G.menu.track = hit.value;
      else if (hit.action === 'diff') G.menu.diff = hit.value;
      else if (hit.action === 'laps') G.menu.laps = hit.value;
    }
  }
});
canvas.addEventListener('pointermove', e => { const p = canvasPos(e); G.mouse.x = p.x; G.mouse.y = p.y; });
addEventListener('pointerup', () => { G.mouse.down = false; });

function startFromMenu() {
  const modeId = MODES[G.menu.mode].id;
  G.gpRace = 0; G.gpPoints = {};
  setupRace(modeId, modeId === 'gp' ? 0 : G.menu.track);
}
function nextAfterPodium() {
  if (G.mode === 'gp' && G.gpRace < 2) {
    G.gpRace++;
    setupRace('gp', G.gpRace);
  } else {
    G.state = 'menu';
    setupMenuKarts();
  }
}
function setupMenuKarts() {
  G.karts = RACERS.map((def, i) => makeKart(def, i, i === 0));
  G.player = G.karts[0];
  G.track = buildTrack(TRACKS[G.menu.track], SEED);
}

// --- Simulation step ------------------------------------------------------------
function stepRace(dt, autopilot) {
  if (G.countdown > 0) {
    const before = Math.ceil(G.countdown);
    G.countdown -= dt;
    if (Math.ceil(G.countdown) !== before && G.countdown > 0) sfx.countBeep(false);
    if (G.countdown <= 0) { banner('GO!', 1.1); sfx.countBeep(true); }
    return;
  }
  G.raceT += dt;
  if (G.mode === 'battle') {
    G.battleT -= dt;
    if (G.battleT <= 0 && !G.finished) endRace();
  }
  const input = autopilot ? autopilotInput() : playerInput();
  for (const kart of G.karts) {
    if (kart.ghost) {
      const pace = G.track.trackLen / G.ghostBest;
      kart.speed = pace * (0.94 + 0.1 * Math.sin(kart.dist / 9000));
      kart.dist += kart.speed * dt;
      kart.x = Math.sin(kart.dist / 14000) * 0.5;
      kart.wobble += dt * 6;
      continue;
    }
    let inp;
    if (kart.isPlayer) inp = input;
    else {
      inp = aiInput(kart, dt, G.track, G.karts, G.rng, G.player.dist);
      if (inp.wantItem && G.mode !== 'trial') useItem(itemCtx, kart);
    }
    stepKart(kart, inp, dt, G.track);
    handleKartEvents(kart);
  }
  collideKarts(dt);
  if (G.mode !== 'trial') updateItems(itemCtx, dt);
  computeRanks();
  updateLaps(dt);
  // Sky parallax follows the bend.
  const seg = segAt(G.track, G.player.dist + 2000);
  G.skyOffset += seg.curve * clamp(G.player.speed / KART_MAX_SPEED, 0, 1.2) * dt * 0.55;
  if (G.player.coins >= 10) unlock('coin-baron');
  if (G.player.stats.driftBoosts >= 10) unlock('drift-pro');
  if (G.player.stats.purple >= 1) unlock('purple');
  if (G.player.stats.itemHits >= 5) unlock('item-sniper');
  if (G.player.stats.tricks >= 3) unlock('airtime');
  if (G.finished) {
    G.finishWait -= dt;
    if (G.finishWait <= 0 && G.state === 'race') showPodium();
  }
}
function autopilotInput() {
  const p = G.player;
  const ahead = segAt(G.track, p.dist + 2800);
  const targetX = clamp(-ahead.curve * 0.17, -0.8, 0.8);
  return {
    steer: clamp((targetX - p.x) * 2.6, -1, 1),
    throttle: true, brake: Math.abs(ahead.curve) > 4.6 && p.speed > KART_MAX_SPEED * 0.86,
    drift: Math.abs(ahead.curve) > 2.4 && p.speed > KART_MAX_SPEED * 0.55,
    nitro: p.nitro > 70 && Math.abs(ahead.curve) < 1,
  };
}
function handleKartEvents(kart) {
  for (const ev of kart.events) {
    if (ev === 'smoke' && kart.isPlayer) spawnSmoke();
    if (!kart.isPlayer) continue;
    if (ev === 'coin') sfx.coin();
    if (ev === 'driftBlue' || ev === 'driftPurple' || ev === 'trickLand') sfx.boost();
    if (ev === 'launch') toast('🛫', 'Airborne!', 'Hold Shift mid-air for a trick');
    if (ev === 'trick') toast('🤸', 'Trick!', 'Land it for a boost');
    if (ev === 'shieldPop') { toast('🛡', 'Shield saved you!', ''); sfx.pop(); }
    if (ev.startsWith('spin:')) sfx.spin();
  }
}
function spawnSmoke() {
  const p = G.player;
  for (const side of [-1, 1]) {
    G.particles.push({
      x: W / 2 + side * 130 - p.steerVis * 34, y: H - 26,
      vx: -side * 60 - p.steerVis * 120, vy: -46 - G.rng() * 50,
      r: 13 + G.rng() * 12, t: 0, life: 0.75, color: p.driftCharge >= 1.6 ? '#c9a6ff' : p.driftCharge >= 0.75 ? '#9fdcff' : '#e8e8f0', alpha: 0.5,
    });
  }
}
function collideKarts(dt) {
  const ks = G.karts.filter(k => !k.ghost);
  for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
    const a = ks[i], b = ks[j];
    if (Math.abs(a.dist - b.dist) > 680 || Math.abs(a.x - b.x) > 0.56) continue;
    if (Math.abs(a.airY - b.airY) > 500) continue;
    const push = (0.56 - Math.abs(a.x - b.x)) * Math.sign(a.x - b.x || (i % 2 ? 1 : -1));
    const crusher = a.giantT > 0 || a.starT > 0 ? a : (b.giantT > 0 || b.starT > 0 ? b : null);
    if (crusher) {
      const victim = crusher === a ? b : a;
      if (spinOut(victim, 'crush')) {
        G.fx.push({ kind: 'burst', dist: victim.dist, x: victim.x, t: 0, color: '#ffe45e' });
        if (crusher.isPlayer) { crusher.stats.itemHits++; toast('⭐', 'Flattened ' + victim.name + '!', ''); }
        if (victim.isPlayer) toast('💫', crusher.name + ' flattened you!', '');
        sfx.hit();
      }
    } else {
      a.x = clamp(a.x + push * dt * 7, -2.6, 2.6);
      b.x = clamp(b.x - push * dt * 7, -2.6, 2.6);
      const faster = a.speed > b.speed ? a : b, slower = faster === a ? b : a;
      if (faster.dist < slower.dist) { faster.speed = Math.max(slower.speed, faster.speed - 1500 * dt); }
      if ((a.isPlayer || b.isPlayer) && Math.abs(a.speed - b.speed) > 700) sfx.pop();
    }
  }
}
function updateLaps(dt) {
  for (const kart of G.karts) {
    if (kart.ghost || kart.finished) continue;
    const lapNow = Math.floor((kart.dist + G.gridOffset) / G.track.trackLen) + 1;
    if (lapNow > kart.lap) {
      const lapTime = G.raceT - kart.lapStart;
      if (kart.lap >= 1 && lapTime > 5) {
        kart.lastLap = lapTime;
        if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
      }
      kart.lapStart = G.raceT;
      kart.lap = lapNow;
      if (kart.isPlayer && G.mode !== 'battle') {
        if (!kart.stats.offroadLap && lapNow > 1) unlock('clean-lap');
        kart.stats.offroadLap = false;
        if (G.mode === 'trial' && lapTime > 5) {
          if (lapTime < G.ghostBest) { unlock('ghost-buster'); G.ghostBest = lapTime; saveProgress(); toast('👻', 'New ghost lap ' + fmtTime(lapTime) + '!', 'The ghost just got faster'); }
          else toast('⏱', 'Lap ' + fmtTime(lapTime), 'Ghost best ' + fmtTime(G.ghostBest));
        }
        if (lapNow === G.laps) banner('FINAL LAP!', 2);
        else if (lapNow < G.laps) banner('LAP ' + lapNow, 1.4);
        sfx.fanfare();
      }
    }
    // Checkpoint splits (quarters) — proof you ran the whole lap.
    const frac = wrapZ(G.track, kart.dist) / G.track.trackLen;
    const quarter = Math.floor(frac * 4);
    if (quarter !== kart.checkpoint) {
      kart.checkpoint = quarter;
      if (kart.isPlayer && G.mode === 'trial' && quarter > 0) {
        toast('🚩', 'Checkpoint ' + quarter + '/3', 'Split ' + fmtTime(G.raceT - kart.lapStart));
      }
    }
    if (G.mode !== 'battle' && !kart.finished && kart.dist >= G.laps * G.track.trackLen - G.gridOffset) {
      kart.finished = true; kart.finishTime = G.raceT;
      if (kart.isPlayer) endRace();
    }
  }
  void dt;
}
function endRace() {
  if (G.finished) return;
  G.finished = true;
  G.finishWait = G.mode === 'battle' ? 0.6 : 2.4;
  computeRanks();
  const p = G.player;
  if (G.mode !== 'battle') banner(p.rank === 1 ? '🏆 YOU WIN!' : '🏁 FINISH — ' + p.rank + (p.rank === 2 ? 'nd' : p.rank === 3 ? 'rd' : 'th'), 2.4);
  else banner('⏱ TIME!', 1.6);
  sfx.fanfare();
  spawnConfetti();
  // End-of-race achievements.
  if (p.rank === 1 && G.mode !== 'trial') {
    unlock('first-win');
    if (p.stats.worstRank >= 8) unlock('comeback');
    const second = G.karts.find(k => k.rank === 2);
    if (second && Math.abs((p.dist - second.dist) / Math.max(900, second.speed)) < 0.5) unlock('photo');
    G.winsByTrack.add(G.track.def.id); saveProgress();
    if (G.winsByTrack.size >= 3) unlock('hat-trick');
  }
  if (p.rank <= 3 && G.mode !== 'trial') unlock('podium');
  if (p.stats.spins === 0 && G.mode !== 'trial') unlock('untouchable');
  if (G.mode === 'gp') {
    for (const k of G.karts) G.gpPoints[k.idx] = (G.gpPoints[k.idx] || 0) + (POINTS_TABLE[k.rank - 1] || 0);
    if (G.gpRace >= 2) {
      const champ = [...G.karts].sort((a, b) => (G.gpPoints[b.idx] || 0) - (G.gpPoints[a.idx] || 0))[0];
      if (champ.isPlayer) unlock('gp-champ');
    }
  }
  updateStatus();
}
function spawnConfetti() {
  const cols = ['#ff5fa2', '#ffe45e', '#22e6d8', '#7ee08a', '#ffb347'];
  for (let i = 0; i < 130; i++) {
    G.particles.push({
      x: G.rng() * W, y: -20 - G.rng() * 200, vx: (G.rng() - 0.5) * 90, vy: 130 + G.rng() * 190,
      r: 4 + G.rng() * 5, t: 0, life: 3.2, color: cols[i % cols.length], alpha: 0.95,
    });
  }
}
function showPodium() {
  // Estimate unfinished rivals' times so the table is complete.
  for (const k of G.karts) {
    if (!k.finished && G.mode !== 'battle') {
      k.finishTime = G.raceT + Math.max(0, (G.laps * G.track.trackLen - G.gridOffset - k.dist)) / Math.max(1200, k.speed);
    }
  }
  if (G.mode === 'gp' && G.gpRace >= 2) {
    [...G.karts].sort((a, b) => (G.gpPoints[b.idx] || 0) - (G.gpPoints[a.idx] || 0))
      .forEach((k, i) => { k.rank = i + 1; });
  } else computeRanks();
  G.state = 'podium';
  updateStatus();
}
function updateStatus() {
  const el = document.getElementById('status');
  if (!el) return;
  el.textContent = G.state === 'menu' ? 'Turbo Tumble GP menu: choose a mode and track, then start.'
    : G.state === 'podium' ? 'Race results. Press Enter to continue.'
    : G.track.def.name + ', lap ' + Math.min(G.player.lap, G.laps) + ' of ' + G.laps + ', position ' + G.player.rank + ' of ' + G.karts.length + '.';
}

// --- Screenshot scenes ---------------------------------------------------------
function setupShot(name) {
  G.time = 2.4;
  if (name === 'cover') {
    setupRace('single', 0, { countdown: 2.4 });
    G.player.items = ['lantern', 'pepper'];
    G.player.coins = 6; G.player.nitro = 65;
    G.raceT = 0;
  } else if (name === 'drift') {
    setupRace('single', 1, { countdown: 0 });
    const L = G.track.trackLen;
    G.player.dist = L + L * 0.295; G.player.x = -0.25; G.player.speed = 3100;
    G.player.lap = 2; G.player.drifting = true; G.player.driftDir = 1; G.player.driftCharge = 1.85;
    G.player.steerVis = 1.1; applyBoost(G.player, 1.45, 2); G.player.nitro = 82; G.player.coins = 8;
    G.player.items = ['star', 'soap'];
    G.raceT = 47.3; G.player.bestLap = 41.8; G.player.lapStart = 41.8;
    placeRivals([3400, 5200, -2600, -4400, 7600, -6800, 9800]);
    const rival = G.karts[1]; rival.x = 0.62; rival.speed = 2900; rival.drifting = true; rival.steerVis = 0.9;
    for (let i = 0; i < 26; i++) spawnSmoke();
    G.particles.forEach(p => { p.t = G.rng() * 0.5; p.x += (G.rng() - 0.5) * 190; p.y -= G.rng() * 46; });
    toast('🏆', 'Achievement: Purple Haze', 'Release a full-charge purple drift boost');
    computeRanks();
  } else if (name === 'items') {
    setupRace('single', 0, { countdown: 0 });
    const L = G.track.trackLen;
    G.player.dist = L * 3 - 9800; G.player.x = 0.1; G.player.speed = 2950; G.player.lap = 3;
    G.player.items = ['cracker', 'shield']; G.player.coins = 10; G.player.nitro = 58; G.player.shield = true;
    G.raceT = 96.4; G.player.bestLap = 33.9; G.player.lapStart = 64.2;
    placeRivals([3000, 4800, -2400, -4600, 7200, -7000, -9200]);
    const victim = G.karts[1]; victim.x = -0.3; victim.spinT = 1.1; victim.heading = 2.2; victim.speed = 700;
    G.fx.push({ kind: 'burst', dist: victim.dist, x: victim.x, t: 0.18, color: '#ffb347' });
    G.projectiles.push({ kind: 'lantern', dist: G.player.dist + 2500, x: 0.42, speed: 4200, owner: G.player, target: G.karts[2], ttl: 4 });
    G.projectiles.push({ kind: 'cracker', dist: G.player.dist + 3900, x: -0.5, speed: 5200, owner: G.karts[3], target: null, ttl: 2 });
    banner('FINAL LAP!', 2);
    toast('🎯', 'Direct hit on ' + victim.name + '!', 'Homing Lantern');
    computeRanks();
  } else if (name === 'podium') {
    setupRace('gp', 0, { countdown: 0 });
    G.gpRace = 2;
    const order = [0, 4, 1, 7, 2, 6, 3, 5];
    order.forEach((kartIdx, rank) => {
      const k = G.karts[kartIdx];
      k.rank = rank + 1; k.finished = true;
      k.finishTime = 98.4 + rank * 2.7; k.bestLap = 32.1 + rank * 0.9;
      G.gpPoints[k.idx] = [41, 33, 29, 24, 21, 17, 13, 9][rank];
    });
    G.raceT = 98.4;
    ['first-win', 'podium', 'purple', 'drift-pro', 'coin-baron', 'gp-champ', 'item-sniper', 'airtime', 'clean-lap', 'comeback']
      .forEach(id => G.unlocked.add(id));
    G.state = 'podium';
  }
  G.menuHits = [];
}
function placeRivals(offsets) {
  G.karts.slice(1).forEach((k, i) => {
    k.dist = G.player.dist + offsets[i % offsets.length];
    k.x = [-0.55, 0.5, -0.2, 0.72, -0.75, 0.25, -0.4][i % 7];
    k.speed = 2600 + (i % 3) * 180;
    k.lap = G.player.lap;
  });
}

// --- Autotest -------------------------------------------------------------------
function runAutotest() {
  const results = [];
  const check = (name, ok) => results.push([name, !!ok]);
  check('3 tracks', TRACKS.length === 3);
  check('8 racers', RACERS.length === 8);
  check('12 items', ITEMS.length === 12);
  check('4 modes', MODES.length === 4);
  check('15 achievements', ACHIEVEMENTS.length === 15);
  check('every track has item boxes and coins', TRACKS.every(t => t.itemRows.length >= 5 && t.coinRows.length >= 5));
  // Drift charge + release boost.
  setupRace('single', 0, { countdown: 0 });
  const p = G.player;
  p.speed = KART_MAX_SPEED * 0.9; p.dist = G.track.trackLen * 0.2;
  for (let i = 0; i < 90; i++) stepKart(p, { steer: 1, throttle: true, brake: false, drift: true, nitro: false }, 1 / 30, G.track);
  check('drift charges up', p.driftCharge >= 0.75);
  stepKart(p, { steer: 0, throttle: true, brake: false, drift: false, nitro: false }, 1 / 30, G.track);
  check('drift release boosts', p.boostT > 0 && p.stats.driftBoosts >= 1);
  // Item grant is rank-weighted and capped at 2 slots.
  const rng = makeRng(99);
  let strongWhenLast = 0, strongWhenFirst = 0;
  for (let i = 0; i < 400; i++) {
    if (itemById(rollItem(8, 8, rng)).power >= 4) strongWhenLast++;
    if (itemById(rollItem(1, 8, rng)).power >= 4) strongWhenFirst++;
  }
  check('item boxes favour the back of the pack', strongWhenLast > strongWhenFirst * 1.6);
  p.items = []; grantItem(p, 8, 8, rng); grantItem(p, 8, 8, rng);
  check('two item slots', p.items.length === 2 && grantItem(p, 8, 8, rng) === null);
  // Item hit: homing lantern spins the rival ahead.
  setupRace('single', 1, { countdown: 0 });
  G.player.dist = 20000; G.player.x = 0; G.player.speed = 2600;
  const rival = G.karts[1]; rival.dist = 23500; rival.x = 0.1; rival.speed = 2400;
  G.karts.slice(2).forEach((k, i) => { k.dist = 4000 + i * 900; });
  G.player.items = ['lantern'];
  useItem(itemCtx, G.player);
  for (let i = 0; i < 240 && rival.spinT <= 0; i++) { rival.dist += rival.speed / 30; updateItems(itemCtx, 1 / 30); }
  check('homing lantern hits', rival.spinT > 0 || G.player.stats.itemHits > 0);
  // Full simulated race with autopilot: player finishes, ranks are a permutation.
  setupRace('single', 2, { countdown: 0 });
  G.menu.laps = 3; G.laps = 3;
  let steps = 0;
  while (!G.player.finished && steps < 30 * 420) { stepRace(1 / 30, true); steps++; }
  check('simulated race finishes', G.player.finished);
  check('player laps counted', G.player.lap >= 3);
  const ranks = G.karts.map(k => k.rank).sort((a, b) => a - b).join(',');
  check('ranks are 1..8', ranks === '1,2,3,4,5,6,7,8');
  check('AI made progress', G.karts.slice(1).every(k => k.dist > G.track.trackLen));
  check('best lap recorded', G.player.bestLap > 0);
  // Battle simulation runs its clock and pops balloons.
  setupRace('battle', 1, { countdown: 0 });
  steps = 0;
  while (!G.finished && steps < 30 * 200) {
    stepRace(1 / 30, true);
    if (steps % 150 === 0 && G.player.items.length) useItem(itemCtx, G.player);
    steps++;
  }
  check('battle clock ends the match', G.finished && G.battleT <= 0);
  check('battle ranks assigned', G.karts.every(k => k.rank >= 1 && k.rank <= 8));
  // Time trial has a ghost.
  setupRace('trial', 0, { countdown: 0 });
  for (let i = 0; i < 300; i++) stepRace(1 / 30, true);
  check('time trial ghost runs', !!G.ghost && G.ghost.dist > 600);
  const passed = results.filter(r => r[1]).length;
  const summary = 'AUTOTEST ' + (passed === results.length ? 'PASS' : 'FAIL') + ' ' + passed + '/' + results.length;
  document.title = summary + ' — Turbo Tumble GP';
  const div = document.createElement('div');
  div.id = 'autotest';
  div.textContent = summary + ' | ' + results.map(r => (r[1] ? 'ok:' : 'FAIL:') + r[0]).join(' | ');
  document.body.appendChild(div);
  setupMenuKarts(); G.state = 'menu';
  return summary;
}

// --- Main loop --------------------------------------------------------------------
let lastTs = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  G.menuHits = [];
  if (SHOT) {
    // Deterministic screenshot: render the staged scene, barely animate.
    G.time += dt * 0.25;
    drawScene(g, G, W, H);
    if (G.state === 'race') drawHud(g, G, W, H);
    if (G.state === 'podium') drawPodium(g, G, W, H);
    return;
  }
  G.time += dt;
  for (const t of G.toasts) t.t += dt;
  G.toasts = G.toasts.filter(t => t.t < t.life);
  if (G.bannerT > 0) G.bannerT -= dt;
  if (G.flashT > 0) G.flashT -= dt;
  for (const fx of G.fx) fx.t += dt;
  G.fx = G.fx.filter(fx => fx.t < 0.75);
  for (const p of G.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.life > 2 ? 60 : -30) * dt; }
  G.particles = G.particles.filter(p => p.t < p.life);
  if (G.state === 'menu') {
    if (G.track.def !== TRACKS[G.menu.track]) G.track = buildTrack(TRACKS[G.menu.track], SEED);
    drawMenu(g, G, W, H);
    audioEngine(0, false, false);
  } else if (G.state === 'race') {
    if (!G.paused) stepRace(dt, false);
    drawScene(g, G, W, H);
    drawHud(g, G, W, H);
    if (G.flashT > 0) { g.fillStyle = 'rgba(255,255,220,' + (G.flashT * 1.6) + ')'; g.fillRect(0, 0, W, H); }
    audioEngine(clamp(G.player.speed / KART_MAX_SPEED, 0, 1.3), G.player.drifting, G.countdown <= 0 && !G.paused);
    audioMusic(dt, !G.paused);
  } else if (G.state === 'podium') {
    drawPodium(g, G, W, H);
    audioEngine(0, false, false);
  }
}

setupMenuKarts();
if (SHOT) setupShot(SHOT);
else if (params.get('autotest')) runAutotest();
requestAnimationFrame(frame);
