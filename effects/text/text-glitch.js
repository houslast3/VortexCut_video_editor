const T = window.VortexText;
export default {
  id: 'text-glitch',
  name: 'Glitch RGB',
  category: 'text',
  icon: '📼',
  description: 'Separação RGB, fatias deslocadas e tremores digitais. Cor, fonte, sombra, neon, textura e 3D continuam valendo.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'glow', label: 'Brilho', min: 0, max: 2, step: 0.01, default: 0.7 },
    { key: 'neon', label: 'Borda neon', type: 'bool', default: false },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'wipe', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' }, { value: 'wipe', label: 'Varredura' },
    ] },
  ]),
  sounds: [{ file: 'riser.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'glitch' });
    },
  },
};
