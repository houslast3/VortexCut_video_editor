const T = window.VortexText;
export default {
  id: 'text-laser-trace',
  name: 'Laser Traça as Letras',
  category: 'text',
  icon: '🔦',
  description: 'Um laser percorre o contorno real de cada curva das letras, depois o texto acende. Acompanha qualquer fonte.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'traceTime', label: 'Tempo do traço (s)', min: 0.2, max: 8, step: 0.05, default: 1.6 },
    { key: 'laserColor', label: 'Cor do laser', type: 'color', default: '#ff2d55' },
    { key: 'neon', label: 'Borda neon', type: 'bool', default: true },
    { key: 'glow', label: 'Brilho', min: 0, max: 2, step: 0.01, default: 0.9 },
  ]),
  sounds: [{ file: 'laser.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'laser' });
    },
  },
};
