export default {
  id: 'wobble-bass',
  name: 'Wobble Dubstep',
  category: 'audio',
  icon: '🔊',
  description: 'Filtro que abre e fecha no ritmo, dando aquele wobble de dubstep engraçado.',
  params: [
    { key: 'rate', label: 'Velocidade', min: 0.5, max: 16, step: 0.1, default: 4 },
    { key: 'depth', label: 'Profundidade', min: 0, max: 1, step: 0.01, default: 0.9 },
    { key: 'resonance', label: 'Ressonância', min: 1, max: 25, step: 0.5, default: 12 },
    { key: 'output', label: 'Saída', min: 0, max: 1.5, step: 0.01, default: 0.8 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      filter.type = 'lowpass';
      filter.frequency.value = 400;
      filter.Q.value = Number(p.resonance);
      lfo.type = 'sine';
      lfo.frequency.value = Number(p.rate);
      lfoGain.gain.value = 350 * Number(p.depth);
      lfo.connect(lfoGain).connect(filter.frequency);
      output.gain.value = Number(p.output);
      input.connect(filter).connect(output);
      lfo.start();
      return {
        input, output,
        update(np) {
          lfo.frequency.setTargetAtTime(Number(np.rate), ctx.currentTime, 0.05);
          lfoGain.gain.setTargetAtTime(350 * Number(np.depth), ctx.currentTime, 0.05);
          filter.Q.setTargetAtTime(Number(np.resonance), ctx.currentTime, 0.05);
          output.gain.setTargetAtTime(Number(np.output), ctx.currentTime, 0.05);
        },
        dispose() { try { lfo.stop(); } catch (e) { /* noop */ } },
      };
    },
  },
};
