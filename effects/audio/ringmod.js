export default {
  id: 'ringmod',
  name: 'Voz de Robô (Ring Mod)',
  category: 'audio',
  icon: '🤖',
  description: 'Modulação em anel: voz metálica de robô/alien, com frequência ajustável.',
  params: [
    { key: 'freq', label: 'Frequência', min: 20, max: 1200, step: 1, default: 180 },
    { key: 'mix', label: 'Mistura', min: 0, max: 1, step: 0.01, default: 0.7 },
    { key: 'output', label: 'Saída', min: 0, max: 1.5, step: 0.01, default: 0.8 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const ring = ctx.createGain();
      const osc = ctx.createOscillator();
      input.connect(dry).connect(output);
      input.connect(ring).connect(wet).connect(output);
      osc.type = 'sine';
      osc.frequency.value = Number(p.freq);
      osc.connect(ring.gain);
      ring.gain.value = 0;
      dry.gain.value = 1 - Number(p.mix);
      wet.gain.value = Number(p.mix);
      output.gain.value = Number(p.output);
      osc.start();
      return {
        input, output,
        update(np) {
          osc.frequency.setTargetAtTime(Number(np.freq), ctx.currentTime, 0.05);
          dry.gain.setTargetAtTime(1 - Number(np.mix), ctx.currentTime, 0.05);
          wet.gain.setTargetAtTime(Number(np.mix), ctx.currentTime, 0.05);
          output.gain.setTargetAtTime(Number(np.output), ctx.currentTime, 0.05);
        },
        dispose() { try { osc.stop(); } catch (e) { /* noop */ } },
      };
    },
  },
};
