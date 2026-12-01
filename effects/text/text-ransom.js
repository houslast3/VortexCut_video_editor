const T = window.VortexText;
export default {
  id: 'text-ransom',
  name: 'Sequestro (Letras Recortadas)',
  category: 'text',
  icon: '✂️',
  description: 'Cada letra é um recorte de revista com papel, cor e inclinação próprios, tremendo como bilhete de resgate. Nada de texto certinho.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'shake', label: 'Tremida', min: 0, max: 2.5, step: 0.01, default: 1 },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'fade', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' }, { value: 'pop', label: 'Pop' },
    ] },
  ]),
  sounds: [{ file: 'ding.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'ransom' });
    },
  },
};
