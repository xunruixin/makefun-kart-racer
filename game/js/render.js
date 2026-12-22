// Pseudo-3D chase-camera renderer: projected road segments, layered parallax
// scenery, roadside props, item boxes, coins and chunky cartoon karts.
import { clamp, lerp } from './data.js';
import { SEG_LEN, ROAD_W, CAM_H, CAM_DEPTH, DRAW_DIST, PLAYER_Z, segAt, wrapZ, loopDelta, projectPoint } from './track.js';

export function rr(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function poly(g, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  g.fillStyle = color; g.beginPath();
  g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x3, y3); g.lineTo(x4, y4); g.closePath(); g.fill();
}

export function drawSky(g, G, w, h) {
  const def = G.track.def;
  const grad = g.createLinearGradient(0, 0, 0, h * 0.62);
  grad.addColorStop(0, def.sky[0]); grad.addColorStop(0.45, def.sky[1]);
  grad.addColorStop(0.78, def.sky[2]); grad.addColorStop(1, def.sky[3]);
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  const horizon = h * 0.565;
  // Sun / moon disc drifting with steering parallax.
  const sunX = w * 0.72 - G.skyOffset * 26, sunY = h * (def.id === 'neon-market' ? 0.2 : 0.34);
  const glow = g.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  glow.addColorStop(0, def.sun); glow.addColorStop(0.25, def.sky[3] + 'aa'); glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = glow; g.fillRect(sunX - 200, sunY - 200, 400, 400);
  g.fillStyle = def.sun; g.beginPath(); g.arc(sunX, sunY, def.id === 'frostpeak-pass' ? 34 : 52, 0, 6.29); g.fill();
  if (def.id === 'neon-market') { // stars + crescent bite
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 90; i++) {
      const sx = ((i * 173.3 - G.skyOffset * 8) % w + w) % w, sy = (i * 97.7) % (h * 0.42);
      g.fillRect(sx, sy, i % 5 === 0 ? 3 : 2, i % 5 === 0 ? 3 : 2);
    }
    g.fillStyle = def.sky[1]; g.beginPath(); g.arc(sunX + 26, sunY - 14, 44, 0, 6.29); g.fill();
  }
  // Far silhouette layer (mountains / rooftops), slow parallax.
  silhouette(g, w, horizon, G.skyOffset * 14, def.far, def.id === 'neon-market' ? 'city' : 'peaks', 150);
  silhouette(g, w, horizon + 6, G.skyOffset * 34, def.mid, def.id === 'neon-market' ? 'city' : 'hills', 92);
  if (def.id === 'sunset-pier') { // glittering sea band
    g.fillStyle = def.water; g.fillRect(0, horizon - 4, w, 26);
    g.fillStyle = 'rgba(255,217,122,0.75)';
    for (let i = 0; i < 46; i++) {
      const sx = ((i * 211.7 - G.skyOffset * 40) % w + w) % w;
      g.fillRect(sx, horizon + (i % 4) * 6, 22 + (i % 3) * 14, 2.5);
    }
  }
  // Ground base under the road strips.
  g.fillStyle = def.groundA; g.fillRect(0, horizon, w, h - horizon);
}
function silhouette(g, w, baseY, offset, color, kind, amp) {
  g.fillStyle = color; g.beginPath(); g.moveTo(0, baseY);
  const step = 64;
  for (let x = -step; x <= w + step; x += step) {
    const i = Math.floor((x + offset) / step);
    const hgt = kind === 'city'
      ? amp * (0.45 + 0.55 * Math.abs(Math.sin(i * 2.39)))
      : amp * (0.35 + 0.65 * Math.abs(Math.sin(i * 1.71) * Math.cos(i * 0.53)));
    if (kind === 'city') { g.lineTo(x, baseY - hgt); g.lineTo(x + step * 0.82, baseY - hgt); g.lineTo(x + step * 0.82, baseY); }
    else g.lineTo(x + step / 2, baseY - hgt), g.lineTo(x + step, baseY - amp * 0.22);
  }
  g.lineTo(w, baseY); g.closePath(); g.fill();
  if (kind === 'city') { // lit windows
    g.fillStyle = 'rgba(255,228,94,0.8)';
    for (let i = 0; i < 70; i++) {
      const wx = ((i * 149.3 - offset) % w + w) % w, wy = baseY - 12 - (i * 61.7) % (amp * 0.8);
      g.fillRect(wx, wy, 4, 5);
    }
  }
}

