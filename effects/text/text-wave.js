const T = window.VortexText;
export default {
  id: 'text-wave',
  name: 'Onda (Letras Surfando)',
  category: 'text',
  icon: '🌊',
  description: 'As letras sobem e descem em onda contínua, cada uma com fase e inclinação próprias, como se estivessem surfando.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'amp', label: 'Altura da onda', min: 0, max: 2.5, step: 0.01, default: 1 },
    { key: 'speed', label: 'Velocidade', min: 0.1, max: 3, step: 0.01, default: 1 },
  ]),
  sounds: [{ file: 'whoosh.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'wave' });
    },
  },
};
