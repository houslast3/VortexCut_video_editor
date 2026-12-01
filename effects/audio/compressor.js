export default {
  id: 'compressor',
  name: 'Compressor / Limiter',
  category: 'audio',
  icon: '🗜️',
  description: 'Controla dinâmica e evita estouro.',
  params: [
    { key: 'threshold', label: 'Threshold (dB)', min: -60, max: 0, step: 1, default: -24 },
    { key: 'ratio', label: 'Ratio', min: 1, max: 20, step: 0.5, default: 4 },
    { key: 'attack', label: 'Attack (s)', min: 0.001, max: 0.5, step: 0.001, default: 0.01 },
    { key: 'release', label: 'Release (s)', min: 0.02, max: 2, step: 0.01, default: 0.25 },
    { key: 'output', label: 'Saída', min: 0, max: 2, step: 0.01, default: 1 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = Number(p.threshold);
      comp.ratio.value = Number(p.ratio);
      comp.attack.value = Number(p.attack);
      comp.release.value = Number(p.release);
      output.gain.value = Number(p.output);
      input.connect(comp).connect(output);
      return {
        input, output,
        update(np) {
          comp.threshold.setTargetAtTime(Number(np.threshold), ctx.currentTime, 0.03);
          comp.ratio.setTargetAtTime(Number(np.ratio), ctx.currentTime, 0.03);
          comp.attack.setTargetAtTime(Number(np.attack), ctx.currentTime, 0.03);
          comp.release.setTargetAtTime(Number(np.release), ctx.currentTime, 0.03);
          output.gain.setTargetAtTime(Number(np.output), ctx.currentTime, 0.03);
        },
      };
    },
  },
};
