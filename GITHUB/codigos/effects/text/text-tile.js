const T = window.VortexText;
export default {
  id: 'text-tile',
  name: 'Texto Repetido na Tela',
  category: 'text',
  icon: '🔁',
  description: 'O mesmo texto repetido em grade inclinada por toda a tela, com cópia central em destaque.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'rows', label: 'Linhas', min: 2, max: 16, step: 1, default: 6 },
    { key: 'cols', label: 'Colunas', min: 2, max: 20, step: 1, default: 8 },
    { key: 'fill', label: 'Tamanho das cópias', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'gridRotate', label: 'Inclinação (°)', min: -60, max: 60, step: 1, default: -14 },
  ]),
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'tile' });
    },
  },
};