function drawSegment(g, def, w, seg) {
  const p1 = seg.p1.screen, p2 = seg.p2.screen;
  const alt = seg.alt;
  g.fillStyle = alt ? def.groundA : def.groundB;
  g.fillRect(0, p2.y, w, p1.y - p2.y);
  const r1 = p1.w * 0.14, r2 = p2.w * 0.14;
  poly(g, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, alt ? def.rumbleA : def.rumbleB);
  poly(g, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, alt ? def.rumbleA : def.rumbleB);
  poly(g, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, alt ? def.roadA : def.roadB);
  // Hazard surface tint across the drivable width.
  if (seg.surface === 'sand') poly(g, p1.x - p1.w * 0.92, p1.y, p1.x + p1.w * 0.92, p1.y, p2.x + p2.w * 0.92, p2.y, p2.x - p2.w * 0.92, p2.y, 'rgba(240,199,120,0.55)');
  if (seg.surface === 'oil') poly(g, p1.x - p1.w * 0.8, p1.y, p1.x + p1.w * 0.8, p1.y, p2.x + p2.w * 0.8, p2.y, p2.x - p2.w * 0.8, p2.y, 'rgba(18,16,48,0.62)');
  if (seg.surface === 'ice') poly(g, p1.x - p1.w * 0.94, p1.y, p1.x + p1.w * 0.94, p1.y, p2.x + p2.w * 0.94, p2.y, p2.x - p2.w * 0.94, p2.y, 'rgba(190,230,250,0.5)');
  if (seg.surface === 'planks') {
    g.strokeStyle = 'rgba(90,55,25,0.55)'; g.lineWidth = Math.max(1, p1.w * 0.012);
    g.beginPath(); g.moveTo(p1.x - p1.w, p1.y); g.lineTo(p1.x + p1.w, p1.y); g.stroke();
  }
  if (seg.ramp) { // chevron jump ramp
    poly(g, p1.x - p1.w * 0.7, p1.y, p1.x + p1.w * 0.7, p1.y, p2.x + p2.w * 0.7, p2.y, p2.x - p2.w * 0.7, p2.y, '#ffb347');
    poly(g, p1.x - p1.w * 0.4, p1.y, p1.x, p1.y - (p1.y - p2.y), p1.x + p1.w * 0.4, p1.y, p1.x, p1.y, '#e8452c');
  }
  if (alt) { // lane dashes
    for (const laneX of [-0.34, 0.34]) {
      const lw1 = p1.w * 0.022, lw2 = p2.w * 0.022;
      poly(g, p1.x + p1.w * laneX - lw1, p1.y, p1.x + p1.w * laneX + lw1, p1.y,
        p2.x + p2.w * laneX + lw2, p2.y, p2.x + p2.w * laneX - lw2, p2.y, def.lane);
    }
  }
  if (seg.index < 3) { // chequered start / finish line
    const cols = 10;
    for (let c = 0; c < cols; c++) {
      const t0 = -1 + (c / cols) * 2, t1 = -1 + ((c + 1) / cols) * 2;
      poly(g, p1.x + p1.w * t0, p1.y, p1.x + p1.w * t1, p1.y, p2.x + p2.w * t1, p2.y, p2.x + p2.w * t0, p2.y,
        (c + seg.index) % 2 ? '#14141c' : '#ffffff');
    }
  }
  if (seg.fog > 0.02) {
    g.fillStyle = 'rgba(255,214,170,' + (seg.fog * 0.5).toFixed(3) + ')';
    g.fillRect(0, p2.y, w, p1.y - p2.y);
  }
}

