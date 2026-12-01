function crushCurve(bits) {
  const n = 4096;
  const c = new Float32Array(n);
  const steps = Math.pow(2, Math.max(2, Math.round(bits)));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    c[i] = Math.round(x * steps) / steps;
  }
  return c;
}

export default {
  id: 'bitcrush',
  name: 'Bitcrush 8-bit',
  category: 'audio',
  icon: '🎮',
  description: 'Abaixa a resolução do áudio para som de videogame velho, com chiado digital.',
  params: [
    { key: 'bits', label: 'Bits', min: 2, max: 12, step: 0.5, default: 3 },
    { key: 'tone', label: 'Tonalidade', min: 500, max: 12000, step: 100, default: 5000 },
    { key: 'output', label: 'Saída', min: 0, max: 1.5, step: 0.01, default: 0.75 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const shaper = ctx.createWaveShaper();
      const tone = ctx.createBiquadFilter();
      shaper.curve = crushCurve(p.bits);
      tone.type = 'lowpass';
      tone.frequency.value = Number(p.tone);
      output.gain.value = Number(p.output);
      input.connect(shaper).connect(tone).connect(output);
      return {
        input, output,
        update(np) {
          shaper.curve = crushCurve(np.bits);
          tone.frequency.setTargetAtTime(Number(np.tone), ctx.currentTime, 0.05);
          output.gain.setTargetAtTime(Number(np.output), ctx.currentTime, 0.05);
        },
      };
    },
  },
};
