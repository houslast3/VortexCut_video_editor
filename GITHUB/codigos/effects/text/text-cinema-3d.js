const T = window.VortexText;
export default {
  id: 'text-cinema-3d',
  name: '3D Cinematográfico',
  category: 'text',
  icon: '🎬',
  description: 'Texto extrudado em 3D com luz cinematográfica varrendo as letras, sombra profunda e brilho opcional.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'mode3d', label: '3D (extrusão)', type: 'bool', default: true },
    { key: 'depth', label: 'Profundidade 3D', min: 0.01, max: 0.3, step: 0.005, default: 0.11 },
    { key: 'glow', label: 'Brilho', min: 0, max: 2, step: 0.01, default: 0.25 },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'zoom', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'fade', label: 'Fade' }, { value: 'zoom', label: 'Zoom' },
      { value: 'slide', label: 'Deslizar' }, { value: 'pop', label: 'Pop' }, { value: 'wipe', label: 'Varredura' },
    ] },
  ]),
  sounds: [{ file: 'whoosh.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'cinema3d' });
    },
  },
};