// --- Roadside props -------------------------------------------------------
function drawProp(g, kind, x, y, s, seed, def, time) {
  g.save(); g.translate(x, y);
  if (kind === 'palm') {
    g.strokeStyle = '#7a4a26'; g.lineWidth = s * 0.07; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * 0.12, -s * 0.6, s * 0.3, -s * 1.05); g.stroke();
    g.strokeStyle = '#2e9e5b'; g.lineWidth = s * 0.055;
    for (let i = 0; i < 6; i++) {
      const a = -0.4 - i * 0.5 + Math.sin(time * 1.4 + seed * 9 + i) * 0.05;
      g.beginPath(); g.moveTo(s * 0.3, -s * 1.05);
      g.quadraticCurveTo(s * 0.3 + Math.cos(a) * s * 0.5, -s * 1.05 + Math.sin(a) * s * 0.42 - s * 0.16,
        s * 0.3 + Math.cos(a) * s * 0.78, -s * 1.05 + Math.sin(a) * s * 0.5 + s * 0.2); g.stroke();
    }
    g.fillStyle = '#8a5a2b'; g.beginPath(); g.arc(s * 0.26, -s * 0.98, s * 0.07, 0, 6.29); g.arc(s * 0.36, -s * 0.96, s * 0.06, 0, 6.29); g.fill();
  } else if (kind === 'umbrella') {
    g.strokeStyle = '#fff3e0'; g.lineWidth = s * 0.035;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(s * 0.08, -s * 0.72); g.stroke();
    const cols = ['#ff5fa2', '#fff3e0', '#22e6d8', '#fff3e0'];
    for (let i = 0; i < 4; i++) {
      g.fillStyle = cols[i]; g.beginPath(); g.moveTo(s * 0.08, -s * 0.98);
      g.arc(s * 0.08, -s * 0.72, s * 0.52, Math.PI + i * Math.PI / 4, Math.PI + (i + 1) * Math.PI / 4); g.closePath(); g.fill();
    }
  } else if (kind === 'lantern') {
    g.strokeStyle = '#2a2140'; g.lineWidth = s * 0.05;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -s * 1.25); g.lineTo(s * 0.34, -s * 1.25); g.stroke();
    const cols = ['#ff2e88', '#ffb347', '#22e6d8', '#ffe45e'];
    const c = cols[Math.floor(seed * 4) % 4];
    const flick = 0.85 + Math.sin(time * 6 + seed * 40) * 0.15;
    const gl = g.createRadialGradient(s * 0.34, -s * 1.02, 2, s * 0.34, -s * 1.02, s * 0.5);
    gl.addColorStop(0, c); gl.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.55 * flick; g.fillStyle = gl; g.fillRect(s * 0.34 - s * 0.5, -s * 1.52, s, s); g.globalAlpha = 1;
    g.fillStyle = c; g.beginPath(); g.ellipse(s * 0.34, -s * 1.02, s * 0.17, s * 0.22, 0, 0, 6.29); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = s * 0.015;
    for (const t of [-0.6, 0, 0.6]) { g.beginPath(); g.ellipse(s * 0.34, -s * 1.02, s * 0.17 * Math.abs(Math.cos(t)), s * 0.22, 0, 0, 6.29); g.stroke(); }
    g.fillStyle = '#ffe45e'; g.fillRect(s * 0.3, -s * 0.8, s * 0.08, s * 0.16);
  } else if (kind === 'stall') {
    g.fillStyle = '#4a2d5e'; g.fillRect(-s * 0.5, -s * 0.55, s, s * 0.55);
    const cols = ['#ff2e88', '#ffe45e'];
    for (let i = 0; i < 5; i++) { g.fillStyle = cols[i % 2]; g.beginPath(); g.moveTo(-s * 0.62 + i * s * 0.25, -s * 0.55); g.lineTo(-s * 0.5 + i * s * 0.25, -s * 0.95); g.lineTo(-s * 0.25 + i * s * 0.25, -s * 0.95); g.lineTo(-s * 0.37 + i * s * 0.25, -s * 0.55); g.fill(); }
    g.fillStyle = '#ffb347';
    for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(-s * 0.36 + i * s * 0.24, -s * 0.34, s * 0.09, 0, 6.29); g.fill(); }
  } else if (kind === 'pine') {
    g.fillStyle = '#5e3d22'; g.fillRect(-s * 0.05, -s * 0.24, s * 0.1, s * 0.24);
    for (let i = 0; i < 3; i++) {
      const wy = -s * (0.2 + i * 0.34), ww = s * (0.52 - i * 0.13);
      g.fillStyle = i % 2 ? '#1e6b4a' : '#247a54';
      g.beginPath(); g.moveTo(-ww, wy); g.lineTo(ww, wy); g.lineTo(0, wy - s * 0.52); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.beginPath(); g.moveTo(-ww * 0.55, wy - s * 0.2); g.lineTo(ww * 0.55, wy - s * 0.2); g.lineTo(0, wy - s * 0.52); g.closePath(); g.fill();
    }
  } else if (kind === 'snowman') {
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(0, -s * 0.26, s * 0.3, 0, 6.29); g.fill();
    g.beginPath(); g.arc(0, -s * 0.72, s * 0.21, 0, 6.29); g.fill();
    g.fillStyle = '#ff8a3c'; g.beginPath(); g.moveTo(0, -s * 0.72); g.lineTo(s * 0.3, -s * 0.66); g.lineTo(0, -s * 0.62); g.fill();
    g.fillStyle = '#14141c'; g.beginPath(); g.arc(-s * 0.07, -s * 0.78, s * 0.025, 0, 6.29); g.arc(s * 0.07, -s * 0.78, s * 0.025, 0, 6.29); g.fill();
    g.fillStyle = '#d93a2b'; g.fillRect(-s * 0.2, -s * 0.56, s * 0.4, s * 0.09);
  }
  g.restore();
}
function drawArch(g, x, y, roadW, s, def, finish, time) {
  const postW = Math.max(4, roadW * 0.07), topY = y - roadW * 0.92;
  g.fillStyle = finish ? '#14141c' : def.mid;
  g.fillRect(x - roadW - postW, topY, postW, y - topY);
  g.fillRect(x + roadW, topY, postW, y - topY);
  g.fillStyle = finish ? '#ffffff' : def.rumbleA;
  rr(g, x - roadW - postW, topY - roadW * 0.13, roadW * 2 + postW * 2, roadW * 0.16, roadW * 0.04); g.fill();
  if (finish) {
    const cols = 16, bw = (roadW * 2 + postW * 2) / cols;
    for (let i = 0; i < cols; i++) for (let r2 = 0; r2 < 2; r2++) {
      if ((i + r2) % 2) { g.fillStyle = '#14141c'; g.fillRect(x - roadW - postW + i * bw, topY - roadW * 0.13 + r2 * roadW * 0.08, bw, roadW * 0.08); }
    }
    g.fillStyle = '#e8452c'; g.font = '900 ' + Math.max(10, roadW * 0.17) + 'px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(2, roadW * 0.03);
    g.strokeText('FINISH', x, topY + roadW * 0.16); g.fillText('FINISH', x, topY + roadW * 0.16);
  } else {
    // Bunting flags under checkpoint arches.
    const cols = ['#ff5fa2', '#ffe45e', '#22e6d8', '#7ee08a', '#ffb347'];
    for (let i = 0; i < 12; i++) {
      const fx = x - roadW + (i / 11) * roadW * 2;
      const fy = topY + roadW * 0.05 + Math.sin(i / 11 * Math.PI) * roadW * 0.07 + Math.sin(time * 3 + i) * roadW * 0.008;
      g.fillStyle = cols[i % cols.length];
      g.beginPath(); g.moveTo(fx - roadW * 0.05, fy); g.lineTo(fx + roadW * 0.05, fy); g.lineTo(fx, fy + roadW * 0.11); g.closePath(); g.fill();
    }
  }
}

