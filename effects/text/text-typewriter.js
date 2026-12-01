const T = window.VortexText;
export default {
  id: 'text-typewriter',
  name: 'Máquina de Escrever',
  category: 'text',
  icon: '⌨️',
  description: 'Escreve letra por letra com cursor piscando. Ajuste velocidade, fonte, cor, sombra, brilho e 3D.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'cps', label: 'Letras por segundo', min: 4, max: 90, step: 1, default: 24 },
    { key: 'cursorColor', label: 'Cor do cursor', type: 'color', default: '#ffffff' },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'none', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' },
    ] },
  ]),
  sounds: [{ file: 'ding.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'typewriter' });
    },
  },
};
