export default {
  id: 'transition-blinds',
  name: 'Persiana Neon',
  category: 'transition',
  icon: '▥',
  description: 'Faixas alternadas deslizam do clipe anterior para o próximo.',
  gpu: 'transition',
  gpuKind: 7,
  gpuAutoProgress: true,
  defaultDuration: 1.2,
  preview: 'blinds',
  params: [
    { key: 'progress', label: 'Progresso', min: 0, max: 1, step: 0.005, default: 0.5 },
    { key: 'softness', label: 'Suavidade', min: 0.005, max: 0.45, step: 0.005, default: 0.08 },
  ],
};
