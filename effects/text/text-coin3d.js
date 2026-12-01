const T = window.VortexText;
export default {
  id: 'text-coin3d',
  name: 'Moedas 3D Girando',
  category: 'text',
  icon: '🪙',
  description: 'Cada letra entra girando como uma moeda no eixo vertical, com espessura, face de trás mais escura e reflexo passando. Animação de 3D de verdade, não só cor.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'spinTime', label: 'Tempo do giro (s)', min: 0.25, max: 3, step: 0.05, default: 1.05 },
    { key: 'stagger', label: 'Atraso entre letras (s)', min: 0, max: 0.4, step: 0.005, default: 0.05 },
    { key: 'backColor', label: 'Cor do verso', type: 'color', default: '#3b4a5f' },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'none', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' },
    ] },
  ]),
  sounds: [{ file: 'whoosh.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'coin3d' });
    },
  },
};
