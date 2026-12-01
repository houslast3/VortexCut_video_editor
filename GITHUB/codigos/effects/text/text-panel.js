const T = window.VortexText;
export default {
  id: 'text-panel',
  name: 'Painel Sólido',
  category: 'text',
  icon: '🪧',
  description: 'Texto moderno sobre um painel chapado com barra de destaque e linha de brilho na base.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'panelColor', label: 'Cor do painel', type: 'color', default: '#0b0b14' },
    { key: 'panelAccent', label: 'Cor da barra', type: 'color', default: '#22d3ee' },
  ]),
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'panel' });
    },
  },
};
