const T = window.VortexText;
export default {
  id: 'text-crash',
  name: 'Letras Caindo e Virando',
  category: 'text',
  icon: '💥',
  description: 'As letras despencam girando, batem no chão, quicam e se acomodam tortas ou em pé. Física com rotação.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'gravity', label: 'Gravidade', min: 0.2, max: 4, step: 0.05, default: 1.5 },
    { key: 'bounce', label: 'Quicar', min: 0, max: 0.9, step: 0.01, default: 0.45 },
    { key: 'mode3d', label: '3D (extrusão)', type: 'bool', default: true },
    { key: 'depth', label: 'Profundidade 3D', min: 0.01, max: 0.3, step: 0.005, default: 0.05 },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'none', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' },
    ] },
  ]),
  sounds: [
    { file: 'boom.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' },
  ],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'crash' });
    },
  },
};
