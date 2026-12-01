const T = window.VortexText;
export default {
  id: 'text-extrude-3d',
  name: '3D com Perspectiva',
  category: 'text',
  icon: '🧊',
  description: 'Extrusão 3D com inclinação e balanço de perspectiva. Suporta textura (metal, papel, madeira, ruído, pontos).',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'mode3d', label: '3D (extrusão)', type: 'bool', default: true },
    { key: 'depth', label: 'Profundidade 3D', min: 0.01, max: 0.3, step: 0.005, default: 0.09 },
    { key: 'texture', label: 'Textura', type: 'select', default: 'metal', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'metal', label: 'Metal' }, { value: 'paper', label: 'Papel' },
      { value: 'wood', label: 'Madeira' }, { value: 'noise', label: 'Ruído' }, { value: 'dots', label: 'Pontos' },
    ] },
    { key: 'textureAmount', label: 'Força da textura', min: 0, max: 1, step: 0.01, default: 0.8 },
    { key: 'glow', label: 'Brilho', min: 0, max: 2, step: 0.01, default: 0.15 },
  ]),
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'extrude3d' });
    },
  },
};
