export default {
  id: 'stereo-widen',
  name: 'Ampliar Estéreo',
  category: 'audio',
  icon: '🎧',
  description: 'Abre a imagem estéreo com atraso (efeito Haas) e ganho lateral. Funciona também em áudio mono.',
  params: [
    { key: 'width', label: 'Largura', min: 0, max: 2, step: 0.01, default: 1.35 },
    { key: 'delay', label: 'Atraso (ms)', min: 0, max: 30, step: 0.5, default: 9 },
    { key: 'side', label: 'Ganho lateral', min: 0, max: 1.5, step: 0.01, default: 0.35 },
    { key: 'mono', label: 'Misturar mono', min: 0, max: 1, step: 0.01, default: 0 },
  ],
  audio: {
    create(ctx, p) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const mid = ctx.createGain();
      const delayL = ctx.createDelay(0.2);
      const delayR = ctx.createDelay(0.2);
      const gainL = ctx.createGain();
      const gainR = ctx.createGain();
      // Panners deixam o efeito audível mesmo quando a fonte é mono (antes um
      // ChannelSplitter de 2 canais deixava o canal direito em silêncio).
      const panL = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
      const panR = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
      if (panL) panL.pan.value = -1;
      if (panR) panR.pan.value = 1;
      input.connect(mid);
      mid.connect(output);
      input.connect(delayL);
      input.connect(delayR);
      delayL.connect(gainL);
      delayR.connect(gainR);
      if (panL && panR) {
        gainL.connect(panL).connect(output);
        gainR.connect(panR).connect(output);
      } else {
        gainL.connect(output);
        gainR.connect(output);
      }
      const apply = (np) => {
        const w = Math.max(0, Math.min(2, Number(np.width) || 0));
        const side = Math.max(0, Math.min(1.5, Number(np.side) || 0));
        const mono = Math.max(0, Math.min(1, Number(np.mono) || 0));
        mid.gain.value = Math.max(0.05, 0.75 - mono * 0.5);
        gainL.gain.value = (0.25 + w * 0.35) * (0.4 + side);
        gainR.gain.value = (0.25 + w * 0.35) * (0.4 + side);
        const ms = Math.max(0, Math.min(0.05, (Number(np.delay) || 0) / 1000));
        delayL.delayTime.value = ms;
        delayR.delayTime.value = ms * 1.35;
      };
      apply(p);
      return {
        input, output,
        update(np) { apply(np); },
        dispose() {
          for (const nd of [mid, delayL, delayR, gainL, gainR, panL, panR]) {
            try { nd && nd.disconnect(); } catch (e) { /* noop */ }
          }
        },
      };
    },
  },
};
