const T = window.VortexText;
export default {
  id: 'text-neon',
  name: 'Letreiro Neon',
  category: 'text',
  icon: '💡',
  description: 'Neon clássico com flicker de lâmpada, borda acesa e brilho. Cor, fonte, sombra, textura e 3D configuráveis.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'neon', label: 'Borda neon', type: 'bool', default: true },
    { key: 'neonColor', label: 'Cor do neon', type: 'color', default: '#ff2ea6' },
    { key: 'glow', label: 'Brilho', min: 0, max: 2, step: 0.01, default: 0.9 },
    { key: 'glowColor', label: 'Cor do brilho', type: 'color', default: '#ff2ea6' },
  ]),
  sounds: [{ file: 'sparkle.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'neon' });
    },
  },
};
