export default {
  id: 'gpu-particles',
  name: 'Partículas GPU',
  category: 'video',
  icon: '✨',
  description: 'Faíscas, neve, chuva, confete e corações desenhados por shader na GPU.',
  gpu: 'particles',
  params: [
    { key: 'kind', label: 'Partícula', type: 'select', default: 0, options: [
      { value: 0, label: 'Faíscas' },
      { value: 1, label: 'Neve' },
      { value: 2, label: 'Chuva' },
      { value: 3, label: 'Confete' },
      { value: 4, label: 'Corações' },
    ] },
    { key: 'count', label: 'Quantidade', min: 8, max: 300, step: 1, default: 120 },
    { key: 'size', label: 'Tamanho', min: 0.001, max: 0.035, step: 0.0005, default: 0.008 },
    { key: 'speed', label: 'Velocidade', min: 0, max: 2.5, step: 0.01, default: 0.55 },
    { key: 'gravity', label: 'Gravidade', min: 0, max: 2, step: 0.01, default: 0.35 },
    { key: 'alpha', label: 'Opacidade', min: 0, max: 1, step: 0.01, default: 0.9 },
    { key: 'color', label: 'Cor', type: 'color', default: '#ffd166' },
  ],
};
