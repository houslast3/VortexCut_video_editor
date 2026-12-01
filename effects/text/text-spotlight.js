const T = window.VortexText;
export default {
  id: 'text-spotlight',
  name: 'Holofote Animado',
  category: 'text',
  icon: '🔦',
  description: 'O texto fica no escuro e só aparece iluminado pelo facho de luz que passeia pela tela.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'sweep', label: 'Velocidade do facho', min: 0.05, max: 2, step: 0.01, default: 0.35 },
    { key: 'lightSize', label: 'Tamanho da luz', min: 0, max: 1, step: 0.01, default: 0.36 },
    { key: 'darkness', label: 'Escuridão', min: 0, max: 1, step: 0.01, default: 0.75 },
    { key: 'darkColor', label: 'Cor do escuro', type: 'color', default: '#000000' },
  ]),
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'spotlight' });
    },
  },
};
