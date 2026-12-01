export default {
  id: 'helium',
  name: 'Voz de Hélio',
  category: 'audio',
  icon: '🎈',
  description: 'Voz fininha e engraçada de balão de hélio, com brilho e chiado de desenho.',
  params: [
    { key: 'amount', label: 'Fininho', min: 0, max: 1, step: 0.01, default: 0.6 },
    { key: 'squeak', label: 'Chiado', min: 0, max: 1, step: 0.01, default: 0.25 },
    { key: 'output', label: 'Saída', min: 0, max: 1.5, step: 0.01, default: 0.8 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const high = ctx.createBiquadFilter();
      const peak = ctx.createBiquadFilter();
      const shaper = ctx.createWaveShaper();
      const curve = new Float32Array(1024);
      for (let i = 0; i < curve.length; i++) {
        const x = (i * 2) / curve.length - 1;
        curve[i] = Math.tanh(x * 2.5) * 0.7;
      }
      high.type = 'highpass';
      high.frequency.value = 500 + Number(p.amount) * 900;
      peak.type = 'peaking';
      peak.frequency.value = 2400 + Number(p.amount) * 1800;
      peak.gain.value = 6 + Number(p.squeak) * 8;
      peak.Q.value = 1.2;
      shaper.curve = curve;
      output.gain.value = Number(p.output);
      input.connect(high).connect(peak).connect(shaper).connect(output);
      return {
        input, output,
        update(np) {
          high.frequency.setTargetAtTime(500 + Number(np.amount) * 900, ctx.currentTime, 0.05);
          peak.frequency.setTargetAtTime(2400 + Number(np.amount) * 1800, ctx.currentTime, 0.05);
          peak.gain.setTargetAtTime(6 + Number(np.squeak) * 8, ctx.currentTime, 0.05);
          output.gain.setTargetAtTime(Number(np.output), ctx.currentTime, 0.05);
        },
      };
    },
  },
};
