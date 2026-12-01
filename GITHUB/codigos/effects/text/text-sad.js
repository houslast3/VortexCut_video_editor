const T = window.VortexText;
export default {
  id: 'text-sad',
  name: 'Tristeza de Comédia',
  category: 'text',
  icon: '😢',
  description: 'Letras desanimadas que escorregam pra baixo, chuva fina, poça d\'água e uma gota escorrendo. Melodrama exagerado de propósito, com musiquinha triste.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'droop', label: 'Cara de choro', min: 0, max: 2.5, step: 0.01, default: 1 },
    { key: 'rain', label: 'Chuva', min: 0, max: 2, step: 0.01, default: 1 },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'none', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' },
    ] },
  ]),
  sounds: [{ file: 'sad-trombone.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'sad' });
    },
  },
};
