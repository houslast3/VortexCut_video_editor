const T = window.VortexText;
export default {
  id: 'text-hologram',
  name: 'Holograma com Falha',
  category: 'text',
  icon: '📡',
  description: 'Texto de holograma: fantasmas ciano/magenta deslocados, scanlines e falhas de sinal. Fica piscando como transmissão ruim.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'glitch', label: 'Falha', min: 0, max: 1, step: 0.01, default: 0.6 },
    { key: 'flicker', label: 'Piscada', min: 0, max: 1, step: 0.01, default: 0.7 },
  ]),
  sounds: [{ file: 'tv-static.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'hologram' });
    },
  },
};