// --- Kart sprite ----------------------------------------------------------
export function drawKartShape(g, kart, x, y, wdt, time, opts) {
  opts = opts || {};
  const hgt = wdt * 0.78;
  const scaleF = (kart.giantT > 0 ? 1.45 : kart.shrinkT > 0 ? 0.62 : 1);
  wdt *= scaleF;
  g.save(); g.translate(x, y);
  // Shadow.
  g.fillStyle = 'rgba(0,0,0,0.32)';
  g.beginPath(); g.ellipse(0, 0, wdt * 0.52, wdt * 0.1, 0, 0, 6.29); g.fill();
  g.translate(0, -(opts.airPx || 0));
  g.rotate((opts.tilt || 0) + (kart.spinT > 0 ? Math.sin(kart.heading) * 0.5 : 0));
  const bounce = Math.abs(Math.sin(kart.wobble)) * wdt * 0.012 * clamp(kart.speed / 2000, 0, 1);
  g.translate(0, -bounce);
  const c = kart.def.color, suit = kart.def.suit;
  // Rear wheels.
  for (const side of [-1, 1]) {
    g.fillStyle = '#191922'; rr(g, side * wdt * 0.5 - wdt * 0.11, -wdt * 0.3, wdt * 0.22, wdt * 0.3, wdt * 0.07); g.fill();
    g.fillStyle = '#3c3c4a'; g.beginPath(); g.arc(side * wdt * 0.5, -wdt * 0.15, wdt * 0.062, 0, 6.29); g.fill();
    g.fillStyle = '#cfd4e0'; g.beginPath(); g.arc(side * wdt * 0.5, -wdt * 0.15, wdt * 0.03, 0, 6.29); g.fill();
    // Front wheels peeking out.
    g.fillStyle = '#191922'; rr(g, side * wdt * 0.44 - wdt * 0.075, -wdt * 0.44, wdt * 0.15, wdt * 0.2, wdt * 0.05); g.fill();
  }
  // Body shell with a glossy gradient.
  const bodyGrad = g.createLinearGradient(0, -hgt, 0, 0);
  bodyGrad.addColorStop(0, '#ffffff'); bodyGrad.addColorStop(0.18, c); bodyGrad.addColorStop(1, shade(c, -38));
  g.fillStyle = bodyGrad;
  g.beginPath();
  g.moveTo(-wdt * 0.46, -wdt * 0.06);
  g.quadraticCurveTo(-wdt * 0.5, -wdt * 0.42, -wdt * 0.3, -wdt * 0.5);
  g.lineTo(wdt * 0.3, -wdt * 0.5);
  g.quadraticCurveTo(wdt * 0.5, -wdt * 0.42, wdt * 0.46, -wdt * 0.06);
  g.quadraticCurveTo(0, wdt * 0.04, -wdt * 0.46, -wdt * 0.06);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = Math.max(1, wdt * 0.012); g.stroke();
  // Racing stripe + number plate.
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillRect(-wdt * 0.07, -wdt * 0.5, wdt * 0.14, wdt * 0.34);
  g.fillStyle = '#ffffff'; rr(g, -wdt * 0.16, -wdt * 0.3, wdt * 0.32, wdt * 0.2, wdt * 0.04); g.fill();
  g.fillStyle = '#14141c'; g.font = '900 ' + wdt * 0.17 + 'px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(kart.idx + 1), 0, -wdt * 0.19);
  // Spoiler.
  g.fillStyle = shade(c, -55);
  g.fillRect(-wdt * 0.34, -wdt * 0.62, wdt * 0.07, wdt * 0.18);
  g.fillRect(wdt * 0.27, -wdt * 0.62, wdt * 0.07, wdt * 0.18);
  const spGrad = g.createLinearGradient(0, -wdt * 0.74, 0, -wdt * 0.58);
  spGrad.addColorStop(0, shade(c, 30)); spGrad.addColorStop(1, shade(c, -30));
  g.fillStyle = spGrad; rr(g, -wdt * 0.52, -wdt * 0.74, wdt * 1.04, wdt * 0.13, wdt * 0.05); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.75)'; g.font = '800 ' + wdt * 0.075 + 'px system-ui, sans-serif';
  if (wdt > 90) g.fillText('TURBO TUMBLE', 0, -wdt * 0.672);
  // Driver: suit, arms, helmet with stripe.
  g.fillStyle = suit; rr(g, -wdt * 0.21, -wdt * 0.72, wdt * 0.42, wdt * 0.3, wdt * 0.12); g.fill();
  g.strokeStyle = suit; g.lineWidth = wdt * 0.09; g.lineCap = 'round';
  const steerLean = (opts.steer || 0) * wdt * 0.05;
  g.beginPath(); g.moveTo(-wdt * 0.18, -wdt * 0.62); g.lineTo(-wdt * 0.34 + steerLean, -wdt * 0.5); g.stroke();
  g.beginPath(); g.moveTo(wdt * 0.18, -wdt * 0.62); g.lineTo(wdt * 0.34 + steerLean, -wdt * 0.5); g.stroke();
  g.fillStyle = '#f2c79b';
  g.beginPath(); g.arc(-wdt * 0.34 + steerLean, -wdt * 0.5, wdt * 0.05, 0, 6.29); g.fill();
  g.beginPath(); g.arc(wdt * 0.34 + steerLean, -wdt * 0.5, wdt * 0.05, 0, 6.29); g.fill();
  const helmGrad = g.createRadialGradient(-wdt * 0.08, -wdt * 0.98, wdt * 0.04, 0, -wdt * 0.88, wdt * 0.3);
  helmGrad.addColorStop(0, '#ffffff'); helmGrad.addColorStop(0.35, kart.def.helmet); helmGrad.addColorStop(1, shade(kart.def.helmet, -45));
  g.fillStyle = helmGrad; g.beginPath(); g.arc(steerLean * 0.6, -wdt * 0.88, wdt * 0.235, 0, 6.29); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.88)';
  g.beginPath(); g.ellipse(steerLean * 0.6, -wdt * 0.92, wdt * 0.032, wdt * 0.19, 0, 0, 6.29); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.beginPath(); g.ellipse(steerLean * 0.6 - wdt * 0.09, -wdt * 0.98, wdt * 0.05, wdt * 0.09, -0.5, 0, 6.29); g.fill();
  // Exhausts + boost flames.
  for (const side of [-1, 1]) {
    g.fillStyle = '#8a8fa3'; rr(g, side * wdt * 0.3 - wdt * 0.045, -wdt * 0.12, wdt * 0.09, wdt * 0.1, wdt * 0.03); g.fill();
    const flaming = kart.boostT > 0 || kart.nitroOn || kart.starT > 0;
    if (flaming) {
      const fl = wdt * (0.34 + Math.sin(time * 42 + side) * 0.1);
      const purple = kart.boostPow >= 1.42;
      const fg = g.createLinearGradient(0, 0, 0, fl);
      fg.addColorStop(0, '#ffffff'); fg.addColorStop(0.35, purple ? '#c07aff' : '#54c8ff'); fg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = fg;
      g.beginPath(); g.moveTo(side * wdt * 0.3 - wdt * 0.07, -wdt * 0.02);
      g.lineTo(side * wdt * 0.3, fl); g.lineTo(side * wdt * 0.3 + wdt * 0.07, -wdt * 0.02); g.closePath(); g.fill();
    }
  }
  // Battle balloons.
  if (opts.balloons) {
    const bcols = ['#ff2e88', '#22e6d8', '#ffe45e'];
    for (let i = 0; i < kart.balloons; i++) {
      const bx = (i - 1) * wdt * 0.3 + Math.sin(time * 2.4 + i * 2) * wdt * 0.03;
      const by = -wdt * 1.42 - (i === 1 ? wdt * 0.12 : 0);
      g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = Math.max(1, wdt * 0.008);
      g.beginPath(); g.moveTo(0, -wdt * 0.8); g.quadraticCurveTo(bx * 0.6, -wdt * 1.1, bx, by + wdt * 0.16); g.stroke();
      g.fillStyle = bcols[i % 3]; g.beginPath(); g.ellipse(bx, by, wdt * 0.14, wdt * 0.17, 0, 0, 6.29); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(bx - wdt * 0.05, by - wdt * 0.06, wdt * 0.04, wdt * 0.07, -0.5, 0, 6.29); g.fill();
    }
  }
  if (kart.shield) {
    g.strokeStyle = 'rgba(126,224,255,0.9)'; g.lineWidth = Math.max(2, wdt * 0.02);
    g.fillStyle = 'rgba(126,224,255,0.14)';
    g.beginPath(); g.arc(0, -wdt * 0.52, wdt * 0.57, 0, 6.29); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.beginPath(); g.ellipse(-wdt * 0.3, -wdt * 0.85, wdt * 0.12, wdt * 0.06, -0.6, 0, 6.29); g.fill();
  }
  if (kart.starT > 0) {
    g.fillStyle = '#ffe45e';
    for (let i = 0; i < 6; i++) {
      const a = time * 5 + i * 1.05;
      star(g, Math.cos(a) * wdt * 0.62, -wdt * 0.55 + Math.sin(a) * wdt * 0.5, wdt * 0.07);
    }
  }
  if (kart.spinT > 0) { // dizzy stars
    g.fillStyle = '#ffe45e';
    for (let i = 0; i < 3; i++) {
      const a = time * 7 + i * 2.1;
      star(g, Math.cos(a) * wdt * 0.3, -wdt * 1.2 + Math.sin(a) * wdt * 0.07, wdt * 0.06);
    }
  }
  g.restore();
  if (opts.label && wdt > 46) {
    g.font = '700 ' + clamp(wdt * 0.11, 10, 17) + 'px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'bottom';
    g.fillStyle = 'rgba(10,10,24,0.55)';
    const tw = g.measureText(kart.name).width + 14;
    rr(g, x - tw / 2, y - wdt * 1.32 - 22, tw, 20, 9); g.fill();
    g.fillStyle = '#ffffff'; g.fillText(kart.name, x, y - wdt * 1.32 - 4);
  }
}
export function star(g, x, y, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.45 : r;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    i ? g.lineTo(px, py) : g.moveTo(px, py);
  }
  g.closePath(); g.fill();
}
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), gg = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return 'rgb(' + r + ',' + gg + ',' + b + ')';
}

