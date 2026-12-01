const T = window.VortexText;
export default {
  id: 'text-melt',
  name: 'Derretendo',
  category: 'text',
  icon: '🫠',
  description: 'O texto escorre derretendo: colunas descem em ritmos diferentes e pingos compridos caem da borda de baixo. Som de gosma derretendo.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'drip', label: 'Quanto derrete', min: 0, max: 1.5, step: 0.01, default: 1 },
    { key: 'speed', label: 'Velocidade', min: 0.1, max: 2.5, step: 0.01, default: 1 },
    { key: 'delay', label: 'Começa em (s)', min: 0, max: 5, step: 0.01, default: 0.3 },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'none', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' },
    ] },
  ]),
  sounds: [{ file: 'melt.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'melt' });
    },
  },
};
