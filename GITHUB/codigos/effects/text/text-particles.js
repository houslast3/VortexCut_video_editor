const T = window.VortexText;
export default {
  id: 'text-particles',
  name: 'Letras de Partículas',
  category: 'text',
  icon: '✨',
  description: 'O texto é feito de milhares de pontinhos de luz que voam em espiral de fora da tela e se encaixam formando as letras. Nada de fonte sólida: é pura partícula.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'density', label: 'Densidade', min: 0.1, max: 1, step: 0.01, default: 0.55 },
    { key: 'swirl', label: 'Espiral', min: 0.1, max: 2.5, step: 0.01, default: 1 },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'none', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' },
    ] },
  ]),
  sounds: [{ file: 'riser.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'particles' });
    },
  },
};
