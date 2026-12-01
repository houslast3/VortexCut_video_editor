const T = window.VortexText;
export default {
  id: 'text-neon-sparks',
  name: 'Neon com Faíscas',
  category: 'text',
  icon: '⚡',
  description: 'Letreiro neon piscando com faíscas elétricas subindo pelas letras.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'neon', label: 'Borda neon', type: 'bool', default: true },
    { key: 'neonColor', label: 'Cor do neon', type: 'color', default: '#ff2ea6' },
    { key: 'glow', label: 'Brilho', min: 0, max: 2, step: 0.01, default: 0.9 },
    { key: 'glowColor', label: 'Cor do brilho', type: 'color', default: '#ff2ea6' },
    { key: 'blinkRate', label: 'Piscadas por segundo', min: 1, max: 24, step: 0.5, default: 8 },
    { key: 'gap', label: 'Tempo apagado', min: 0, max: 0.8, step: 0.01, default: 0.18 },
    { key: 'sparkColor', label: 'Cor das faíscas', type: 'color', default: '#ff2ea6' },
  ]),
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'neon-sparks' });
    },
  },
};
