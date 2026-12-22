// Turbo Tumble GP — static game data: tracks, racers, items, modes, achievements.
// Everything here is original: names, colours and layouts were invented for this game.

export const GAME_TITLE = 'Turbo Tumble GP';
export const GAME_TAGLINE = '3 tracks, 8 racers, 12 items, 4 modes, 15 achievements';

// Track sections: [segments, curve, hill, surface]
// curve: -6..6 (negative bends left). hill: total height change over the section.
// surface: 'road' | 'sand' | 'oil' | 'ice' | 'planks' — hazards really affect grip/speed.
export const TRACKS = [
  {
    id: 'sunset-pier', name: 'Sunset Pier', place: 'Seaside boardwalk at golden hour',
    hazard: 'Sand drifts slow you; pier jump launches you.',
    sky: ['#2b1b4d', '#7a2d63', '#e2603f', '#ffb347'], sun: '#ffd97a', far: '#5b2a5e', mid: '#8a3b5e',
    groundA: '#e8b06a', groundB: '#dfa45c', roadA: '#6b5a72', roadB: '#63536b', rumbleA: '#e8452c', rumbleB: '#fff3e0',
    lane: '#ffe9c4', decor: 'palm', decorAlt: 'umbrella', water: '#2e7fa8',
    sections: [
      [26, 0, 0, 'road'], [22, 2, 6, 'road'], [18, 0, 0, 'sand'], [24, -3, 10, 'road'],
      [16, 0, 26, 'planks'], [10, 0, -30, 'planks'], [24, 4, 0, 'road'], [20, -2, -8, 'sand'],
      [26, 0, 0, 'road'], [22, -4, 14, 'road'], [18, 2, -14, 'road'], [24, 0, 0, 'road'],
      [20, 3, 8, 'sand'], [26, -2, -8, 'road'], [22, 0, 0, 'road'],
    ],
    ramps: [0.30], itemRows: [0.10, 0.26, 0.42, 0.58, 0.72, 0.84], coinRows: [0.16, 0.34, 0.50, 0.66, 0.78, 0.82],
  },
  {
    id: 'neon-market', name: 'Neon Market', place: 'Lantern-lit night bazaar alleys',
    hazard: 'Oil slicks send you sliding in the S-bends.',
    sky: ['#070b26', '#141b4d', '#3a1c5e', '#7a2460'], sun: '#ff5fa2', far: '#10163d', mid: '#1d2350',
    groundA: '#232046', groundB: '#1f1c40', roadA: '#3c3a5e', roadB: '#37355a', rumbleA: '#ff2e88', rumbleB: '#22e6d8',
    lane: '#ffe45e', decor: 'lantern', decorAlt: 'stall', water: '#141b4d',
    sections: [
      [22, 0, 0, 'road'], [18, 4, 4, 'road'], [18, -4, 0, 'oil'], [16, 5, 8, 'road'],
      [16, -5, -8, 'road'], [20, 0, 0, 'oil'], [22, 3, 12, 'road'], [18, -3, -12, 'road'],
      [16, 6, 0, 'road'], [16, -6, 6, 'oil'], [24, 0, -6, 'road'], [20, 2, 10, 'road'],
      [18, -2, -10, 'oil'], [22, 0, 0, 'road'],
    ],
    ramps: [0.62], itemRows: [0.10, 0.24, 0.40, 0.55, 0.70, 0.83], coinRows: [0.16, 0.32, 0.48, 0.64, 0.77, 0.81],
  },
  {
    id: 'frostpeak-pass', name: 'Frostpeak Pass', place: 'Snowy mountain switchbacks',
    hazard: 'Ice cuts your grip; snow banks drag you down.',
    sky: ['#0d2440', '#1d4a73', '#5e93b8', '#cfe8f5'], sun: '#ffffff', far: '#7fa8c9', mid: '#a8c8de',
    groundA: '#eaf4fb', groundB: '#ddecf7', roadA: '#5a6b7d', roadB: '#54657a', rumbleA: '#d93a2b', rumbleB: '#ffffff',
    lane: '#ffffff', decor: 'pine', decorAlt: 'snowman', water: '#9fd0e8',
    sections: [
      [24, 0, 10, 'road'], [20, -4, 22, 'ice'], [18, 4, 18, 'road'], [16, 0, 0, 'ice'],
      [22, 5, -16, 'road'], [18, -5, -20, 'ice'], [20, 0, 26, 'road'], [14, 0, -34, 'ice'],
      [24, -3, 0, 'road'], [20, 3, 14, 'ice'], [18, -2, -14, 'road'], [24, 0, 0, 'road'],
    ],
    ramps: [0.55], itemRows: [0.11, 0.27, 0.43, 0.60, 0.73, 0.84], coinRows: [0.17, 0.35, 0.51, 0.67, 0.79, 0.82],
  },
];

