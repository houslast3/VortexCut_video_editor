const T = window.VortexText;
export default {
  id: 'text-stamp',
  name: 'Carimbo (Chega Batendo)',
  category: 'text',
  icon: '🧾',
  description: 'O texto bate na tela como um carimbo de repartição: entra gigante, achata, treme e deixa a moldura borrada de tinta vermelha.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'tilt', label: 'Inclinação', min: -0.4, max: 0.4, step: 0.01, default: -0.06 },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'pop', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'pop', label: 'Pop' }, { value: 'zoom', label: 'Zoom' },
    ] },
  ]),
  sounds: [{ file: 'punch.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'stamp' });
    },
  },
};
