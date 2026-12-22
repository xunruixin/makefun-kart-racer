// HUD and screens: position / lap / times, speedometer, nitro gauge, item slots,
// live ranking tower, minimap, countdown lights, menu and podium results.
import { TRACKS, MODES, DIFFICULTIES, ITEMS, ACHIEVEMENTS, ORDINALS, clamp, fmtTime } from './data.js';
import { itemById } from './items.js';
import { rr, drawKartShape, star, shade } from './render.js';

export function panel(g, x, y, w, h, r) {
  g.fillStyle = 'rgba(12,12,30,0.62)'; rr(g, x, y, w, h, r || 14); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 1.5; g.stroke();
}
function text(g, str, x, y, size, color, align, weight) {
  g.font = (weight || 800) + ' ' + size + 'px system-ui, sans-serif';
  g.textAlign = align || 'left'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(8,8,20,0.65)'; g.fillText(str, x + 2, y + 2);
  g.fillStyle = color || '#ffffff'; g.fillText(str, x, y);
}

export function drawHud(g, G, w, h) {
  const p = G.player;
  // Top-left: big position + gap to neighbours.
  panel(g, 18, 16, 196, 108);
  text(g, ORDINALS[p.rank - 1] || p.rank, 36, 58, 58, p.rank === 1 ? '#ffe45e' : '#ffffff');
  text(g, '/ ' + G.karts.length, 128, 74, 24, '#cfd4e0');
  const ahead = G.karts.find(k => k.rank === p.rank - 1);
  const behind = G.karts.find(k => k.rank === p.rank + 1);
  let gapLine = '—';
  if (G.mode === 'battle') gapLine = '🎈 ' + p.balloons + '   Pops ' + p.pops;
  else if (p.speed < 60 && G.raceT < 0.1) gapLine = '— on the grid —';
  else if (ahead) gapLine = '▲ ' + ((ahead.dist - p.dist) / Math.max(900, p.speed)).toFixed(1) + 's to ' + ahead.name;
  else if (behind) gapLine = '▼ +' + ((p.dist - behind.dist) / Math.max(900, behind.speed)).toFixed(1) + 's clear';
  text(g, gapLine, 36, 104, 16, '#aee6ff', 'left', 700);
  // Top-centre: lap + race clock (or battle timer).
  panel(g, w / 2 - 150, 16, 300, 64);
  if (G.mode === 'battle') {
    text(g, '⏱ ' + Math.max(0, Math.ceil(G.battleT)) + 's', w / 2, 40, 34, G.battleT < 11 ? '#ff5f5f' : '#ffffff', 'center');
    text(g, 'BATTLE ARENA — pop balloons!', w / 2, 66, 14, '#ffe45e', 'center', 700);
  } else {
    text(g, 'Lap ' + Math.min(p.lap, G.laps) + '/' + G.laps, w / 2 - 78, 48, 36, '#ffffff', 'center');
    text(g, fmtTime(G.raceT), w / 2 + 76, 42, 24, '#aee6ff', 'center');
    text(g, 'best ' + fmtTime(p.bestLap || null), w / 2 + 76, 66, 14, '#cfd4e0', 'center', 700);
  }
  // Track name chip under the clock.
  text(g, G.track.def.name + (G.mode === 'gp' ? '  ·  GP race ' + (G.gpRace + 1) + '/3' : ''), w / 2, 98, 16, '#ffe9c4', 'center', 700);
  // Right: live ranking tower.
  const sorted = [...G.karts].sort((a, b) => a.rank - b.rank);
  panel(g, w - 232, 16, 214, 30 + sorted.length * 30);
  text(g, G.mode === 'battle' ? 'SCORE' : 'POSITIONS', w - 214, 34, 14, '#ffe45e', 'left', 900);
  sorted.forEach((k, i) => {
    const y = 62 + i * 30;
    if (k.isPlayer) { g.fillStyle = 'rgba(255,207,63,0.28)'; rr(g, w - 224, y - 13, 198, 26, 8); g.fill(); }
    g.fillStyle = k.def.color; g.beginPath(); g.arc(w - 202, y, 9, 0, 6.29); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.5; g.stroke();
    text(g, (i + 1) + '. ' + k.name, w - 186, y, 16, k.isPlayer ? '#ffe45e' : '#ffffff', 'left', k.isPlayer ? 900 : 700);
    const right = G.mode === 'battle' ? '🎈' + k.balloons + ' · ' + k.pops
      : (k.finished ? '🏁' : 'L' + Math.min(k.lap, G.laps));
    text(g, right, w - 34, y, 14, '#cfd4e0', 'right', 700);
  });
  // Bottom-left: item slots (2) + coins.
  for (let i = 0; i < 2; i++) {
    const x = 22 + i * 92, y = h - 118;
    panel(g, x, y, 82, 82, 16);
    const id = p.items[i];
    if (id) {
      const it = itemById(id);
      g.fillStyle = it.color; rr(g, x + 6, y + 6, 70, 70, 13); g.globalAlpha = 0.3; g.fill(); g.globalAlpha = 1;
      text(g, it.icon, x + 41, y + 36, 40, '#ffffff', 'center');
      text(g, it.name.split(' ').slice(-1)[0], x + 41, y + 68, 13, '#ffffff', 'center', 800);
      if (i === 0) text(g, 'E', x + 14, y + 14, 13, '#ffe45e', 'center', 900);
    } else {
      text(g, '?', x + 41, y + 42, 34, 'rgba(255,255,255,0.35)', 'center', 900);
    }
  }
  panel(g, 22, h - 168, 196, 40);
  text(g, '★ ' + p.coins + ' coins', 36, h - 148, 18, '#ffcf3f', 'left', 900);
  if (p.shield) text(g, '🛡 shield', 138, h - 148, 15, '#7ee0ff', 'left', 800);
  // Bottom-right: speedometer + nitro gauge.
  panel(g, w - 252, h - 138, 234, 122);
  const kmh = Math.round(p.speed / 2750 * 148);
  text(g, String(kmh), w - 140, h - 92, 56, kmh > 140 ? '#ff8a5c' : '#ffffff', 'center', 900);
  text(g, 'km/h', w - 62, h - 74, 16, '#cfd4e0', 'center', 700);
  text(g, 'NITRO  [Q]', w - 232, h - 50, 13, '#7ee0ff', 'left', 900);
  g.fillStyle = 'rgba(255,255,255,0.16)'; rr(g, w - 232, h - 40, 196, 16, 8); g.fill();
  const nitroGrad = g.createLinearGradient(w - 232, 0, w - 36, 0);
  nitroGrad.addColorStop(0, '#22e6d8'); nitroGrad.addColorStop(1, '#b07aff');
  g.fillStyle = nitroGrad; rr(g, w - 232, h - 40, 196 * clamp(p.nitro / 100, 0, 1), 16, 8); g.fill();
  if (p.drifting) {
    const charge = clamp(p.driftCharge / 1.6, 0, 1);
    text(g, p.driftCharge >= 1.6 ? 'PURPLE BOOST READY!' : p.driftCharge >= 0.75 ? 'BOOST READY — release!' : 'DRIFTING…',
      w / 2, h - 196, 22, p.driftCharge >= 1.6 ? '#d8a6ff' : '#7ee0ff', 'center', 900);
    g.fillStyle = 'rgba(255,255,255,0.2)'; rr(g, w / 2 - 110, h - 178, 220, 10, 5); g.fill();
    g.fillStyle = p.driftCharge >= 1.6 ? '#b07aff' : '#54c8ff';
    rr(g, w / 2 - 110, h - 178, 220 * charge, 10, 5); g.fill();
  }
  drawMinimap(g, G, 118, h - 268, 118);
  // Toasts (achievements, lap banners, item hits).
  G.toasts.forEach((t, i) => {
    const a = clamp(1 - Math.max(0, t.t - t.life + 0.6) / 0.6, 0, 1);
    g.globalAlpha = a;
    const tw = Math.max(300, t.title.length * 13 + 90);
    panel(g, w / 2 - tw / 2, 128 + i * 66, tw, 56, 16);
    text(g, t.icon || '🏆', w / 2 - tw / 2 + 34, 156 + i * 66, 30, '#ffe45e', 'center');
    text(g, t.title, w / 2 - tw / 2 + 66, 146 + i * 66, 20, '#ffe45e', 'left', 900);
    text(g, t.sub || '', w / 2 - tw / 2 + 66, 168 + i * 66, 14, '#ffffff', 'left', 700);
    g.globalAlpha = 1;
  });
  if (G.banner && G.bannerT > 0) {
    const scale = 1 + Math.max(0, G.bannerT - 1.7) * 0.9;
    g.save(); g.translate(w / 2, h * 0.295); g.scale(scale, scale);
    text(g, G.banner, 0, 0, 74, '#ffe45e', 'center', 900);
    g.restore();
  }
  if (G.countdown > 0) drawCountdown(g, G, w, h);
  if (G.paused) {
    g.fillStyle = 'rgba(8,8,24,0.55)'; g.fillRect(0, 0, w, h);
    text(g, 'PAUSED', w / 2, h / 2 - 30, 64, '#ffffff', 'center', 900);
    text(g, 'P / Esc resume · R restart race · M mute', w / 2, h / 2 + 30, 20, '#cfd4e0', 'center', 700);
  }
}
function drawCountdown(g, G, w, h) {
  const lit = G.countdown > 2 ? 1 : G.countdown > 1 ? 2 : 3;
  panel(g, w / 2 - 118, h * 0.155, 236, 92, 20);
  for (let i = 0; i < 3; i++) {
    const cx = w / 2 - 68 + i * 68, cy = h * 0.155 + 46;
    g.fillStyle = '#23233a'; g.beginPath(); g.arc(cx, cy, 27, 0, 6.29); g.fill();
    if (i < lit) {
      const glow = g.createRadialGradient(cx, cy, 2, cx, cy, 44);
      glow.addColorStop(0, 'rgba(255,70,50,0.85)'); glow.addColorStop(1, 'rgba(255,70,50,0)');
      g.fillStyle = glow; g.fillRect(cx - 46, cy - 46, 92, 92);
      g.fillStyle = '#ff4632'; g.beginPath(); g.arc(cx, cy, 23, 0, 6.29); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.65)'; g.beginPath(); g.arc(cx - 7, cy - 8, 7, 0, 6.29); g.fill();
    }
  }
  text(g, 'GET READY…', w / 2, h * 0.155 + 118, 24, '#ffffff', 'center', 900);
}
export function drawMinimap(g, G, cx, cy, size) {
  const o = G.track.outline;
  panel(g, cx - size / 2 - 10, cy - size / 2 - 10, size + 20, size + 20, 16);
  const sx = size / Math.max(1, o.maxX - o.minX), sy = size / Math.max(1, o.maxY - o.minY);
  const ox = cx - (o.minX + o.maxX) / 2 * sx, oy = cy - (o.minY + o.maxY) / 2 * sy;
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 7; g.lineJoin = 'round';
  g.beginPath();
  o.pts.forEach((p, i) => { const px = ox + p.x * sx, py = oy + p.y * sy; i ? g.lineTo(px, py) : g.moveTo(px, py); });
  g.closePath(); g.stroke();
  g.strokeStyle = 'rgba(20,20,40,0.8)'; g.lineWidth = 3; g.stroke();
  const totalSegs = G.track.n;
  for (const kart of G.karts) {
    const frac = ((kart.dist / G.track.trackLen) % 1 + 1) % 1;
    const idx = Math.floor(frac * o.pts.length) % o.pts.length;
    const p = o.pts[idx];
    g.fillStyle = kart.def.color;
    g.beginPath(); g.arc(ox + p.x * sx, oy + p.y * sy, kart.isPlayer ? 6.5 : 4.5, 0, 6.29); g.fill();
    g.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)'; g.lineWidth = kart.isPlayer ? 2.5 : 1.2; g.stroke();
  }
  void totalSegs;
}

