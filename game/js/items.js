// The 12 pick-up items: rank-weighted item boxes, projectiles, traps and effects.
// Leaders get defensive toys; the back of the pack gets the fireworks.
import { ITEMS, clamp } from './data.js';
import { segAt, loopDelta } from './track.js';
import { applyBoost, spinOut } from './kart.js';

export function itemById(id) { return ITEMS.find(i => i.id === id); }

// Weighted draw: rank 1 favours weak/defensive, rank 8 favours power 4-5.
export function rollItem(rank, fieldSize, rng) {
  const backness = fieldSize <= 1 ? 0.5 : (rank - 1) / (fieldSize - 1); // 0 leader .. 1 last
  let total = 0;
  const weights = ITEMS.map(it => {
    const ideal = (it.power - 1) / 4;                       // power 1..5 -> 0..1
    const w = Math.max(0.12, 1.6 - Math.abs(ideal - backness) * 2.6);
    total += w; return w;
  });
  let roll = rng() * total;
  for (let i = 0; i < ITEMS.length; i++) { roll -= weights[i]; if (roll <= 0) return ITEMS[i].id; }
  return ITEMS[0].id;
}

export function grantItem(kart, rank, fieldSize, rng) {
  if (kart.items.length >= 2) return null;
  const id = rollItem(rank, fieldSize, rng);
  kart.items.push(id);
  return id;
}

function aheadOf(ctx, kart) {
  let best = null, bestGap = 1e12;
  for (const o of ctx.karts) {
    if (o === kart || o.finished) continue;
    const gap = o.dist - kart.dist;
    if (gap > 200 && gap < bestGap) { bestGap = gap; best = o; }
  }
  return best;
}
function hitVictim(ctx, owner, victim, itemId) {
  const before = victim.shield;
  const spun = spinOut(victim, itemId);
  if (spun || (before && !victim.shield)) {
    if (owner && owner !== victim) owner.stats.itemHits++;
    ctx.onHit && ctx.onHit(owner, victim, itemId, spun);
  }
  return spun;
}

export function useItem(ctx, kart) {
  const id = kart.items.shift();
  if (!id) return null;
  const others = ctx.karts.filter(o => o !== kart && !o.finished);
  switch (id) {
    case 'pepper': applyBoost(kart, 1.42, 1.6); kart.events.push('boost'); break;
    case 'soap': {
      const seg = segAt(ctx.track, kart.dist - 500);
      seg.traps.push({ offset: clamp(kart.x, -0.9, 0.9), owner: kart, ttl: 26 });
      break;
    }
    case 'lantern': {
      const target = aheadOf(ctx, kart);
      ctx.projectiles.push({ kind: 'lantern', dist: kart.dist + 700, x: kart.x, speed: kart.speed + 2600, owner: kart, target, ttl: 6 });
      break;
    }
    case 'cracker':
      ctx.projectiles.push({ kind: 'cracker', dist: kart.dist + 700, x: kart.x, speed: kart.speed + 3200, owner: kart, target: null, ttl: 2.6 });
      break;
    case 'shield': kart.shield = true; kart.events.push('shieldUp'); break;
    case 'magnet': kart.magnetT = 6; kart.events.push('magnet'); break;
    case 'giant': kart.giantT = 8; applyBoost(kart, 1.18, 2); kart.events.push('giant'); break;
    case 'shrink':
      for (const o of others) if (o.dist > kart.dist) { o.shrinkT = 6; if (o !== kart) kart.stats.itemHits++; }
      ctx.onEvent && ctx.onEvent('shrink', kart);
      break;
    case 'lightning':
      for (const o of others) { if (o.starT <= 0) { o.shrinkT = Math.max(o.shrinkT, 2.5); hitVictim(ctx, kart, o, id); } }
      ctx.onEvent && ctx.onEvent('lightning', kart);
      break;
    case 'star': kart.starT = 7; applyBoost(kart, 1.3, 2.2); kart.events.push('star'); break;
    case 'spring':
      kart.airborne = true; kart.airVy = 2100; kart.tricked = false; kart.events.push('spring');
      break;
    case 'ink':
      for (const o of others) if (o.dist > kart.dist) { o.inkT = 4.5; kart.stats.itemHits++; }
      ctx.onEvent && ctx.onEvent('ink', kart);
      break;
  }
  ctx.onEvent && ctx.onEvent('use:' + id, kart);
  return id;
}

export function updateItems(ctx, dt) {
  // Projectiles chase / fly and detonate on contact.
  for (let i = ctx.projectiles.length - 1; i >= 0; i--) {
    const p = ctx.projectiles[i];
    p.ttl -= dt;
    if (p.kind === 'lantern' && p.target && !p.target.finished) {
      p.x += clamp(p.target.x - p.x, -dt * 2.6, dt * 2.6);
      p.speed = Math.max(p.speed, p.target.speed + 1500);
    }
    p.dist += p.speed * dt;
    let dead = p.ttl <= 0;
    for (const o of ctx.karts) {
      if (o === p.owner || o.finished || o.airborne) continue;
      if (Math.abs(o.dist - p.dist) < 620 && Math.abs(o.x - p.x) < 0.5) {
        hitVictim(ctx, p.owner, o, p.kind);
        ctx.fx && ctx.fx.push({ kind: 'burst', dist: o.dist, x: o.x, t: 0, color: p.kind === 'lantern' ? '#ffb347' : '#ff2e88' });
        dead = true; break;
      }
    }
    if (dead) ctx.projectiles.splice(i, 1);
  }
  // Soap traps sitting on segments.
  for (const seg of ctx.track.segs) {
    if (!seg.traps.length) continue;
    for (let i = seg.traps.length - 1; i >= 0; i--) {
      const trap = seg.traps[i];
      trap.ttl -= dt;
      if (trap.ttl <= 0) { seg.traps.splice(i, 1); continue; }
      for (const o of ctx.karts) {
        if (o === trap.owner || o.airborne || o.finished) continue;
        const d = Math.abs(loopDelta(ctx.track, o.dist, seg.p1.world.z + 100));
        if (d < 420 && Math.abs(o.x - trap.offset) < 0.42) {
          hitVictim(ctx, trap.owner, o, 'soap');
          ctx.fx && ctx.fx.push({ kind: 'bubbles', dist: o.dist, x: o.x, t: 0, color: '#aee6ff' });
          seg.traps.splice(i, 1);
          break;
        }
      }
    }
  }
  // Item box + coin pickups for every kart.
  for (const kart of ctx.karts) {
    if (kart.finished) continue;
    const seg = segAt(ctx.track, kart.dist);
    for (const box of seg.boxes) {
      if (box.taken > 0) continue;
      if (Math.abs(kart.x - box.offset) < 0.46 && kart.items.length < 2) {
        box.taken = 7;
        const got = grantItem(kart, kart.rank, ctx.karts.length, ctx.rng);
        if (got) { kart.events.push('itemGet:' + got); ctx.onEvent && ctx.onEvent('get:' + got, kart); }
      }
    }
    const magnetR = kart.magnetT > 0 ? 1.6 : 0.42;
    for (const coin of seg.coins) {
      if (coin.taken > 0) continue;
      if (Math.abs(kart.x - coin.offset) < magnetR) {
        coin.taken = 9; kart.coins = Math.min(20, kart.coins + 1);
        kart.nitro = clamp(kart.nitro + 4, 0, 100);
        kart.events.push('coin');
      }
    }
  }
  for (const seg of ctx.track.segs) {
    for (const b of seg.boxes) if (b.taken > 0) b.taken -= dt;
    for (const c of seg.coins) if (c.taken > 0) c.taken -= dt;
  }
}
