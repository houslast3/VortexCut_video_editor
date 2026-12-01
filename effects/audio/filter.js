export default {
  id: 'filter',
  name: 'Filtro Low/High Pass',
  category: 'audio',
  icon: '🎛️',
  description: 'Filtro passa-baixa ou passa-alta com ressonância.',
  params: [
    { key: 'mode', label: 'Tipo', type: 'select', options: [{ value: 'lowpass', label: 'Passa-baixa' }, { value: 'highpass', label: 'Passa-alta' }, { value: 'bandpass', label: 'Passa-banda' }], default: 'lowpass' },
    { key: 'freq', label: 'Frequência', min: 30, max: 18000, step: 10, default: 1200 },
    { key: 'q', label: 'Ressonância', min: 0.1, max: 20, step: 0.1, default: 1 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = p.mode || 'lowpass';
      filter.frequency.value = Number(p.freq);
      filter.Q.value = Number(p.q);
      input.connect(filter).connect(output);
      return {
        input, output,
        update(np) {
          filter.type = np.mode || 'lowpass';
          filter.frequency.setTargetAtTime(Number(np.freq), ctx.currentTime, 0.03);
          filter.Q.setTargetAtTime(Number(np.q), ctx.currentTime, 0.03);
        },
      };
    },
  },
};
