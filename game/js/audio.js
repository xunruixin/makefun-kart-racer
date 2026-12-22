// Synthesised sound: engine hum, drift screech, item jingles and a tiny music loop.
// No audio files — everything is oscillators and filtered noise. M toggles mute.
let actx = null, masterGain = null, engineOsc = null, engineGain = null, driftNode = null;
export let audioMuted = false;
let musicTimer = 0, musicStep = 0;

export function audioInit() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = actx.createGain(); masterGain.gain.value = 0.5; masterGain.connect(actx.destination);
    engineOsc = actx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 60;
    const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
    engineGain = actx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(lp); lp.connect(engineGain); engineGain.connect(masterGain);
    engineOsc.start();
  } catch (e) { actx = null; }
}
export function audioToggleMute() {
  audioMuted = !audioMuted;
  if (masterGain) masterGain.gain.value = audioMuted ? 0 : 0.5;
  return audioMuted;
}
function tone(freq, dur, type, vol, slideTo, delay) {
  if (!actx || audioMuted) return;
  const t0 = actx.currentTime + (delay || 0);
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type || 'square'; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(vol || 0.15, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(masterGain); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noiseBurst(dur, vol, freq) {
  if (!actx || audioMuted) return;
  const len = Math.floor(actx.sampleRate * dur);
  const buf = actx.createBuffer(1, len, actx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = actx.createBufferSource(); src.buffer = buf;
  const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 900;
  const g = actx.createGain(); g.gain.value = vol || 0.2;
  src.connect(f); f.connect(g); g.connect(masterGain); src.start();
}
export const sfx = {
  countBeep(final) { tone(final ? 880 : 440, final ? 0.45 : 0.18, 'square', 0.18); },
  coin() { tone(1320, 0.09, 'square', 0.1); tone(1760, 0.16, 'square', 0.1, null, 0.07); },
  itemGet() { [660, 880, 1100].forEach((f, i) => tone(f, 0.12, 'triangle', 0.16, null, i * 0.07)); },
  itemUse() { tone(520, 0.2, 'sawtooth', 0.12, 1040); },
  boost() { noiseBurst(0.5, 0.22, 1400); tone(300, 0.45, 'sawtooth', 0.1, 900); },
  hit() { noiseBurst(0.35, 0.3, 500); tone(160, 0.35, 'square', 0.16, 60); },
  spin() { tone(700, 0.6, 'triangle', 0.16, 140); },
  pop() { tone(900, 0.12, 'square', 0.2, 300); noiseBurst(0.12, 0.2, 2000); },
  spring() { tone(300, 0.35, 'sine', 0.2, 1200); },
  thunder() { noiseBurst(0.7, 0.32, 300); tone(90, 0.7, 'sawtooth', 0.14, 40); },
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.2, null, i * 0.16)); },
  click() { tone(800, 0.06, 'square', 0.08); },
  achievement() { [880, 1174, 1568].forEach((f, i) => tone(f, 0.22, 'sine', 0.16, null, i * 0.09)); },
};
export function audioEngine(speedRatio, drifting, racing) {
  if (!actx || !engineOsc) return;
  const target = racing ? 55 + speedRatio * 165 : 0;
  engineOsc.frequency.setTargetAtTime(Math.max(40, target), actx.currentTime, 0.06);
  engineGain.gain.setTargetAtTime(racing && !audioMuted ? 0.028 + speedRatio * 0.03 : 0, actx.currentTime, 0.1);
  if (drifting && racing && !driftNode && !audioMuted) {
    const len = actx.sampleRate;
    const buf = actx.createBuffer(1, len, actx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    driftNode = actx.createBufferSource(); driftNode.buffer = buf; driftNode.loop = true;
    const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 6;
    const g = actx.createGain(); g.gain.value = 0.035;
    driftNode.connect(f); f.connect(g); g.connect(masterGain); driftNode.start();
    driftNode._g = g;
  } else if ((!drifting || !racing) && driftNode) {
    try { driftNode._g.gain.setTargetAtTime(0, actx.currentTime, 0.05); const n = driftNode; setTimeout(() => { try { n.stop(); } catch (e) {} }, 200); } catch (e) {}
    driftNode = null;
  }
}
// Cheerful 8-bar loop, pentatonic so it never clashes.
const MUSIC_NOTES = [523, 587, 659, 784, 659, 587, 523, 587, 440, 523, 587, 659, 587, 523, 440, 392,
  523, 587, 659, 784, 880, 784, 659, 587, 659, 587, 523, 587, 523, 0, 392, 0];
export function audioMusic(dt, playing) {
  if (!actx || audioMuted || !playing) return;
  musicTimer -= dt;
  if (musicTimer <= 0) {
    musicTimer = 0.21;
    const f = MUSIC_NOTES[musicStep % MUSIC_NOTES.length];
    if (f) tone(f, 0.19, 'triangle', 0.055);
    if (musicStep % 4 === 0) tone(f ? f / 2 : 196, 0.4, 'sine', 0.07);
    musicStep++;
  }
}
