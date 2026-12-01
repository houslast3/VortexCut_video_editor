function curve(drive) {
  const n = 2048;
  const c = new Float32Array(n);
  const k = Number(drive) * 100 + 1;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    c[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return c;
}
export default {
  id: 'distortion',
  name: 'Distorção',
  category: 'audio',
  icon: '🎸',
  description: 'Saturação/distorção com drive e tonalidade.',
  params: [
    { key: 'drive', label: 'Drive', min: 0, max: 1, step: 0.01, default: 0.35 },
    { key: 'tone', label: 'Tonalidade', min: 300, max: 16000, step: 100, default: 5000 },
    { key: 'output', label: 'Saída', min: 0, max: 1.5, step: 0.01, default: 0.65 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const shaper = ctx.createWaveShaper();
      const tone = ctx.createBiquadFilter();
      shaper.curve = curve(p.drive);
      shaper.oversample = '4x';
      tone.type = 'lowpass';
      tone.frequency.value = Number(p.tone);
      output.gain.value = Number(p.output);
      input.connect(shaper).connect(tone).connect(output);
      return {
        input, output,
        update(np) {
          shaper.curve = curve(np.drive);
          tone.frequency.setTargetAtTime(Number(np.tone), ctx.currentTime, 0.03);
          output.gain.setTargetAtTime(Number(np.output), ctx.currentTime, 0.03);
        },
      };
    },
  },
};
