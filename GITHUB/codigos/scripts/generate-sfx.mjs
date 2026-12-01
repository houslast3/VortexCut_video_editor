import fs from 'fs';
import path from 'path';

const RATE = 44100;
const dir = path.join(process.cwd(), 'assets', 'sfx');
fs.mkdirSync(dir, { recursive: true });

function writeWav(name, duration, gen) {
  const n = Math.floor(RATE * duration);
  const data = new Float32Array(n);
  let seed = 12345;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
  for (let i = 0; i < n; i++) data[i] = Math.max(-1, Math.min(1, gen(i / RATE, i, rand)));
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.round(data[i] * 32000);
    buf.writeInt16LE(v, 44 + i * 4);
    buf.writeInt16LE(Math.round(v * 0.92), 46 + i * 4);
  }
  fs.writeFileSync(path.join(dir, name), buf);
  console.log('wrote', name, (buf.length / 1024).toFixed(0) + 'KB');
}

function noise(rand, lp = 0.25) {
  // simple one-pole lowpass state
  return (t, state) => { state.v += (rand() - state.v) * lp; return state.v; };
}

writeWav('explosion.wav', 1.7, (() => {
  const s = { v: 0 };
  return (t, i, rand) => {
    if (t > 1.7) return 0;
    const env = Math.exp(-t * 2.3) * (1 - Math.exp(-t * 120));
    s.v += (rand() - s.v) * 0.16;
    const boom = Math.sin(2 * Math.PI * (70 * Math.exp(-t * 1.6) + 28) * t) * Math.exp(-t * 2.0);
    const crack = s.v * env * 1.2;
    return (boom * 0.9 + crack * 0.8) * (1 - t / 1.8);
  };
})());

writeWav('boom.wav', 1.2, (() => {
  const s = { v: 0 };
  return (t, i, rand) => {
    const env = Math.exp(-t * 3.1);
    s.v += (rand() - s.v) * 0.05;
    return (Math.sin(2 * Math.PI * (52 + 20 * Math.exp(-t * 4)) * t) * 0.95 + s.v * 0.4) * env;
  };
})());

writeWav('whoosh.wav', 0.85, (() => {
  const s = { v: 0 };
  return (t, i, rand) => {
    const env = Math.sin(Math.PI * Math.min(1, t / 0.85)) ** 2;
    s.v += (rand() - s.v) * (0.05 + 0.3 * Math.sin(Math.PI * t / 0.85));
    return s.v * env * 0.9;
  };
})());

writeWav('riser.wav', 2.0, (() => {
  const s = { v: 0 };
  return (t, i, rand) => {
    const p = t / 2.0;
    const env = p ** 1.6;
    s.v += (rand() - s.v) * (0.02 + 0.25 * p);
    const tone = Math.sin(2 * Math.PI * (180 + 900 * p * p) * t) * 0.35;
    return (s.v * 0.8 + tone) * env;
  };
})());

writeWav('ding.wav', 0.9, (t) => {
  const env = Math.exp(-t * 5.5);
  return (Math.sin(2 * Math.PI * 880 * t) * 0.6 + Math.sin(2 * Math.PI * 1320 * t) * 0.3 + Math.sin(2 * Math.PI * 1760 * t) * 0.15) * env;
});

writeWav('laser.wav', 0.55, (t) => {
  const env = Math.exp(-t * 7);
  const f = 1600 * Math.exp(-t * 5) + 180;
  return Math.sin(2 * Math.PI * f * t) * env * 0.8;
});

writeWav('sparkle.wav', 1.2, (() => {
  let s = 0;
  return (t, i, rand) => {
    const env = Math.exp(-t * 4.5);
    if (i % 900 === 0) s = rand() * 0.8;
    return (Math.sin(2 * Math.PI * 2200 * t) * 0.2 + s * Math.exp(-(i % 900) / 200)) * env;
  };
})());

writeWav('heartbeat.wav', 1.0, (t) => {
  const beat = (tt, f) => Math.sin(2 * Math.PI * f * tt) * Math.exp(-tt * 18);
  let v = 0;
  if (t < 0.2) v += beat(t, 60) * 1.0;
  if (t > 0.3 && t < 0.55) v += beat(t - 0.3, 52) * 0.8;
  return v;
});

