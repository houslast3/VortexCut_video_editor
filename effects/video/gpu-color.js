export default {
  id: 'gpu-color',
  name: 'Cor e Grão GPU',
  category: 'video',
  icon: '🎨',
  description: 'Brilho, contraste, saturação, matiz, vinheta e grão de filme em um único passe de GPU.',
  gpu: 'color',
  params: [
    { key: 'brightness', label: 'Brilho', min: -0.5, max: 0.5, step: 0.005, default: 0 },
    { key: 'contrast', label: 'Contraste', min: -0.8, max: 0.8, step: 0.005, default: 0 },
    { key: 'saturation', label: 'Saturação', min: -1, max: 1, step: 0.005, default: 0 },
    { key: 'hue', label: 'Matiz', min: -1, max: 1, step: 0.005, default: 0 },
    { key: 'vignette', label: 'Vinheta', min: 0, max: 1, step: 0.005, default: 0.18 },
    { key: 'grain', label: 'Grão', min: 0, max: 0.18, step: 0.001, default: 0.02 },
  ],
};