// --- Menu -----------------------------------------------------------------
export const MENU_LAYOUT = { modeY: 252, trackY: 368, optY: 512 };
export function drawMenu(g, G, w, h) {
  const def = TRACKS[G.menu.track];
  // Animated backdrop: the selected track's sky with a parade of karts.
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, def.sky[0]); grad.addColorStop(0.55, def.sky[2]); grad.addColorStop(1, def.sky[3]);
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  g.fillStyle = def.sun; g.beginPath(); g.arc(w * 0.85, 108, 54, 0, 6.29); g.fill();
  g.fillStyle = 'rgba(10,10,28,0.35)'; g.fillRect(0, h - 120, w, 120);
  G.karts.forEach((k, i) => {
    const kx = 90 + i * 158, ky = h - 26 + Math.sin(G.time * 3 + i * 1.3) * 4;
    drawKartShape(g, k, kx, ky, 128, G.time, { tilt: Math.sin(G.time * 2 + i) * 0.04 });
  });
  // Title block.
  text(g, '🏁 TURBO TUMBLE GP', w / 2, 66, 64, '#ffffff', 'center', 900);
  text(g, '3 tracks · 8 racers · 12 items · 4 modes · 15 achievements', w / 2, 112, 22, '#ffe45e', 'center', 800);
  text(g, 'Drift for purple boosts, hurl homing lanterns, cross the finish first!', w / 2, 142, 18, '#ffffff', 'center', 700);
  // Mode cards.
  MODES.forEach((m, i) => {
    const x = 70 + i * 295, y = MENU_LAYOUT.modeY, sel = G.menu.mode === i;
    g.fillStyle = sel ? 'rgba(255,207,63,0.92)' : 'rgba(12,12,30,0.66)';
    rr(g, x, y, 272, 92, 18); g.fill();
    g.strokeStyle = sel ? '#ffffff' : 'rgba(255,255,255,0.3)'; g.lineWidth = sel ? 4 : 1.5; g.stroke();
    text(g, ['🏆', '🏎', '⏱', '🎈'][i] + ' ' + m.name, x + 136, y + 28, 24, sel ? '#3a2408' : '#ffffff', 'center', 900);
    wrapText(g, m.blurb, x + 136, y + 58, 240, 15, sel ? '#5e3d10' : '#cfd4e0');
    G.menuHits.push({ x, y, w: 272, h: 92, action: 'mode', value: i });
  });
  // Track cards.
  TRACKS.forEach((t, i) => {
    const x = 70 + i * 395, y = MENU_LAYOUT.trackY, sel = G.menu.track === i;
    const tg = g.createLinearGradient(x, y, x, y + 112);
    tg.addColorStop(0, t.sky[1]); tg.addColorStop(1, t.sky[3]);
    g.fillStyle = tg; rr(g, x, y, 372, 112, 18); g.fill();
    g.strokeStyle = sel ? '#ffe45e' : 'rgba(255,255,255,0.35)'; g.lineWidth = sel ? 5 : 1.5; g.stroke();
    g.fillStyle = 'rgba(10,10,28,0.45)'; rr(g, x, y + 58, 372, 54, 14); g.fill();
    text(g, t.name, x + 20, y + 30, 27, '#ffffff', 'left', 900);
    text(g, t.place, x + 20, y + 76, 15, '#ffe9c4', 'left', 700);
    text(g, t.hazard, x + 20, y + 97, 13, '#cfd4e0', 'left', 600);
    G.menuHits.push({ x, y, w: 372, h: 112, action: 'track', value: i });
  });
  // Difficulty + laps + start.
  text(g, 'Difficulty', 96, MENU_LAYOUT.optY, 18, '#ffffff', 'left', 900);
  DIFFICULTIES.forEach((d, i) => {
    const x = 200 + i * 132, sel = G.menu.diff === i;
    g.fillStyle = sel ? '#22e6d8' : 'rgba(12,12,30,0.66)'; rr(g, x, MENU_LAYOUT.optY - 22, 120, 44, 22); g.fill();
    text(g, d.name, x + 60, MENU_LAYOUT.optY, 18, sel ? '#06302c' : '#ffffff', 'center', 900);
    G.menuHits.push({ x, y: MENU_LAYOUT.optY - 22, w: 120, h: 44, action: 'diff', value: i });
  });
  text(g, 'Laps', 648, MENU_LAYOUT.optY, 18, '#ffffff', 'left', 900);
  [1, 3, 5].forEach((laps, i) => {
    const x = 712 + i * 74, sel = G.menu.laps === laps;
    g.fillStyle = sel ? '#ff5fa2' : 'rgba(12,12,30,0.66)'; rr(g, x, MENU_LAYOUT.optY - 22, 62, 44, 22); g.fill();
    text(g, String(laps), x + 31, MENU_LAYOUT.optY, 19, sel ? '#3d0a24' : '#ffffff', 'center', 900);
    G.menuHits.push({ x, y: MENU_LAYOUT.optY - 22, w: 62, h: 44, action: 'laps', value: laps });
  });
  const pulse = 1 + Math.sin(G.time * 4) * 0.03;
  g.save(); g.translate(1064, MENU_LAYOUT.optY); g.scale(pulse, pulse);
  g.fillStyle = '#e8452c'; rr(g, -118, -34, 236, 68, 34); g.fill();
  g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.stroke();
  text(g, '▶ START RACE', 0, 0, 27, '#ffffff', 'center', 900);
  g.restore();
  G.menuHits.push({ x: 946, y: MENU_LAYOUT.optY - 34, w: 236, h: 68, action: 'start', value: 0 });
  text(g, 'Drive: WASD / arrows · Drift: Shift / Space · Item: E · Nitro: Q · Mouse: hold to accelerate, move to steer · M mute · P pause',
    w / 2, 566, 16, '#ffffff', 'center', 700);
}
function wrapText(g, str, cx, y, maxW, size, color) {
  g.font = '700 ' + size + 'px system-ui, sans-serif';
  const words = str.split(' '); const lines = []; let line = '';
  for (const word of words) {
    if (g.measureText(line + ' ' + word).width > maxW && line) { lines.push(line); line = word; }
    else line = line ? line + ' ' + word : word;
  }
  if (line) lines.push(line);
  lines.slice(0, 2).forEach((l, i) => text(g, l, cx, y + i * (size + 3), size, color, 'center', 700));
}