writeWav('blackhole.wav', 2.4, (() => {
  const s = { v: 0 };
  return (t, i, rand) => {
    const p = Math.min(1, t / 2.4);
    s.v += (rand() - s.v) * (0.03 + 0.22 * p);
    const env = Math.min(1, t / 0.12) * Math.min(1, (2.4 - t) / 0.5);
    // varredura descendente com ressonância + terremoto grave
    const sweep = Math.sin(2 * Math.PI * (240 * Math.exp(-t * 1.5) + 34) * t) * 0.5;
    const sub = Math.sin(2 * Math.PI * 31 * t) * 0.35 * (0.4 + p);
    const air = s.v * (0.35 + 0.5 * p);
    return (sweep + sub + air) * env * 0.95;
  };
})());

writeWav('melt.wav', 2.4, (() => {
  const s = { v: 0 };
  return (t, i, rand) => {
    const p = Math.min(1, t / 2.4);
    const env = Math.min(1, t / 0.2) * Math.min(1, (2.4 - t) / 0.45);
    // gosma escorrendo: tom que cai e treme
    const f = 180 * Math.exp(-t * 0.9) + 55 + Math.sin(t * 9) * 6;
    const goo = Math.sin(2 * Math.PI * f * t) * 0.6;
    const bubble = Math.sin(2 * Math.PI * (f * 2.7 + Math.sin(t * 5) * 20) * t) * 0.16 * (0.4 + 0.6 * Math.sin(t * 13) ** 2);
    s.v += (rand() - s.v) * 0.06;
    return (goo + bubble + s.v * 0.18) * env * (0.6 + 0.4 * p);
  };
})());

writeWav('punch.wav', 0.85, (() => {
  const s = { v: 0 };
  return (t, i, rand) => {
    if (t > 0.85) return 0;
    s.v += (rand() - s.v) * 0.25;
    const whoosh = s.v * Math.exp(-Math.max(0, t - 0.12) * 9) * Math.min(1, t / 0.12) * 0.9;
    const hit = Math.max(0, t - 0.14);
    const thump = Math.sin(2 * Math.PI * (95 * Math.exp(-hit * 9) + 38) * hit) * Math.exp(-hit * 7) * 1.1;
    const click = hit < 0.02 ? Math.sin(2 * Math.PI * 1800 * hit) * 0.5 * (1 - hit / 0.02) : 0;
    return whoosh + thump + click;
  };
})());

writeWav('distort.wav', 1.9, (() => {
  const s = { v: 0 };
  return (t, i, rand) => {
    if (t > 1.9) return 0;
    const env = Math.min(1, t / 0.05) * Math.min(1, (1.9 - t) / 0.3);
    const p = t / 1.9;
    // tom quadrado bit-crushed que desafina e para (fita sendo comida)
    const f = 320 * (1 - p * 0.75) * (1 + Math.sin(t * 6) * 0.03);
    let sq = Math.sin(2 * Math.PI * f * t) > 0 ? 0.55 : -0.55;
    sq = Math.round(sq * 5) / 5;
    s.v += (rand() - s.v) * 0.4;
    const hiss = Math.round(s.v * 4) / 4 * 0.35;
    const stutter = t > 1.2 ? (Math.floor(t * 22) % 3 === 0 ? 0 : 1) : 1;
    return (sq + hiss) * env * stutter;
  };
})());

writeWav('sad-trombone.wav', 2.8, (t) => {
  const notes = [392, 370, 349, 311];
  const each = 0.66;
  const idx = Math.min(notes.length - 1, Math.floor(t / each));
  const local = t - idx * each;
  const f = notes[idx] * (1 + Math.sin(t * 2 * Math.PI * 5.2) * 0.006);
  const env = Math.min(1, local / 0.06) * Math.exp(-local * 1.1) * Math.min(1, (each - local) / 0.12);
  const bright = idx === notes.length - 1 ? 0.6 : 1;
  const tone = Math.sin(2 * Math.PI * f * t) * 0.55
    + Math.sin(2 * Math.PI * f * 2 * t) * 0.22 * bright
    + Math.sin(2 * Math.PI * f * 3 * t) * 0.12 * bright;
  // "wah" do mute
  const wah = 0.65 + 0.35 * Math.sin(2 * Math.PI * 6.5 * local);
  return tone * env * wah * 0.85;
});

writeWav('fire-crackle.wav', 2.4, (() => {
  const s = { v: 0, pop: 0 };
  return (t, i, rand) => {
    const env = Math.min(1, t / 0.15) * Math.min(1, (2.4 - t) / 0.4);
    s.v += (rand() - s.v) * 0.08;
    if (i % 1800 === 0) s.pop = (0.4 + rand() * 0.6) * 0.8;
    s.pop *= 0.985;
    const crack = s.v * 0.55 + s.pop * rand() * 0.9;
    const rumble = Math.sin(2 * Math.PI * 42 * t) * 0.06;
    return (crack + rumble) * env;
  };
})());
