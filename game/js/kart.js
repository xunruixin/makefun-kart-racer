// Kart physics: acceleration, steering, drifting with charge boosts, nitro,
// surface grip (sand / oil / ice), jumps, spins and status-effect timers.
import { clamp } from './data.js';
import { segAt, SEG_LEN } from './track.js';

export const KART_MAX_SPEED = 2750;       // world units per second
export const KART_ACCEL = 1500;
export const KART_BRAKE = 2800;
export const KART_COAST = 420;
export const OFFROAD_MAX = 950;

export function makeKart(def, idx, isPlayer) {
  return {
    idx, def, isPlayer, name: def.name,
    x: 0, dist: 0, speed: 0, steerVis: 0, heading: 0,
    driftDir: 0, driftCharge: 0, drifting: false,
    boostT: 0, boostPow: 1, nitro: 35, nitroOn: false,
    spinT: 0, shield: false, starT: 0, giantT: 0, shrinkT: 0, inkT: 0, magnetT: 0,
    airY: 0, airVy: 0, airborne: false, tricked: false,
    coins: 0, items: [], rank: idx + 1, lap: 1, finished: false, finishTime: 0,
    balloons: 3, pops: 0, surface: 'road', offroad: false, events: [],
    lapStart: 0, lastLap: 0, bestLap: 0, checkpoint: 0, splitT: 0,
    wobble: idx * 1.7, smokeT: 0, ai: null, ghost: false,
    stats: { driftBoosts: 0, purple: 0, itemHits: 0, spins: 0, tricks: 0, offroadLap: false, worstRank: 1 },
  };
}

export function kartTopSpeed(k) {
  let top = KART_MAX_SPEED * (k.isPlayer ? 1 : (k.ai ? k.ai.topFactor : 0.95));
  top += Math.min(10, k.coins) * 14;                    // coins raise top speed a little
  if (k.boostT > 0) top *= k.boostPow;
  if (k.nitroOn) top *= 1.32;
  if (k.starT > 0) top *= 1.22;
  if (k.giantT > 0) top *= 1.1;
  if (k.shrinkT > 0) top *= 0.72;
  if (k.offroad && !k.airborne) top = Math.min(top, OFFROAD_MAX);
  if (k.surface === 'sand' && Math.abs(k.x) < 1 && !k.airborne) top = Math.min(top, 1650);
  return top;
}

