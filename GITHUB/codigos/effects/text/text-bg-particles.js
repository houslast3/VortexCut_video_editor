const T = window.VortexText;
export default {
  id: 'text-bg-particles',
  name: 'Fundo de Partículas',
  category: 'text',
  icon: '✨',
  description: 'Nuvem de pontos luminosos orbitando o texto, com brilho pulsante.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'particleCount', label: 'Partículas', min: 20, max: 220, step: 2, default: 90 },
    { key: 'particleColor', label: 'Cor', type: 'color', default: '#22d3ee' },
  ]),
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'bg-particles' });
    },
  },
};
