const T = window.VortexText;
export default {
  id: 'text-pop',
  name: 'Palavra por Palavra',
  category: 'text',
  icon: '🎈',
  description: 'Cada palavra entra com um pop elástico, uma após a outra. Todos os parâmetros gerais continuam disponíveis.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'wordSpeed', label: 'Intervalo entre palavras (s)', min: 0.05, max: 1.5, step: 0.01, default: 0.22 },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'none', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' },
    ] },
    { key: 'exit', label: 'Animação de saída', type: 'select', default: 'none', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' },
    ] },
  ]),
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'pop' });
    },
  },
};
