const T = window.VortexText;
export default {
  id: 'text-bg-fire',
  name: 'Fundo em Chamas',
  category: 'text',
  icon: '🔥',
  description: 'Três camadas de labaredas animadas atrás do texto, com fagulhas subindo.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'heat', label: 'Intensidade do fogo', min: 0, max: 1, step: 0.01, default: 0.8 },
  ]),
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'bg-fire' });
    },
  },
};
