let curves = new WeakMap();

function crushCurve(ctx, bits) {
  let map = curves.get(ctx);
  if (!map) { map = new Map(); curves.set(ctx, map); }
  const steps = Math.max(2, Math.pow(2, Math.max(1, Math.min(12, Number(bits)))));
  const key = String(steps);
  if (map.has(key)) return map.get(key);
  const n = 4096;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.round(x * steps) / steps;
  }
  map.set(key, c);
  return c;
}

export default {
  id: '8bit',
  name: '8-bit / Retrô',
  category: 'audio',
  icon: '🕹️',
  description: 'Quantização agressiva para som de videogame antigo.',
  params: [
    { key: 'bits', label: 'Bits', min: 2, max: 12, step: 1, default: 4 },
    { key: 'tone', label: 'Brilho', min: 800, max: 16000, step: 100, default: 5200 },
    { key: 'drive', label: 'Ganho', min: 0.5, max: 5, step: 0.05, default: 1.4 },
    { key: 'mix', label: 'Mistura', min: 0, max: 1, step: 0.01, default: 0.85 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const pre = ctx.createGain();
      const shaper = ctx.createWaveShaper();
      const lp = ctx.createBiquadFilter();
      pre.gain.value = Number(p.drive);
      shaper.curve = crushCurve(ctx, p.bits);
      shaper.oversample = 'none';
      lp.type = 'lowpass';
      lp.frequency.value = Number(p.tone);
      input.connect(dry).connect(output);
      input.connect(pre).connect(shaper).connect(lp).connect(wet).connect(output);
      dry.gain.value = 1 - Number(p.mix);
      wet.gain.value = Number(p.mix);
      return {
        input, output,
        update(np) {
          pre.gain.setTargetAtTime(Number(np.drive), ctx.currentTime, 0.03);
          shaper.curve = crushCurve(ctx, np.bits);
          lp.frequency.setTargetAtTime(Number(np.tone), ctx.currentTime, 0.03);
          dry.gain.setTargetAtTime(1 - Number(np.mix), ctx.currentTime, 0.03);
          wet.gain.setTargetAtTime(Number(np.mix), ctx.currentTime, 0.03);
        },
        dispose() {},
      };
    },
  },
};
