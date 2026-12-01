export default {
  id: 'transition-wave',
  name: 'Onda de Luz',
  category: 'transition',
  icon: '〰',
  description: 'Uma borda ondulada revela o clipe seguinte sobre o anterior.',
  gpu: 'transition',
  gpuKind: 10,
  gpuAutoProgress: true,
  defaultDuration: 1.2,
  preview: 'wave',
  params: [
    { key: 'progress', label: 'Progresso', min: 0, max: 1, step: 0.005, default: 0.5 },
    { key: 'softness', label: 'Suavidade', min: 0.005, max: 0.45, step: 0.005, default: 0.08 },
  ],
};
