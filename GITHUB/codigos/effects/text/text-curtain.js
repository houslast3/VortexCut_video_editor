const T = window.VortexText;
export default {
  id: 'text-curtain',
  name: 'Cortina Abrindo',
  category: 'text',
  icon: '🎭',
  description: 'Duas cortinas com dobras se abrem e revelam o texto, como no teatro.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'curtainColor', label: 'Cor da cortina', type: 'color', default: '#7f1d1d' },
    { key: 'delay', label: 'Espera (s)', min: 0, max: 2, step: 0.05, default: 0.25 },
    { key: 'openSpeed', label: 'Tempo de abertura (s)', min: 0.1, max: 3, step: 0.05, default: 0.8 },
  ]),
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'curtain' });
    },
  },
};
