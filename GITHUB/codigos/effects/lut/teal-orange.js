export default {
  id: 'teal-orange',
  name: 'Teal & Orange',
  category: 'lut',
  icon: '🎬',
  description: 'Look de cinema: sombras frias e tons de pele quentes.',
  params: [
    { key: 'strength', label: 'Intensidade', min: 0, max: 1, step: 0.01, default: 0.8 },
    { key: 'contrast', label: 'Contraste', min: 0.8, max: 1.6, step: 0.01, default: 1.12 },
    { key: 'saturation', label: 'Saturação', min: 0.6, max: 1.5, step: 0.01, default: 1.05 },
  ],
  filter(p) {
    const s = Number(p.strength);
    const hue = -8 * s;
    const sepia = 0.18 * s;
    return `contrast(${p.contrast}) saturate(${p.saturation}) hue-rotate(${hue}deg) sepia(${sepia})`;
  },
};
