export default {
  id: 'bleach-bypass',
  name: 'Bleach Bypass',
  category: 'lut',
  icon: '🩶',
  description: 'Visual prateado de alto contraste, estilo guerra e drama.',
  params: [
    { key: 'strength', label: 'Intensidade', min: 0, max: 1, step: 0.01, default: 0.85 },
    { key: 'contrast', label: 'Contraste', min: 1, max: 2, step: 0.01, default: 1.35 },
    { key: 'brightness', label: 'Brilho', min: 0.7, max: 1.2, step: 0.01, default: 0.96 },
  ],
  filter(p) {
    const s = Number(p.strength);
    return `contrast(${1 + (Number(p.contrast) - 1) * s}) brightness(${p.brightness}) saturate(${1 - 0.55 * s})`;
  },
};
