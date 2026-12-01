export default {
  id: 'boing',
  name: 'Boing (desenho)',
  category: 'audio',
  icon: '🤸',
  description: 'Deixa o som elástico de desenho animado, com mola e ressonância engraçada.',
  params: [
    { key: 'rate', label: 'Velocidade da mola', min: 1, max: 20, step: 0.1, default: 7 },
    { key: 'depth', label: 'Profundidade', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'tone', label: 'Tom', min: 300, max: 6000, step: 50, default: 1800 },
    { key: 'output', label: 'Saída', min: 0, max: 1.5, step: 0.01, default: 0.8 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const delay = ctx.createDelay(0.05);
      const fb = ctx.createGain();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      filter.type = 'bandpass';
      filter.frequency.value = Number(p.tone);
      filter.Q.value = 6;
      delay.delayTime.value = 0.012;
      fb.gain.value = 0.55;
      lfo.frequency.value = Number(p.rate);
      lfoGain.gain.value = 0.006 * Number(p.depth);
      lfo.connect(lfoGain).connect(delay.delayTime);
      output.gain.value = Number(p.output);
      input.connect(filter).connect(delay).connect(output);
      delay.connect(fb).connect(delay);
      lfo.start();
      return {
        input, output,
        update(np) {
          filter.frequency.setTargetAtTime(Number(np.tone), ctx.currentTime, 0.05);
          lfo.frequency.setTargetAtTime(Number(np.rate), ctx.currentTime, 0.05);
          lfoGain.gain.setTargetAtTime(0.006 * Number(np.depth), ctx.currentTime, 0.05);
          fb.gain.setTargetAtTime(0.35 + Number(np.depth) * 0.4, ctx.currentTime, 0.05);
          output.gain.setTargetAtTime(Number(np.output), ctx.currentTime, 0.05);
        },
        dispose() { try { lfo.stop(); } catch (e) { /* noop */ } },
      };
    },
  },
};