// --- Whole scene ----------------------------------------------------------
export function drawScene(g, G, w, h) {
  const track = G.track, def = track.def, player = G.player;
  drawSky(g, G, w, h);
  const position = wrapZ(track, player.dist);
  const baseSeg = segAt(track, position);
  const basePct = (position % SEG_LEN) / SEG_LEN;
  const playerSeg = segAt(track, position + PLAYER_Z);
  const playerPct = ((position + PLAYER_Z) % SEG_LEN) / SEG_LEN;
  const playerY = lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPct);
  let maxY = h;
  let x = 0, dx = -(baseSeg.curve * basePct);
  const segScreen = new Map();
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = track.segs[(baseSeg.index + n) % track.n];
    seg.looped = seg.index < baseSeg.index;
    seg.fog = Math.pow(n / DRAW_DIST, 2.2);
    seg.clip = maxY;
    const camZ = position - (seg.looped ? track.trackLen : 0);
    projectPoint(seg.p1, player.x * ROAD_W - x, CAM_H + playerY, camZ, w, h);
    projectPoint(seg.p2, player.x * ROAD_W - x - dx, CAM_H + playerY, camZ, w, h);
    x += dx; dx += seg.curve;
    segScreen.set(seg.index, seg);
    if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
    drawSegment(g, def, w, seg);
    maxY = seg.p1.screen.y;
  }
  // Back-to-front: props, pickups, traps, projectiles, rival karts.
  const drawables = [];
  for (let n = DRAW_DIST - 1; n >= 0; n--) {
    const seg = track.segs[(baseSeg.index + n) % track.n];
    const s1 = seg.p1.screen;
    if (seg.p1.camera.z <= CAM_DEPTH) continue;
    for (const sp of seg.sprites) {
      if (sp.kind === 'gantry' || sp.kind === 'arch') {
        drawables.push({ z: n, fn: () => { if (s1.y < seg.clip + 4) drawArch(g, s1.x, s1.y, s1.w, s1.scale, def, sp.kind === 'gantry', G.time); } });
      } else {
        const destX = s1.x + s1.scale * sp.offset * ROAD_W * w / 2;
        const size = s1.scale * 1150 * w / 2 * sp.scale;
        if (size > 6 && destX > -size * 2 && destX < w + size * 2) {
          drawables.push({ z: n, fn: () => drawProp(g, sp.kind, destX, s1.y, size, sp.seed, def, G.time) });
        }
      }
    }
    for (const box of seg.boxes) {
      if (box.taken > 0) continue;
      const destX = s1.x + s1.scale * box.offset * ROAD_W * w / 2;
      const size = s1.scale * 340 * w / 2;
      if (size > 5) drawables.push({ z: n - 0.2, fn: () => drawItemBox(g, destX, s1.y, size, G.time) });
    }
    for (const coin of seg.coins) {
      if (coin.taken > 0) continue;
      const destX = s1.x + s1.scale * coin.offset * ROAD_W * w / 2;
      const size = s1.scale * 190 * w / 2;
      if (size > 4) drawables.push({ z: n - 0.1, fn: () => drawCoin(g, destX, s1.y, size, G.time) });
    }
    for (const trap of seg.traps) {
      const destX = s1.x + s1.scale * trap.offset * ROAD_W * w / 2;
      const size = s1.scale * 380 * w / 2;
      if (size > 5) drawables.push({ z: n - 0.15, fn: () => drawSoap(g, destX, s1.y, size, G.time) });
    }
  }
  // Rival karts (and the ghost) projected onto their segment.
  for (const kart of G.karts) {
    if (kart === player) continue;
    const gap = loopDelta(track, player.dist, kart.dist);
    if (gap < -900 || gap > DRAW_DIST * SEG_LEN * 0.96) continue;
    const seg = segAt(track, kart.dist);
    const scr = segScreen.get(seg.index);
    if (!scr || scr.p1.camera.z <= CAM_DEPTH) continue;
    const pct = (wrapZ(track, kart.dist) % SEG_LEN) / SEG_LEN;
    const sx = lerp(scr.p1.screen.x, scr.p2.screen.x, pct) + lerp(scr.p1.screen.scale, scr.p2.screen.scale, pct) * kart.x * ROAD_W * w / 2;
    const sy = lerp(scr.p1.screen.y, scr.p2.screen.y, pct);
    const kw = lerp(scr.p1.screen.scale, scr.p2.screen.scale, pct) * 1050 * w / 2;
    if (kw < 7 || sy > scr.clip + kw * 0.4) continue;
    const airPx = kart.airY * scr.p1.screen.scale * h * 0.5;
    drawables.push({
      z: gap / SEG_LEN, fn: () => {
        if (kart.ghost) g.globalAlpha = 0.45;
        drawKartShape(g, kart, sx, sy, kw, G.time, { tilt: kart.steerVis * 0.16, steer: kart.steerVis, airPx, label: !kart.ghost, balloons: G.mode === 'battle' });
        g.globalAlpha = 1;
      },
    });
  }
  for (const p of G.projectiles) {
    const gap = loopDelta(track, player.dist, p.dist);
    if (gap < 0 || gap > DRAW_DIST * SEG_LEN * 0.96) continue;
    const seg = segAt(track, p.dist);
    const scr = segScreen.get(seg.index);
    if (!scr) continue;
    const sx = scr.p1.screen.x + scr.p1.screen.scale * p.x * ROAD_W * w / 2;
    const sy = scr.p1.screen.y - scr.p1.screen.scale * h * 260;
    const size = scr.p1.screen.scale * 460 * w / 2;
    if (size > 6) drawables.push({ z: gap / SEG_LEN, fn: () => drawProjectile(g, p, sx, sy, size, G.time) });
  }
  for (const fx of G.fx) {
    if (fx.screen) continue;
    const gap = loopDelta(track, player.dist, fx.dist);
    if (gap < -400 || gap > DRAW_DIST * SEG_LEN * 0.9) continue;
    const seg = segAt(track, fx.dist);
    const scr = segScreen.get(seg.index);
    if (!scr) continue;
    const sx = scr.p1.screen.x + scr.p1.screen.scale * fx.x * ROAD_W * w / 2;
    const sy = scr.p1.screen.y - scr.p1.screen.scale * h * 200;
    const size = scr.p1.screen.scale * (700 + fx.t * 1600) * w / 2;
    drawables.push({ z: gap / SEG_LEN, fn: () => drawBurst(g, fx, sx, sy, size) });
  }
  drawables.sort((a, b) => b.z - a.z);
  for (const d of drawables) d.fn();

  // Player kart, big in the foreground.
  const speedRatio = clamp(player.speed / 2750, 0, 1.4);
  const shake = (player.boostT > 0 || player.nitroOn) ? Math.sin(G.time * 55) * 2.2 : 0;
  const px = w / 2 - player.steerVis * 34 + shake;
  const py = h - 14 + Math.sin(G.time * 2.1) * 2;
  const pw = 305 * (1 + speedRatio * 0.05);
  drawKartShape(g, player, px, py, pw, G.time, {
    tilt: player.steerVis * 0.13 + (player.drifting ? player.driftDir * 0.1 : 0),
    steer: player.steerVis, airPx: player.airY * 0.16, balloons: G.mode === 'battle',
  });
  // Screen-space particles (drift smoke, sparks, confetti).
  for (const p of G.particles) {
    g.globalAlpha = clamp(1 - p.t / p.life, 0, 1) * (p.alpha || 0.8);
    g.fillStyle = p.color;
    g.beginPath(); g.arc(p.x, p.y, p.r * (1 + p.t * 1.6), 0, 6.29); g.fill();
  }
  g.globalAlpha = 1;
  // Speed lines at full boost.
  if (player.boostT > 0 || player.nitroOn || player.starT > 0) {
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 3; g.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.29 + Math.sin(G.time * 3 + i) * 0.1;
      const r0 = 330 + ((G.time * 900 + i * 137) % 220);
      g.beginPath();
      g.moveTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0 * 0.62);
      g.lineTo(w / 2 + Math.cos(a) * (r0 + 90), h / 2 + Math.sin(a) * (r0 + 90) * 0.62);
      g.stroke();
    }
  }
  if (player.inkT > 0) drawInk(g, w, h, player.inkT);
  // Soft vignette.
  const vg = g.createRadialGradient(w / 2, h / 2, h * 0.55, w / 2, h / 2, h * 1.05);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(8,6,24,0.34)');
  g.fillStyle = vg; g.fillRect(0, 0, w, h);
}
function drawItemBox(g, x, y, size, time) {
  const bob = Math.sin(time * 3.2 + x * 0.01) * size * 0.1;
  const cy = y - size * 0.62 + bob;
  const glow = g.createRadialGradient(x, cy, 2, x, cy, size * 0.95);
  glow.addColorStop(0, 'rgba(255,228,94,0.65)'); glow.addColorStop(1, 'rgba(255,228,94,0)');
  g.fillStyle = glow; g.fillRect(x - size, cy - size, size * 2, size * 2);
  g.save(); g.translate(x, cy); g.rotate(Math.sin(time * 2.2 + x * 0.02) * 0.16);
  const grad = g.createLinearGradient(0, -size / 2, 0, size / 2);
  grad.addColorStop(0, '#fff6c9'); grad.addColorStop(0.5, '#ffcf3f'); grad.addColorStop(1, '#e08a1e');
  g.fillStyle = grad; rr(g, -size / 2, -size / 2, size, size, size * 0.18); g.fill();
  g.strokeStyle = '#a85e10'; g.lineWidth = Math.max(1.5, size * 0.045); g.stroke();
  g.fillStyle = '#7a2d12'; g.font = '900 ' + size * 0.72 + 'px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 0, size * 0.04);
  g.restore();
}
function drawCoin(g, x, y, size, time) {
  const squash = Math.abs(Math.cos(time * 4 + x * 0.02));
  const cy = y - size * 0.55 + Math.sin(time * 3 + x * 0.03) * size * 0.08;
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(x, y, size * 0.4, size * 0.1, 0, 0, 6.29); g.fill();
  const grad = g.createRadialGradient(x - size * 0.15, cy - size * 0.15, 2, x, cy, size * 0.55);
  grad.addColorStop(0, '#fff6c9'); grad.addColorStop(0.6, '#ffcf3f'); grad.addColorStop(1, '#d98a1e');
  g.fillStyle = grad; g.beginPath(); g.ellipse(x, cy, Math.max(2, size * 0.42 * squash), size * 0.52, 0, 0, 6.29); g.fill();
  g.strokeStyle = '#a85e10'; g.lineWidth = Math.max(1, size * 0.05); g.stroke();
  if (squash > 0.45) {
    g.fillStyle = '#a85e10'; g.font = '900 ' + size * 0.55 + 'px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('★', x, cy);
  }
}
function drawSoap(g, x, y, size, time) {
  for (let i = 0; i < 6; i++) {
    const bx = x + Math.sin(i * 2.4 + time) * size * 0.3;
    const by = y - size * (0.12 + (i % 3) * 0.16) + Math.sin(time * 2.6 + i * 1.7) * size * 0.05;
    g.fillStyle = 'rgba(174,230,255,0.55)'; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(bx, by, size * (0.16 + (i % 3) * 0.05), 0, 6.29); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.beginPath(); g.arc(bx - size * 0.06, by - size * 0.06, size * 0.04, 0, 6.29); g.fill();
  }
}
function drawProjectile(g, p, x, y, size, time) {
  if (p.kind === 'lantern') {
    const glow = g.createRadialGradient(x, y, 2, x, y, size * 0.9);
    glow.addColorStop(0, 'rgba(255,179,71,0.8)'); glow.addColorStop(1, 'rgba(255,179,71,0)');
    g.fillStyle = glow; g.fillRect(x - size, y - size, size * 2, size * 2);
    g.fillStyle = '#ff8a3c'; g.beginPath(); g.ellipse(x, y, size * 0.3, size * 0.38, Math.sin(time * 9) * 0.2, 0, 6.29); g.fill();
    g.strokeStyle = '#a83c10'; g.lineWidth = Math.max(1.5, size * 0.04);
    for (const t of [-0.6, 0, 0.6]) { g.beginPath(); g.ellipse(x, y, size * 0.3 * Math.abs(Math.cos(t)), size * 0.38, 0, 0, 6.29); g.stroke(); }
    g.fillStyle = '#ffe45e'; g.fillRect(x - size * 0.07, y + size * 0.36, size * 0.14, size * 0.24);
  } else {
    g.save(); g.translate(x, y); g.rotate(time * 11);
    g.fillStyle = '#ff2e88'; rr(g, -size * 0.14, -size * 0.34, size * 0.28, size * 0.68, size * 0.08); g.fill();
    g.fillStyle = '#ffe45e'; g.fillRect(-size * 0.14, -size * 0.1, size * 0.28, size * 0.16);
    g.restore();
    g.fillStyle = '#ffe45e'; star(g, x + Math.sin(time * 20) * size * 0.2, y - size * 0.42, size * 0.16);
  }
}
function drawBurst(g, fx, x, y, size) {
  const a = clamp(1 - fx.t / 0.7, 0, 1);
  g.globalAlpha = a;
  g.fillStyle = fx.color || '#ffb347';
  for (let i = 0; i < 8; i++) {
    const ang = i / 8 * 6.29 + fx.t * 3;
    star(g, x + Math.cos(ang) * size * 0.5, y + Math.sin(ang) * size * 0.5, size * 0.16);
  }
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, size * 0.3, 0, 6.29); g.fill();
  g.globalAlpha = 1;
}
function drawInk(g, w, h, inkT) {
  g.fillStyle = 'rgba(16,14,40,' + clamp(inkT / 4.5, 0, 1) * 0.55 + ')';
  const blobs = [[0.2, 0.3, 190], [0.78, 0.24, 230], [0.55, 0.62, 170], [0.12, 0.78, 150], [0.88, 0.8, 180], [0.4, 0.12, 140]];
  for (const [bx, by, br] of blobs) {
    g.beginPath(); g.arc(w * bx, h * by, br, 0, 6.29); g.fill();
    g.beginPath(); g.arc(w * bx + br * 0.6, h * by + br * 0.4, br * 0.45, 0, 6.29); g.fill();
  }
}