// 8 racers: you plus 7 rivals, each with a driving personality.
export const RACERS = [
  { name: 'You', color: '#ffcf3f', suit: '#e8452c', helmet: '#ffcf3f', style: 'player', skill: 1.0, aggression: 0.5, driftLove: 0.5, itemLove: 0.5 },
  { name: 'Peppa Volt', color: '#ff5fa2', suit: '#7a2460', helmet: '#ff5fa2', style: 'aggressive', skill: 0.97, aggression: 0.95, driftLove: 0.6, itemLove: 0.7 },
  { name: 'Old Bram', color: '#3f9be0', suit: '#1d4a73', helmet: '#eaf4fb', style: 'steady', skill: 0.95, aggression: 0.2, driftLove: 0.3, itemLove: 0.4 },
  { name: 'Miso', color: '#7ee08a', suit: '#1e6b3a', helmet: '#7ee08a', style: 'item-hoarder', skill: 0.93, aggression: 0.5, driftLove: 0.4, itemLove: 1.0 },
  { name: 'Drift King Dex', color: '#b07aff', suit: '#3a1c5e', helmet: '#b07aff', style: 'drifter', skill: 0.98, aggression: 0.6, driftLove: 1.0, itemLove: 0.5 },
  { name: 'Nana Turbo', color: '#ffb347', suit: '#8a4a12', helmet: '#fff3e0', style: 'steady', skill: 0.92, aggression: 0.35, driftLove: 0.5, itemLove: 0.6 },
  { name: 'Captain Kelp', color: '#22e6d8', suit: '#0d5e57', helmet: '#22e6d8', style: 'aggressive', skill: 0.94, aggression: 0.8, driftLove: 0.7, itemLove: 0.8 },
  { name: 'Pudding', color: '#ff8a5c', suit: '#7a2d12', helmet: '#ffe9c4', style: 'wildcard', skill: 0.96, aggression: 0.65, driftLove: 0.8, itemLove: 0.9 },
];

