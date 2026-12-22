// Track geometry: expands a track definition into projected road segments,
// places item boxes / coins / ramps / scenery, and builds the minimap outline.
import { makeRng, clamp } from './data.js';

export const SEG_LEN = 200;          // world units per segment
export const ROAD_W = 2100;          // half-width of the road in world units
export const CAM_H = 1150;           // camera height above the road
export const CAM_DEPTH = 0.84;       // camera focal depth
export const DRAW_DIST = 110;        // segments drawn ahead
export const PLAYER_Z = CAM_H * CAM_DEPTH;

export function buildTrack(def, seed) {
  const rng = makeRng(seed || 7);
  const segs = [];
  let y = 0;
  for (const [count, curve, hill, surface] of def.sections) {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 1 : i / (count - 1);
      const ease = t * t * (3 - 2 * t);
      segs.push({
        index: segs.length, curve: curve * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.5),
        y1: y + hill * ease, y2: 0, surface, sprites: [], boxes: [], coins: [], traps: [],
        p1: { world: { y: 0, z: 0 }, camera: {}, screen: {} },
        p2: { world: { y: 0, z: 0 }, camera: {}, screen: {} },
        fog: 0, clip: 0, looped: false,
      });
    }
    y += hill;
  }
  // Close the loop smoothly: bleed the leftover height back to zero.
  const n = segs.length;
  for (let i = 0; i < n; i++) segs[i].y1 -= y * (i / n);
  for (let i = 0; i < n; i++) {
    const s = segs[i], next = segs[(i + 1) % n];
    s.y2 = next.y1;
    s.p1.world = { y: s.y1, z: i * SEG_LEN };
    s.p2.world = { y: s.y2, z: (i + 1) * SEG_LEN };
    s.alt = Math.floor(i / 3) % 2 === 0;
  }
  const trackLen = n * SEG_LEN;

  // Scenery: alternating roadside props, denser on straights.
  for (let i = 4; i < n; i += 2) {
    if (rng() < 0.72) {
      const side = i % 4 === 0 ? -1 : 1;
      segs[i].sprites.push({ kind: rng() < 0.62 ? def.decor : def.decorAlt, offset: side * (1.7 + rng() * 2.6), scale: 0.8 + rng() * 0.7, seed: rng() });
    }
    if (rng() < 0.3) segs[i].sprites.push({ kind: def.decor, offset: (i % 4 === 0 ? 1 : -1) * (3.4 + rng() * 3), scale: 1 + rng(), seed: rng() });
  }
  // Start / finish gantry and checkpoint arches at each quarter.
  segs[2].sprites.push({ kind: 'gantry', offset: 0, scale: 1, seed: 0.5 });
  for (const q of [0.25, 0.5, 0.75]) {
    const idx = Math.floor(q * n) % n;
    segs[idx].sprites.push({ kind: 'arch', offset: 0, scale: 1, seed: q });
  }
  // Item boxes: a row of four across the road.
  for (const f of def.itemRows) {
    const idx = Math.floor(f * n) % n;
    for (const off of [-0.66, -0.22, 0.22, 0.66]) segs[idx].boxes.push({ offset: off, taken: 0 });
  }
  // Coin trails: gentle arcs the racing line sweeps through.
  for (const f of def.coinRows) {
    const base = Math.floor(f * n);
    const centre = (rng() - 0.5) * 0.9;
    for (let k = 0; k < 6; k++) {
      const idx = (base + k * 2) % n;
      segs[idx].coins.push({ offset: clamp(centre + Math.sin(k / 5 * Math.PI) * 0.45 - 0.22, -0.85, 0.85), taken: 0 });
    }
  }
  // Jump ramps.
  const rampSegs = new Set();
  for (const f of def.ramps) {
    const idx = Math.floor(f * n) % n;
    rampSegs.add(idx); rampSegs.add((idx + 1) % n);
    segs[idx].ramp = true;
  }
  return { def, segs, n, trackLen, rampSegs, outline: buildOutline(segs) };
}

// Minimap outline: a closed loop whose radius swells and pinches with the
// track's bend pattern, so each circuit has its own recognisable silhouette.
function buildOutline(segs) {
  const pts = [];
  const step = 4;
  // Smooth the curve signal so the outline wobbles like the real circuit.
  const smooth = segs.map((s, i) => {
    let sum = 0;
    for (let k = -12; k <= 12; k += 4) sum += segs[(i + k + segs.length) % segs.length].curve;
    return sum / 7;
  });
  for (let i = 0; i < segs.length; i += step) {
    const theta = (i / segs.length) * Math.PI * 2;
    const r = 1 + smooth[i] * 0.055 + Math.sin(theta * 3 + 1.2) * 0.13;
    pts.push({ x: Math.sin(theta) * r, y: -Math.cos(theta) * r * 0.82, seg: i });
  }
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const p of pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  return { pts, minX, maxX, minY, maxY };
}

export function segAt(track, z) {
  const n = track.n;
  const idx = ((Math.floor(z / SEG_LEN) % n) + n) % n;
  return track.segs[idx];
}
export function wrapZ(track, z) {
  const L = track.trackLen;
  return ((z % L) + L) % L;
}
// Signed shortest distance from a to b along the loop (positive = b ahead).
export function loopDelta(track, a, b) {
  const L = track.trackLen;
  let d = wrapZ(track, b) - wrapZ(track, a);
  if (d > L / 2) d -= L;
  if (d < -L / 2) d += L;
  return d;
}
export function projectPoint(p, camX, camY, camZ, w, h) {
  p.camera.x = (p.world.x || 0) - camX;
  p.camera.y = p.world.y - camY;
  p.camera.z = p.world.z - camZ;
  const scale = CAM_DEPTH / Math.max(1, p.camera.z);
  p.screen.scale = scale;
  p.screen.x = Math.round(w / 2 + scale * p.camera.x * w / 2);
  p.screen.y = Math.round(h / 2 - scale * p.camera.y * h / 2);
  p.screen.w = Math.round(scale * ROAD_W * w / 2);
}
