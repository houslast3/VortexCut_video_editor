function curve(drive) {
  const n = 2048;
  const c = new Float32Array(n);
  const k = Number(drive) * 60 + 1;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    c[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return c;
}

export default {
  id: 'monster',
  name: 'Voz de Monstro',
  category: 'audio',
  icon: '👹',
  description: 'Voz grave, rouca e assustadora de monstro, com eco e distorção.',
  params: [
    { key: 'depth', label: 'Grossura', min: 0, max: 1, step: 0.01, default: 0.7 },
    { key: 'growl', label: 'Rosnado', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'echo', label: 'Eco', min: 0, max: 1, step: 0.01, default: 0.3 },
    { key: 'output', label: 'Saída', min: 0, max: 1.5, step: 0.01, default: 0.85 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const low = ctx.createBiquadFilter();
      const shaper = ctx.createWaveShaper();
      const delay = ctx.createDelay(0.5);
      const fb = ctx.createGain();
      const wet = ctx.createGain();
      low.type = 'lowpass';
      low.frequency.value = 400 + (1 - Number(p.depth)) * 2200;
      shaper.curve = curve(p.growl);
      shaper.oversample = '2x';
      delay.delayTime.value = 0.09;
      fb.gain.value = 0.25;
      wet.gain.value = Number(p.echo) * 0.6;
      output.gain.value = Number(p.output);
      input.connect(low).connect(shaper);
      shaper.connect(output);
      shaper.connect(delay).connect(wet).connect(output);
      delay.connect(fb).connect(delay);
      return {
        input, output,
        update(np) {
          low.frequency.setTargetAtTime(400 + (1 - Number(np.depth)) * 2200, ctx.currentTime, 0.05);
          shaper.curve = curve(np.growl);
          wet.gain.setTargetAtTime(Number(np.echo) * 0.6, ctx.currentTime, 0.05);
          output.gain.setTargetAtTime(Number(np.output), ctx.currentTime, 0.05);
        },
      };
    },
  },
};
