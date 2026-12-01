const T = window.VortexText;
export default {
  id: 'text-float',
  name: 'Flutuando (Letras de Hélio)',
  category: 'text',
  icon: '🎈',
  description: 'Cada letra sobe devagar dentro de uma bolha, balançando de um lado para o outro com fase própria (como balão de hélio) e some no alto. Cada letra tem vida própria.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'bob', label: 'Balanço', min: 0, max: 2.5, step: 0.01, default: 1 },
    { key: 'drift', label: 'Subida', min: 0, max: 2.5, step: 0.01, default: 1 },
    { key: 'wave', label: 'Ondulação lateral', min: 0, max: 2.5, step: 0.01, default: 1 },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'none', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' },
    ] },
  ]),
  sounds: [{ file: 'sparkle.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'float' });
    },
  },
};
