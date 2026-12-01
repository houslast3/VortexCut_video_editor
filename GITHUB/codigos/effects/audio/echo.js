export default {
  id: 'echo',
  name: 'Eco / Delay',
  category: 'audio',
  icon: '🔁',
  description: 'Ecos com feedback e filtro.',
  params: [
    { key: 'time', label: 'Tempo (s)', min: 0.03, max: 1.5, step: 0.01, default: 0.28 },
    { key: 'feedback', label: 'Feedback', min: 0, max: 0.92, step: 0.01, default: 0.42 },
    { key: 'mix', label: 'Mistura', min: 0, max: 1, step: 0.01, default: 0.4 },
    { key: 'tone', label: 'Tonalidade', min: 400, max: 16000, step: 100, default: 6000 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const delay = ctx.createDelay(2);
      const fb = ctx.createGain();
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      delay.delayTime.value = Number(p.time);
      fb.gain.value = Number(p.feedback);
      tone.frequency.value = Number(p.tone);
      dry.gain.value = 1 - Number(p.mix) * 0.5;
      wet.gain.value = Number(p.mix);
      input.connect(dry).connect(output);
      input.connect(delay);
      delay.connect(tone).connect(fb).connect(delay);
      delay.connect(wet).connect(output);
      return {
        input, output,
        update(np) {
          delay.delayTime.setTargetAtTime(Number(np.time), ctx.currentTime, 0.02);
          fb.gain.setTargetAtTime(Number(np.feedback), ctx.currentTime, 0.02);
          wet.gain.setTargetAtTime(Number(np.mix), ctx.currentTime, 0.02);
          tone.frequency.setTargetAtTime(Number(np.tone), ctx.currentTime, 0.02);
        },
        dispose() { try { delay.disconnect(); } catch (e) {} },
      };
    },
  },
};
