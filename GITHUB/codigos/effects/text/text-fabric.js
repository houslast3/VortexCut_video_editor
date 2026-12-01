const T = window.VortexText;
export default {
  id: 'text-fabric',
  name: 'Tecido Rasgado',
  category: 'text',
  icon: '🧵',
  description: 'O texto estampa um tecido que se rasga em tiras, com fios soltos balançando.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'strips', label: 'Tiras', min: 4, max: 40, step: 1, default: 14 },
    { key: 'tear', label: 'Rasgo', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'fabricColor', label: 'Cor dos fios', type: 'color', default: '#efe6d2' },
  ]),
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'fabric' });
    },
  },
};
