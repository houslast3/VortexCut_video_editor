export default {
  id: 'bass-boost',
  name: 'Bass Boost',
  category: 'audio',
  icon: '🔊',
  description: 'Reforça graves com filtro shelf.',
  params: [
    { key: 'gain', label: 'Ganho (dB)', min: 0, max: 24, step: 0.5, default: 8 },
    { key: 'freq', label: 'Frequência', min: 40, max: 400, step: 5, default: 120 },
    { key: 'output', label: 'Saída', min: 0, max: 1.5, step: 0.01, default: 1 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowshelf';
      filter.frequency.value = Number(p.freq);
      filter.gain.value = Number(p.gain);
      output.gain.value = Number(p.output);
      input.connect(filter).connect(output);
      return {
        input, output,
        update(np) {
          filter.frequency.setTargetAtTime(Number(np.freq), ctx.currentTime, 0.03);
          filter.gain.setTargetAtTime(Number(np.gain), ctx.currentTime, 0.03);
          output.gain.setTargetAtTime(Number(np.output), ctx.currentTime, 0.03);
        },
      };
    },
  },
};
