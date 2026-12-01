const T = window.VortexText;
export default {
  id: 'text-blast',
  name: 'Explosão de Letras',
  category: 'text',
  icon: '💥',
  description: 'As letras nascem de uma explosão no centro, com anel de choque e faíscas, e se juntam formando o texto.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'blast', label: 'Força da explosão', min: 0, max: 1.5, step: 0.01, default: 0.6 },
    { key: 'settleSpeed', label: 'Tempo para juntar', min: 0.3, max: 4, step: 0.05, default: 1.1 },
    { key: 'blastColor', label: 'Cor da explosão', type: 'color', default: '#ffd166' },
  ]),
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'blast' });
    },
  },
};
