export default {
  id: 'cyberpunk',
  name: 'Cyberpunk',
  category: 'lut',
  icon: '🌆',
  description: 'Neon roxo e ciano com saturação elétrica.',
  params: [
    { key: 'strength', label: 'Intensidade', min: 0, max: 1, step: 0.01, default: 0.75 },
    { key: 'saturation', label: 'Saturação', min: 1, max: 2.2, step: 0.01, default: 1.5 },
    { key: 'hue', label: 'Rotação de matiz', min: -40, max: 40, step: 1, default: -14 },
    { key: 'glow', label: 'Brilho', min: 0, max: 24, step: 1, default: 8 },
  ],
  filter(p) {
    const s = Number(p.strength);
    return `saturate(${1 + (Number(p.saturation) - 1) * s}) hue-rotate(${Number(p.hue) * s}deg) contrast(${1 + 0.12 * s}) drop-shadow(0 0 ${Number(p.glow) * s}px rgba(34,211,238,.55))`;
  },
};
