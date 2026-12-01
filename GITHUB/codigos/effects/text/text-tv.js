const T = window.VortexText;
export default {
  id: 'text-tv',
  name: 'TV Analógica',
  category: 'text',
  icon: '📺',
  description: 'A tela enche de ruído de TV com chiado, varredura e glitch; depois o texto aparece com aberração cromática.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'tvDelay', label: 'Ruído antes do texto (s)', min: 0, max: 5, step: 0.05, default: 1.1 },
    { key: 'neon', label: 'Borda neon', type: 'bool', default: false },
    { key: 'glow', label: 'Brilho', min: 0, max: 2, step: 0.01, default: 0.55 },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'none', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' }, { value: 'wipe', label: 'Varredura' },
    ] },
  ]),
  sounds: [{ file: 'tv-static.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'tv' });
    },
  },
};
