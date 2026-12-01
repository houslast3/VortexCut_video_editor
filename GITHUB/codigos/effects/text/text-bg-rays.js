const T = window.VortexText;
export default {
  id: 'text-bg-rays',
  name: 'Fundo de Raios',
  category: 'text',
  icon: '☀️',
  description: 'Raios girando atrás do texto, estilo quadrinho/anime, com halo luminoso no centro.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'rays', label: 'Quantidade de raios', min: 6, max: 40, step: 2, default: 18 },
    { key: 'raySpeed', label: 'Giro', min: 0, max: 2, step: 0.01, default: 0.25 },
    { key: 'rayColor', label: 'Cor dos raios', type: 'color', default: '#fbbf24' },
  ]),
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'bg-rays' });
    },
  },
};
