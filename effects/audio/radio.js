let curves = new WeakMap();

function radioCurve(ctx, drive) {
  let map = curves.get(ctx);
  if (!map) { map = new Map(); curves.set(ctx, map); }
  const key = String(drive);
  if (map.has(key)) return map.get(key);
  const n = 1024;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(x * Number(drive)) * 0.9;
  }
  map.set(key, c);
  return c;
}

export default {
  id: 'radio',
  name: 'Rádio Antigo',
  category: 'audio',
  icon: '📻',
  description: 'Som de rádio AM: banda estreita, saturação e chiado opcional.',
  params: [
    { key: 'tone', label: 'Frequência', min: 500, max: 5000, step: 10, default: 1800 },
    { key: 'width', label: 'Largura da banda', min: 0.4, max: 3, step: 0.05, default: 1.1 },
    { key: 'drive', label: 'Saturação', min: 1, max: 12, step: 0.1, default: 3.4 },
    { key: 'noise', label: 'Chiado', min: 0, max: 0.4, step: 0.01, default: 0.06 },
    { key: 'mix', label: 'Mistura', min: 0, max: 1, step: 0.01, default: 0.9 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const bp = ctx.createBiquadFilter();
      const hp = ctx.createBiquadFilter();
      const lp = ctx.createBiquadFilter();
      const shaper = ctx.createWaveShaper();
      const noiseGain = ctx.createGain();
      const noiseSrc = ctx.createBufferSource();
      bp.type = 'bandpass';
      hp.type = 'highpass';
      lp.type = 'lowpass';
      shaper.curve = radioCurve(ctx, p.drive);
      shaper.oversample = '2x';
      const freq = Number(p.tone);
      const q = 1.4 / Math.max(0.4, Number(p.width));
      bp.frequency.value = freq;
      bp.Q.value = q;
      hp.frequency.value = Math.max(80, freq * 0.32);
      lp.frequency.value = Math.min(18000, freq * 3.2);
      const len = Math.floor(ctx.sampleRate * 2);
      const nbuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const nd = nbuf.getChannelData(0);
      for (let i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;
      noiseSrc.buffer = nbuf;
      noiseSrc.loop = true;
      noiseGain.gain.value = Number(p.noise) * 0.12;
      input.connect(dry).connect(output);
      input.connect(hp).connect(bp).connect(lp).connect(shaper).connect(wet).connect(output);
      noiseSrc.connect(noiseGain).connect(wet);
      try { noiseSrc.start(); } catch (e) { /* noop */ }
      dry.gain.value = 1 - Number(p.mix);
      wet.gain.value = Number(p.mix);
      return {
        input, output,
        update(np) {
          const f = Number(np.tone);
          bp.frequency.setTargetAtTime(f, ctx.currentTime, 0.05);
          bp.Q.setTargetAtTime(1.4 / Math.max(0.4, Number(np.width)), ctx.currentTime, 0.05);
          hp.frequency.setTargetAtTime(Math.max(80, f * 0.32), ctx.currentTime, 0.05);
          lp.frequency.setTargetAtTime(Math.min(18000, f * 3.2), ctx.currentTime, 0.05);
          shaper.curve = radioCurve(ctx, np.drive);
          noiseGain.gain.setTargetAtTime(Number(np.noise) * 0.12, ctx.currentTime, 0.05);
          dry.gain.setTargetAtTime(1 - Number(np.mix), ctx.currentTime, 0.05);
          wet.gain.setTargetAtTime(Number(np.mix), ctx.currentTime, 0.05);
        },
        dispose() {
          try { noiseSrc.stop(); } catch (e) { /* noop */ }
          try { noiseSrc.disconnect(); } catch (e) { /* noop */ }
        },
      };
    },
  },
};
