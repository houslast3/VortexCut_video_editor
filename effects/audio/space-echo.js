export default {
  id: 'space-echo',
  name: 'Eco Espacial',
  category: 'audio',
  icon: '🛸',
  description: 'Eco longo com filtro viajando, som de sonho/ficção científica, autopan lento.',
  params: [
    { key: 'time', label: 'Tempo do eco', min: 0.05, max: 0.9, step: 0.01, default: 0.35 },
    { key: 'feedback', label: 'Repetições', min: 0, max: 0.9, step: 0.01, default: 0.55 },
    { key: 'tone', label: 'Tom', min: 300, max: 6000, step: 50, default: 2200 },
    { key: 'pan', label: 'Passeio estéreo', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'output', label: 'Saída', min: 0, max: 1.5, step: 0.01, default: 0.8 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const delay = ctx.createDelay(1.2);
      const fb = ctx.createGain();
      const tone = ctx.createBiquadFilter();
      const wet = ctx.createGain();
      const dry = ctx.createGain();
      delay.delayTime.value = Number(p.time);
      fb.gain.value = Number(p.feedback);
      tone.type = 'lowpass';
      tone.frequency.value = Number(p.tone);
      wet.gain.value = 0.7;
      dry.gain.value = 0.7;
      output.gain.value = Number(p.output);
      input.connect(dry).connect(output);
      input.connect(tone).connect(delay);
      delay.connect(wet).connect(output);
      delay.connect(fb).connect(delay);
      let panner = null;
      let lfo = null;
      let lfoGain = null;
      if (typeof ctx.createStereoPanner === 'function' && Number(p.pan) > 0) {
        panner = ctx.createStereoPanner();
        lfo = ctx.createOscillator();
        lfoGain = ctx.createGain();
        lfo.frequency.value = 0.35;
        lfoGain.gain.value = Number(p.pan);
        lfo.connect(lfoGain).connect(panner.pan);
        const target = wet;
        target.disconnect();
        target.connect(panner).connect(output);
        lfo.start();
      }
      return {
        input, output,
        update(np) {
          delay.delayTime.setTargetAtTime(Number(np.time), ctx.currentTime, 0.05);
          fb.gain.setTargetAtTime(Number(np.feedback), ctx.currentTime, 0.05);
          tone.frequency.setTargetAtTime(Number(np.tone), ctx.currentTime, 0.05);
          output.gain.setTargetAtTime(Number(np.output), ctx.currentTime, 0.05);
          if (lfoGain) lfoGain.gain.setTargetAtTime(Number(np.pan), ctx.currentTime, 0.05);
        },
        dispose() { try { lfo && lfo.stop(); } catch (e) { /* noop */ } },
      };
    },
  },
};
