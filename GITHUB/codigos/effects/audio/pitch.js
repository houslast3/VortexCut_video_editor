const WORKLET = `
class VcutPitch extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'ratio', defaultValue: 1, minValue: 0.25, maxValue: 4, automationRate: 'k-rate' }];
  }
  constructor() {
    super();
    this.rate = sampleRate;
    this.size = Math.ceil(this.rate * 1.2);
    this.buf = new Float32Array(this.size);
    this.write = 0;
    this.offset1 = 0;
    this.grain = Math.floor(this.rate * 0.09);
  }
  process(inputs, outputs, params) {
    const input = inputs[0];
    const output = outputs[0];
    if (!output || !output.length) return true;
    const ratio = params.ratio[0] || 1;
    const ch = input && input.length ? input[0] : null;
    const n = output[0].length;
    for (let i = 0; i < n; i++) {
      const s = ch ? ch[i] : 0;
      this.buf[this.write] = s;
      this.offset1 = (this.offset1 + ratio) % this.grain;
      const off2 = (this.offset1 + this.grain / 2) % this.grain;
      const read1 = (this.write - this.grain + Math.floor(this.offset1) + this.size) % this.size;
      const read2 = (this.write - this.grain + Math.floor(off2) + this.size) % this.size;
      const w1 = Math.sin(Math.PI * (this.offset1 / this.grain));
      const w2 = Math.sin(Math.PI * (off2 / this.grain));
      const sum = w1 + w2 || 1;
      const v = (this.buf[read1] * w1 + this.buf[read2] * w2) / sum;
      for (let c = 0; c < output.length; c++) output[c][i] = v;
      this.write = (this.write + 1) % this.size;
    }
    return true;
  }
}
registerProcessor('vcut-pitch', VcutPitch);
`;
let moduleLoaded = new WeakSet();
export default {
  id: 'pitch',
  name: 'Pitch Shift',
  category: 'audio',
  icon: '🎚️',
  description: 'Sobe ou desce o tom sem mudar a duração (worklet granular).',
  params: [
    { key: 'semitones', label: 'Semitons', min: -24, max: 24, step: 1, default: -5 },
    { key: 'mix', label: 'Mistura', min: 0, max: 1, step: 0.01, default: 1 },
  ],
  audio: {
    async create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      dry.gain.value = 1 - Number(p.mix);
      wet.gain.value = Number(p.mix);
      input.connect(dry).connect(output);
      try {
        if (!moduleLoaded.has(ctx)) {
          const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
          await ctx.audioWorklet.addModule(url);
          URL.revokeObjectURL(url);
          moduleLoaded.add(ctx);
        }
        const node = new AudioWorkletNode(ctx, 'vcut-pitch');
        const ratio = Math.pow(2, Number(p.semitones) / 12);
        node.parameters.get('ratio').value = ratio;
        input.connect(node).connect(wet).connect(output);
        return {
          input, output,
          update(np) {
            node.parameters.get('ratio').setTargetAtTime(Math.pow(2, Number(np.semitones) / 12), ctx.currentTime, 0.03);
            wet.gain.setTargetAtTime(Number(np.mix), ctx.currentTime, 0.03);
            dry.gain.setTargetAtTime(1 - Number(np.mix), ctx.currentTime, 0.03);
          },
          dispose() { try { node.disconnect(); } catch (e) {} },
        };
      } catch (e) {
        // Sem AudioWorklet o efeito não pode simplesmente virar "nada":
        // entra um chorus/comb curto (audível) em vez de só repassar o som.
        console.warn('[pitch] worklet falhou, usando chorus', e && e.message);
        const delay = ctx.createDelay(0.2);
        const fb = ctx.createGain();
        const tone = ctx.createBiquadFilter();
        delay.delayTime.value = 0.018 + Math.abs(Number(p.semitones) || 0) * 0.0015;
        fb.gain.value = 0.32;
        tone.type = 'lowpass';
        tone.frequency.value = 3600;
        input.connect(delay);
        delay.connect(tone);
        tone.connect(wet);
        tone.connect(fb);
        fb.connect(delay);
        return {
          input, output,
          update(np) {
            wet.gain.setTargetAtTime(Number(np.mix), ctx.currentTime, 0.03);
            dry.gain.setTargetAtTime(1 - Number(np.mix), ctx.currentTime, 0.03);
            delay.delayTime.setTargetAtTime(0.018 + Math.abs(Number(np.semitones) || 0) * 0.0015, ctx.currentTime, 0.05);
          },
          dispose() { try { delay.disconnect(); tone.disconnect(); } catch (e2) { /* noop */ } },
        };
      }
    },
  },
};