// 12 pick-up items. power: how strong it is (used for rank-weighted item boxes).
export const ITEMS = [
  { id: 'pepper', name: 'Turbo Pepper', icon: '🌶', color: '#e8452c', power: 2, blurb: 'Fiery speed burst' },
  { id: 'soap', name: 'Soap Bubble', icon: '🫧', color: '#aee6ff', power: 2, blurb: 'Drop a slippery trap behind you' },
  { id: 'lantern', name: 'Homing Lantern', icon: '🏮', color: '#ffb347', power: 4, blurb: 'Chases the racer ahead of you' },
  { id: 'cracker', name: 'Firecracker', icon: '🧨', color: '#ff2e88', power: 3, blurb: 'Lob an explosive down the track' },
  { id: 'shield', name: 'Bubble Shield', icon: '🛡', color: '#7ee0ff', power: 2, blurb: 'Blocks one hit' },
  { id: 'magnet', name: 'Coin Magnet', icon: '🧲', color: '#d93a2b', power: 2, blurb: 'Vacuums up nearby coins' },
  { id: 'giant', name: 'Giant Tonic', icon: '🍄', color: '#ff5fa2', power: 4, blurb: 'Grow huge and flatten rivals' },
  { id: 'shrink', name: 'Shrink Ray', icon: '🔫', color: '#b07aff', power: 4, blurb: 'Shrinks everyone ahead of you' },
  { id: 'lightning', name: 'Storm Bell', icon: '⚡', color: '#ffe45e', power: 5, blurb: 'Lightning slows the whole field' },
  { id: 'star', name: 'Comet Star', icon: '⭐', color: '#ffcf3f', power: 5, blurb: 'Invincible comet speed' },
  { id: 'spring', name: 'Spring Boots', icon: '🌀', color: '#7ee08a', power: 2, blurb: 'Bounce high, land boosting' },
  { id: 'ink', name: 'Ink Squid', icon: '🦑', color: '#3a3a5e', power: 3, blurb: 'Splatters ink over rivals ahead' },
];

export const MODES = [
  { id: 'gp', name: 'Grand Prix', blurb: 'All 3 tracks back to back. Points decide the champion.' },
  { id: 'single', name: 'Single Race', blurb: 'Pick a track, laps and difficulty. Just one glorious race.' },
  { id: 'trial', name: 'Time Trial', blurb: 'No rivals, no items. Chase your ghost and the split times.' },
  { id: 'battle', name: 'Battle Arena', blurb: '90 seconds, 3 balloons each. Pop rivals with items to score.' },
];

export const DIFFICULTIES = [
  { id: 'cruise', name: 'Cruise', aiSpeed: 0.86, aiMistake: 0.05 },
  { id: 'race', name: 'Race', aiSpeed: 0.95, aiMistake: 0.025 },
  { id: 'madness', name: 'Madness', aiSpeed: 1.03, aiMistake: 0.01 },
];

export const ACHIEVEMENTS = [
  { id: 'first-win', name: 'First Trophy', blurb: 'Win any race' },
  { id: 'podium', name: 'Podium Regular', blurb: 'Finish in the top 3' },
  { id: 'comeback', name: 'Last to First', blurb: 'Win after being 8th at some point' },
  { id: 'drift-pro', name: 'Drift Royalty', blurb: 'Land 10 drift boosts in one race' },
  { id: 'purple', name: 'Purple Haze', blurb: 'Release a full-charge purple drift boost' },
  { id: 'item-sniper', name: 'Item Sniper', blurb: 'Hit 5 rivals with items in one race' },
  { id: 'coin-baron', name: 'Coin Baron', blurb: 'Hold 10 coins at once' },
  { id: 'untouchable', name: 'Untouchable', blurb: 'Finish a race without spinning out' },
  { id: 'photo', name: 'Photo Finish', blurb: 'Win by less than half a second' },
  { id: 'gp-champ', name: 'Grand Champion', blurb: 'Win the Grand Prix' },
  { id: 'battle-ace', name: 'Balloon Ace', blurb: 'Pop 5 balloons in one Battle' },
  { id: 'ghost-buster', name: 'Ghost Buster', blurb: 'Beat your Time Trial ghost lap' },
  { id: 'airtime', name: 'Frequent Flyer', blurb: 'Land 3 air tricks in one race' },
  { id: 'clean-lap', name: 'Clean Lap', blurb: 'A lap with no off-road driving' },
  { id: 'hat-trick', name: 'Hat Trick', blurb: 'Win on all 3 tracks' },
];

export const POINTS_TABLE = [15, 12, 10, 8, 6, 4, 2, 1];
export const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

// Deterministic seeded RNG so screenshots and tests are reproducible.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
export function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function fmtTime(sec) {
  if (!isFinite(sec) || sec == null) return '--:--.-';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}
