const T = window.VortexText;
export default {
  id: 'text-explode',
  name: 'Explosão de Letras',
  category: 'text',
  icon: '💥',
  description: 'O texto aparece, treme e EXPLODE: cada letra voa para o lado com giro, encolhe, e o quadro se enche de faíscas, poeira e onda de choque. Som de explosão embutido.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'burstAt', label: 'Explodir em (s)', min: 0.02, max: 6, step: 0.01, default: 0.5 },
    { key: 'power', label: 'Força', min: 0.2, max: 2.5, step: 0.01, default: 1 },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'none', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' },
    ] },
  ]),
  sounds: [{ file: 'explosion.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'explode' });
    },
  },
};
