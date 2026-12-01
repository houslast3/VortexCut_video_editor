const T = window.VortexText;
export default {
  id: 'text-chrome',
  name: 'Chrome 3D',
  category: 'text',
  icon: '🪞',
  description: 'Metal líquido: gradiente cromado, textura metálica, brilho e extrusão 3D. Use color2 para o degradê.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'color', label: 'Cor', type: 'color', default: '#ffffff' },
    { key: 'color2', label: 'Cor 2 (degradê)', type: 'color', default: '#3b82f6' },
    { key: 'neon', label: 'Borda neon', type: 'bool', default: true },
    { key: 'neonColor', label: 'Cor do neon', type: 'color', default: '#38bdf8' },
    { key: 'mode3d', label: '3D (extrusão)', type: 'bool', default: true },
    { key: 'depth', label: 'Profundidade 3D', min: 0.01, max: 0.3, step: 0.005, default: 0.08 },
    { key: 'texture', label: 'Textura', type: 'select', default: 'metal', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'metal', label: 'Metal' }, { value: 'noise', label: 'Ruído' },
    ] },
    { key: 'textureAmount', label: 'Força da textura', min: 0, max: 1, step: 0.01, default: 0.85 },
  ]),
  sounds: [{ file: 'sparkle.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'extrude3d' });
    },
  },
};
