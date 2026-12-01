const T = window.VortexText;
export default {
  id: 'text-slam',
  name: 'Impacto de Revista',
  category: 'text',
  icon: '📰',
  description: 'O texto entra GIGANTE e bate na tela (slam), com tremedeira, sombra dura de revista e linhas de velocidade. Cada letra parece impressa no vídeo.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'shake', label: 'Tremedeira', min: 0, max: 2.5, step: 0.01, default: 1 },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'none', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' },
    ] },
  ]),
  sounds: [{ file: 'boom.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'slam' });
    },
  },
};
