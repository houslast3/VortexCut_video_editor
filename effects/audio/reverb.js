let cache = new WeakMap();
function impulse(ctx, decay, seconds) {
  let byDecay = cache.get(ctx);
  if (!byDecay) { byDecay = new Map(); cache.set(ctx, byDecay); }
  const key = `${decay}|${seconds}`;
  if (byDecay.has(key)) return byDecay.get(key);
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
  }
  byDecay.set(key, buf);
  return buf;
}
export default {
  id: 'reverb',
  name: 'Reverb',
  category: 'audio',
  icon: '🏛️',
  description: 'Reverberação com tamanho e mistura ajustáveis.',
  params: [
    { key: 'mix', label: 'Mistura', min: 0, max: 1, step: 0.01, default: 0.35 },
    { key: 'decay', label: 'Decaimento', min: 0.5, max: 6, step: 0.1, default: 2.2 },
    { key: 'seconds', label: 'Duração', min: 0.5, max: 6, step: 0.1, default: 2.5 },
    { key: 'tone', label: 'Tonalidade', min: 400, max: 16000, step: 100, default: 8000 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const conv = ctx.createConvolver();
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      conv.buffer = impulse(ctx, Number(p.decay), Number(p.seconds));
      dry.gain.value = 1 - Number(p.mix) * 0.65;
      wet.gain.value = Number(p.mix);
      tone.frequency.value = Number(p.tone);
      input.connect(dry).connect(output);
      input.connect(conv).connect(tone).connect(wet).connect(output);
      return {
        input, output,
        update(np) {
          dry.gain.setTargetAtTime(1 - Number(np.mix) * 0.65, ctx.currentTime, 0.03);
          wet.gain.setTargetAtTime(Number(np.mix), ctx.currentTime, 0.03);
          tone.frequency.setTargetAtTime(Number(np.tone), ctx.currentTime, 0.03);
        },
        dispose() { try { conv.disconnect(); } catch (e) {} },
      };
    },
  },
};
