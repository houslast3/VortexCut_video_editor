const T = window.VortexText;
export default {
  id: 'text-fall',
  name: 'Letras Caindo (em pé)',
  category: 'text',
  icon: '🧱',
  description: 'Cada letra cai com gravidade, quica e para em pé no chão. Física determinística — igual no preview e no render offline.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'gravity', label: 'Gravidade', min: 0.2, max: 4, step: 0.05, default: 1.2 },
    { key: 'bounce', label: 'Quicar', min: 0, max: 0.9, step: 0.01, default: 0.38 },
    { key: 'shadow', label: 'Sombra', type: 'bool', default: true },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'none', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' },
    ] },
  ]),
  sounds: [{ file: 'boom.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'fall' });
    },
  },
};
