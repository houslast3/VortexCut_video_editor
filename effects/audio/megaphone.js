function driveCurve(k) {
  const n = 2048;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    c[i] = Math.tanh(x * k);
  }
  return c;
}

export default {
  id: 'megaphone',
  name: 'Megafone / Policial',
  category: 'audio',
  icon: '📢',
  description: 'Som de megafone de rua: abafado, gritado e com eco curto. Ótimo para avisos engraçados.',
  params: [
    { key: 'gain', label: 'Grito', min: 1, max: 20, step: 0.5, default: 6 },
    { key: 'tone', label: 'Tom', min: 800, max: 6000, step: 50, default: 2600 },
    { key: 'echo', label: 'Eco', min: 0, max: 1, step: 0.01, default: 0.22 },
    { key: 'output', label: 'Saída', min: 0, max: 1.5, step: 0.01, default: 0.75 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const band = ctx.createBiquadFilter();
      const shaper = ctx.createWaveShaper();
      const delay = ctx.createDelay(0.3);
      const fb = ctx.createGain();
      const wet = ctx.createGain();
      band.type = 'bandpass';
      band.frequency.value = Number(p.tone);
      band.Q.value = 1.1;
      shaper.curve = driveCurve(Number(p.gain));
      delay.delayTime.value = 0.06;
      fb.gain.value = 0.3;
      wet.gain.value = Number(p.echo);
      output.gain.value = Number(p.output);
      input.connect(band).connect(shaper);
      shaper.connect(output);
      shaper.connect(delay).connect(wet).connect(output);
      delay.connect(fb).connect(delay);
      return {
        input, output,
        update(np) {
          band.frequency.setTargetAtTime(Number(np.tone), ctx.currentTime, 0.05);
          shaper.curve = driveCurve(Number(np.gain));
          wet.gain.setTargetAtTime(Number(np.echo), ctx.currentTime, 0.05);
          output.gain.setTargetAtTime(Number(np.output), ctx.currentTime, 0.05);
        },
      };
    },
  },
};