export function stepKart(k, input, dt, track) {
  k.events.length = 0;
  // Status timers.
  for (const key of ['boostT', 'starT', 'giantT', 'shrinkT', 'inkT', 'magnetT']) {
    if (k[key] > 0) k[key] = Math.max(0, k[key] - dt);
  }
  const seg = segAt(track, k.dist + 400);
  k.surface = seg.surface;
  k.offroad = Math.abs(k.x) > 1.02;
  if (k.offroad) k.stats.offroadLap = true;
  const speedRatio = clamp(k.speed / KART_MAX_SPEED, 0, 1.4);
  const icy = (k.surface === 'ice' || k.surface === 'oil') && Math.abs(k.x) < 1.1;
  const grip = icy ? 0.42 : 1;

  if (k.spinT > 0) {
    k.spinT -= dt;
    k.speed = Math.max(0, k.speed - 2400 * dt);
    k.heading += dt * 14;
    k.drifting = false; k.driftCharge = 0;
  } else {
    k.heading *= Math.pow(0.001, dt);
    const top = kartTopSpeed(k);
    if (input.throttle) k.speed += KART_ACCEL * (k.boostT > 0 || k.nitroOn ? 1.7 : 1) * dt;
    else if (input.brake) k.speed -= KART_BRAKE * dt;
    else k.speed -= KART_COAST * dt;
    if (k.offroad && !k.airborne && k.speed > OFFROAD_MAX) k.speed -= 1900 * dt;
    if (k.surface === 'sand' && Math.abs(k.x) < 1 && k.speed > 1650) k.speed -= 1500 * dt;
    k.speed = clamp(k.speed, 0, Math.max(top, k.speed - 900 * dt));

    // Steering: sharper at mid speed, lazier flat-out, slippery on ice/oil.
    const steerPower = (1.55 + speedRatio * 1.5) * grip * (k.shrinkT > 0 ? 1.25 : 1);
    const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && k.speed > KART_MAX_SPEED * 0.42 && !k.airborne;
    if (wantDrift && !k.drifting) { k.drifting = true; k.driftDir = Math.sign(input.steer); k.driftCharge = 0; }
    if (k.drifting) {
      if (!input.drift || k.speed < KART_MAX_SPEED * 0.3) {
        // Release: blue mini-turbo, purple if fully charged.
        if (k.driftCharge >= 1.6) { applyBoost(k, 1.45, 1.5); k.stats.purple++; k.events.push('driftPurple'); }
        else if (k.driftCharge >= 0.75) { applyBoost(k, 1.3, 0.95); k.events.push('driftBlue'); }
        if (k.driftCharge >= 0.75) { k.stats.driftBoosts++; k.nitro = clamp(k.nitro + 16, 0, 100); }
        k.drifting = false; k.driftCharge = 0;
      } else {
        k.driftCharge += dt * (0.75 + Math.abs(seg.curve) * 0.14);
        k.x += k.driftDir * steerPower * 0.92 * dt;
        k.steerVis = k.driftDir * 1.25;
        k.smokeT -= dt;
        if (k.smokeT <= 0) { k.smokeT = 0.03; k.events.push('smoke'); }
      }
    }
    if (!k.drifting) {
      k.x += input.steer * steerPower * dt * clamp(speedRatio * 1.6, 0.12, 1);
      k.steerVis += ((input.steer * (icy ? 1.3 : 0.85)) - k.steerVis) * Math.min(1, dt * 9);
    }
    // Centrifugal push flings you wide in fast bends.
    k.x -= seg.curve * speedRatio * speedRatio * dt * 0.34 * (k.drifting ? 0.45 : 1) / grip;
    if (icy && Math.abs(input.steer) > 0.6 && k.speed > KART_MAX_SPEED * 0.75 && !k.drifting) {
      k.x += input.steer * dt * 0.55; // tail steps out on ice/oil
    }
    k.x = clamp(k.x, -2.6, 2.6);
    // Nitro burn.
    k.nitroOn = !!(input.nitro && k.nitro > 1 && k.speed > 400);
    if (k.nitroOn) { k.nitro = Math.max(0, k.nitro - 42 * dt); k.events.push('nitroFlame'); }
  }

  // Jump ramps and airtime.
  const here = segAt(track, k.dist);
  if (!k.airborne && here.ramp && k.speed > KART_MAX_SPEED * 0.55 && Math.abs(k.x) < 0.95) {
    k.airborne = true; k.airVy = 1500 + k.speed * 0.22; k.tricked = false; k.events.push('launch');
  }
  if (k.airborne) {
    k.airY += k.airVy * dt; k.airVy -= 5200 * dt;
    if (input.drift && !k.tricked && k.airY > 260) {
      k.tricked = true; k.stats.tricks++; k.events.push('trick');
    }
    if (k.airY <= 0) {
      k.airY = 0; k.airborne = false;
      if (k.tricked) { applyBoost(k, 1.28, 0.8); k.nitro = clamp(k.nitro + 22, 0, 100); k.events.push('trickLand'); }
      else k.events.push('land');
    }
  }
  k.dist += k.speed * dt;
  k.wobble += dt * (2 + speedRatio * 7);
  return k;
}

export function applyBoost(k, pow, dur) {
  if (k.boostPow < pow || k.boostT <= 0) k.boostPow = pow;
  k.boostT = Math.max(k.boostT, dur);
  k.speed = Math.max(k.speed, KART_MAX_SPEED * 0.92);
}
export function spinOut(k, cause) {
  if (k.starT > 0 || k.giantT > 0) return false;
  if (k.shield) { k.shield = false; k.events.push('shieldPop'); return false; }
  if (k.spinT > 0) return false;
  k.spinT = 1.5; k.stats.spins++;
  k.coins = Math.max(0, k.coins - 3);
  k.events.push('spin:' + (cause || 'hit'));
  return true;
}
export { SEG_LEN };
