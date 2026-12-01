export default {
  id: 'tremolo',
  name: 'Tremolo',
  category: 'audio',
  icon: '〰️',
  description: 'Modulação de volume periódica.',
  params: [
    { key: 'rate', label: 'Velocidade (Hz)', min: 0.1, max: 20, step: 0.1, default: 5 },
    { key: 'depth', label: 'Profundidade', min: 0, max: 1, step: 0.01, default: 0.6 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();
      lfo.frequency.value = Number(p.rate);
      lfoGain.gain.value = Number(p.depth) * 0.5;
      gain.gain.value = 1 - Number(p.depth) * 0.5;
      lfo.connect(lfoGain).connect(gain.gain);
      lfo.start();
      input.connect(gain).connect(output);
      return {
        input, output,
        update(np) {
          lfo.frequency.setTargetAtTime(Number(np.rate), ctx.currentTime, 0.03);
          lfoGain.gain.setTargetAtTime(Number(np.depth) * 0.5, ctx.currentTime, 0.03);
          gain.gain.setTargetAtTime(1 - Number(np.depth) * 0.5, ctx.currentTime, 0.03);
        },
        dispose() { try { lfo.stop(); } catch (e) {} },
      };
    },
  },
};
