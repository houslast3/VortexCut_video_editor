export default {
  id: 'underwater',
  name: 'Debaixo d’Água',
  category: 'audio',
  icon: '🌊',
  description: 'Abafa os agudos e cria uma modulação lenta e líquida.',
  params: [
    { key: 'cutoff', label: 'Corte', min: 180, max: 3000, step: 10, default: 620 },
    { key: 'resonance', label: 'Ressonância', min: 0.2, max: 12, step: 0.1, default: 3.5 },
    { key: 'wobble', label: 'Ondulação', min: 0, max: 8, step: 0.05, default: 2.2 },
    { key: 'mix', label: 'Mistura', min: 0, max: 1, step: 0.01, default: 1 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lp.type = 'lowpass';
      lp.frequency.value = Number(p.cutoff);
      lp.Q.value = Number(p.resonance);
      lfo.type = 'sine';
      lfo.frequency.value = Math.max(0.05, Number(p.wobble));
      lfoGain.gain.value = Math.max(20, Number(p.cutoff) * 0.45);
      lfo.connect(lfoGain).connect(lp.frequency);
      input.connect(dry).connect(output);
      input.connect(lp).connect(wet).connect(output);
      dry.gain.value = 1 - Number(p.mix);
      wet.gain.value = Number(p.mix);
      try { lfo.start(); } catch (e) { /* noop */ }
      return {
        input, output,
        update(np) {
          lp.frequency.setTargetAtTime(Number(np.cutoff), ctx.currentTime, 0.05);
          lp.Q.setTargetAtTime(Number(np.resonance), ctx.currentTime, 0.05);
          lfo.frequency.setTargetAtTime(Math.max(0.05, Number(np.wobble)), ctx.currentTime, 0.05);
          lfoGain.gain.setTargetAtTime(Math.max(20, Number(np.cutoff) * 0.45), ctx.currentTime, 0.05);
          dry.gain.setTargetAtTime(1 - Number(np.mix), ctx.currentTime, 0.05);
          wet.gain.setTargetAtTime(Number(np.mix), ctx.currentTime, 0.05);
        },
        dispose() { try { lfo.stop(); lfo.disconnect(); } catch (e) { /* noop */ } },
      };
    },
  },
};
