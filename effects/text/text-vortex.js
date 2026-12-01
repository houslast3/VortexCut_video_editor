const T = window.VortexText;
export default {
  id: 'text-vortex',
  name: 'Redemoinho de Letras',
  category: 'text',
  icon: '🌀',
  description: 'As letras chegam girando em espiral de fora da tela, com rastro fantasma, e se encaixam no lugar. Tem linhas de espiral de guia atrás do texto.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'spin', label: 'Giro', min: 0.2, max: 3, step: 0.01, default: 1 },
    { key: 'radius', label: 'Raio de entrada', min: 0.2, max: 2, step: 0.01, default: 1 },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'none', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' },
    ] },
  ]),
  sounds: [{ file: 'whoosh.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'vortex' });
    },
  },
};