// --- Podium / results -------------------------------------------------------
export function drawPodium(g, G, w, h) {
  const def = G.track.def;
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, def.sky[0]); grad.addColorStop(0.6, def.sky[2]); grad.addColorStop(1, def.sky[3]);
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  // Confetti rain.
  const cols = ['#ff5fa2', '#ffe45e', '#22e6d8', '#7ee08a', '#ffb347'];
  for (let i = 0; i < 90; i++) {
    const cx = (i * 157.3 + G.time * (30 + i % 40)) % w;
    const cy = (i * 211.7 + G.time * (90 + i % 70)) % h;
    g.fillStyle = cols[i % cols.length];
    g.save(); g.translate(cx, cy); g.rotate(G.time * 3 + i); g.fillRect(-5, -3, 10, 6); g.restore();
  }
  const sorted = [...G.karts].sort((a, b) => a.rank - b.rank);
  const title = G.mode === 'battle' ? '🎈 BATTLE RESULTS'
    : G.mode === 'gp' && G.gpRace >= 2 ? '🏆 GRAND PRIX CHAMPION'
    : sorted[0] && sorted[0].isPlayer ? '🏆 YOU WIN!' : '🏁 RACE RESULTS';
  text(g, title, w / 2, 58, 52, '#ffffff', 'center', 900);
  text(g, def.name + ' · ' + MODES.find(m => m.id === G.mode).name + ' · ' + fmtTime(G.raceT), w / 2, 100, 19, '#ffe45e', 'center', 800);
  // Podium blocks for the top 3 with their karts on top.
  const podiumX = [w / 2, w / 2 - 208, w / 2 + 208];
  const podiumH = [150, 106, 80];
  const medal = ['🥇', '🥈', '🥉'];
  for (let i = 0; i < 3; i++) {
    const k = sorted[i]; if (!k) continue;
    const bx = podiumX[i], by = 462;
    g.fillStyle = ['#ffcf3f', '#cfd4e0', '#e09a5c'][i];
    rr(g, bx - 93, by - podiumH[i], 186, podiumH[i], 12); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(bx - 93, by - podiumH[i], 186, 14);
    text(g, String(i + 1), bx, by - podiumH[i] / 2 + 22, 54, 'rgba(20,20,40,0.75)', 'center', 900);
    drawKartShape(g, k, bx, by - podiumH[i] - 4 + Math.sin(G.time * 3.4 + i * 2) * 4, i === 0 ? 172 : 146, G.time, {});
    text(g, medal[i] + ' ' + k.name, bx, by - podiumH[i] + 26, 20, 'rgba(20,20,40,0.85)', 'center', 900);
  }
  // Full classification table (left) + lap times / points.
  panel(g, 30, 132, 302, 44 + sorted.length * 34);
  text(g, G.mode === 'gp' ? 'CLASSIFICATION · GP PTS' : 'CLASSIFICATION', 48, 156, 15, '#ffe45e', 'left', 900);
  sorted.forEach((k, i) => {
    const y = 190 + i * 34;
    if (k.isPlayer) { g.fillStyle = 'rgba(255,207,63,0.3)'; rr(g, 40, y - 15, 282, 30, 9); g.fill(); }
    g.fillStyle = k.def.color; g.beginPath(); g.arc(62, y, 10, 0, 6.29); g.fill();
    text(g, ORDINALS[i] + '  ' + k.name, 82, y, 17, k.isPlayer ? '#ffe45e' : '#ffffff', 'left', k.isPlayer ? 900 : 700);
    const right = G.mode === 'battle' ? k.pops + ' pops'
      : G.mode === 'gp' ? (G.gpPoints[k.idx] || 0) + ' pts'
      : (k.bestLap ? 'best ' + fmtTime(k.bestLap) : fmtTime(k.finishTime || null));
    text(g, right, 318, y, 15, '#aee6ff', 'right', 800);
  });
  // Achievements wall (right): unlocked in gold, locked dimmed.
  panel(g, w - 332, 132, 302, 44 + 8 * 34);
  text(g, 'ACHIEVEMENTS  ' + G.unlocked.size + '/' + ACHIEVEMENTS.length, w - 314, 156, 15, '#ffe45e', 'left', 900);
  ACHIEVEMENTS.forEach((a, i) => {
    const col = i < 8 ? 0 : 1, row = i % 8;
    const x = w - 314 + col * 152, y = 190 + row * 34;
    const got = G.unlocked.has(a.id);
    text(g, got ? '★' : '☆', x + 7, y, 17, got ? '#ffe45e' : 'rgba(255,255,255,0.35)', 'center', 900);
    text(g, a.name, x + 23, y, 13, got ? '#ffffff' : 'rgba(255,255,255,0.45)', 'left', got ? 800 : 600);
  });
  // Item showcase strip along the bottom: all 12 toys on parade.
  panel(g, w / 2 - 430, h - 118, 860, 86, 18);
  text(g, 'THE 12 TOYS', w / 2, h - 98, 14, '#ffe45e', 'center', 900);
  ITEMS.forEach((it, i) => {
    const x = w / 2 - 396 + i * 72;
    g.fillStyle = it.color; g.globalAlpha = 0.32; rr(g, x - 30, h - 86, 60, 48, 12); g.fill(); g.globalAlpha = 1;
    text(g, it.icon, x, h - 66, 27, '#ffffff', 'center');
    text(g, it.name.split(' ').slice(-1)[0], x, h - 44, 11, '#ffffff', 'center', 700);
  });
  const nextLabel = G.mode === 'gp' && G.gpRace < 2 ? '▶ NEXT GP RACE (Enter)' : '▶ BACK TO MENU (Enter)';
  g.fillStyle = '#e8452c'; rr(g, w / 2 - 190, 478, 380, 56, 28); g.fill();
  g.strokeStyle = '#ffffff'; g.lineWidth = 3.5; g.stroke();
  text(g, nextLabel, w / 2, 506, 23, '#ffffff', 'center', 900);
  G.menuHits.push({ x: w / 2 - 190, y: 478, w: 380, h: 56, action: 'next', value: 0 });
  void shade; void star;
}
