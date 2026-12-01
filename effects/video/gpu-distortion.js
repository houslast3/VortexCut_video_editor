export default {
  id: 'gpu-distortion',
  name: 'Distorção GPU',
  category: 'video',
  icon: '🌀',
  description: 'Ondas, ondulação, lente e glitch processados na GPU (Direct3D/ANGLE no Windows).',
  gpu: 'distortion',
  params: [
    { key: 'mode', label: 'Tipo', type: 'select', default: 0, options: [
      { value: 0, label: 'Ondas' },
      { value: 1, label: 'Ondulação' },
      { value: 2, label: 'Lente' },
      { value: 3, label: 'Glitch RGB' },
    ] },
    { key: 'amount', label: 'Intensidade', min: 0, max: 0.12, step: 0.001, default: 0.018 },
    { key: 'frequency', label: 'Frequência', min: 1, max: 30, step: 0.1, default: 9 },
    { key: 'speed', label: 'Velocidade', min: 0, max: 4, step: 0.01, default: 1.2 },
  ],
};
