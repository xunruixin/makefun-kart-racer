// Rival drivers: each personality steers for the racing line, drifts (or not),
// spends items, makes mistakes, and gets a whisper of rubber-banding.
import { clamp } from './data.js';
import { segAt } from './track.js';
import { KART_MAX_SPEED } from './kart.js';

export function setupAi(kart, difficulty, rng) {
  const d = kart.def;
  kart.ai = {
    topFactor: difficulty.aiSpeed * d.skill * (0.97 + rng() * 0.05),
    mistakeRate: difficulty.aiMistake * (1.4 - d.skill),
    laneBias: (rng() - 0.5) * 0.7,
    itemTimer: 2 + rng() * 5,
    mistakeT: 0, wobblePhase: rng() * 6.28,
    wantItem: false,
  };
  return kart.ai;
}

export function aiInput(kart, dt, track, karts, rng, playerDist) {
  const ai = kart.ai, d = kart.def;
  const input = { steer: 0, throttle: true, brake: false, drift: false, nitro: false };
  ai.wantItem = false;
  if (kart.finished) { input.throttle = false; return input; }

  // Look ahead: aim for the inside of the next bend, drift-lovers hug it harder.
  const ahead = segAt(track, kart.dist + 2600);
  const aheadFar = segAt(track, kart.dist + 5200);
  const curve = ahead.curve * 0.65 + aheadFar.curve * 0.35;
  let targetX = clamp(-curve * 0.16 * (0.6 + d.driftLove * 0.7) + ai.laneBias, -0.82, 0.82);

  // Dodge soap traps and slower karts; aggressive drivers aim AT rivals instead.
  for (const other of karts) {
    if (other === kart) continue;
    const gap = other.dist - kart.dist;
    if (gap > 300 && gap < 2400 && Math.abs(other.x - kart.x) < 0.42) {
      if (d.aggression > 0.75 && kart.starT <= 0 && gap < 1100) targetX = other.x; // shoulder barge
      else targetX = clamp(other.x + (kart.x >= other.x ? 0.75 : -0.75), -0.9, 0.9);
    }
  }
  const segHere = segAt(track, kart.dist + 900);
  for (const trap of segHere.traps) {
    if (Math.abs(trap.offset - kart.x) < 0.4 && d.skill > 0.93) {
      targetX = clamp(trap.offset + (kart.x >= trap.offset ? 0.8 : -0.8), -0.9, 0.9);
    }
  }
  // Chase item boxes when empty-handed (hoarders most of all).
  if (kart.items.length === 0) {
    for (let s = 0; s < 14; s++) {
      const seg = track.segs[(segHere.index + s) % track.n];
      const box = seg.boxes.find(b => b.taken <= 0);
      if (box && rng() < 0.25 + d.itemLove * 0.7) { targetX = box.offset; break; }
    }
  }

  const err = targetX - kart.x;
  input.steer = clamp(err * 2.4, -1, 1);
  // Drift through real bends if the personality loves it.
  if (Math.abs(curve) > 2.1 && kart.speed > KART_MAX_SPEED * 0.55 && rng() < d.driftLove) {
    input.drift = Math.abs(err) > 0.12 || kart.drifting;
    if (kart.drifting && kart.driftCharge > 1.7) input.drift = false; // cash the purple
  }
  // Brake (a little) for hairpins when not drifting; steady drivers brake earlier.
  if (Math.abs(curve) > 4.2 && !kart.drifting && kart.speed > KART_MAX_SPEED * (0.72 + d.skill * 0.14)) {
    input.throttle = false; input.brake = d.style === 'steady';
  }
  // Occasional mistake: a wobble, a lift, a trip off-road.
  ai.mistakeT -= dt;
  if (ai.mistakeT <= 0 && rng() < ai.mistakeRate * dt * 8) ai.mistakeT = 0.7 + rng() * 0.8;
  if (ai.mistakeT > 0) {
    input.steer = clamp(input.steer + Math.sin(kart.wobble * 3 + ai.wobblePhase) * 0.9, -1, 1);
    if (rng() < 0.4) input.throttle = false;
  }
  // Gentle rubber-banding keeps the pack honest without obvious cheating.
  const gapToPlayer = playerDist - kart.dist;
  ai.topFactor += clamp((gapToPlayer / 60000) * 0.02, -0.012, 0.012) * dt * 0.2;
  ai.topFactor = clamp(ai.topFactor, 0.78, 1.08);
  // Spend nitro on straights when trailing.
  if (kart.nitro > 55 && Math.abs(curve) < 1 && gapToPlayer > 2500) input.nitro = true;
  // Item use: hoarders wait for a crowd, others fire sooner.
  ai.itemTimer -= dt;
  if (kart.items.length > 0 && ai.itemTimer <= 0) {
    ai.wantItem = true;
    ai.itemTimer = (d.style === 'item-hoarder' ? 5 : 2.6) + rng() * 4 - d.itemLove * 1.4;
  }
  if (kart.inkT > 0) input.steer = clamp(input.steer + Math.sin(kart.wobble * 5) * 0.7, -1, 1);
  return input;
}
