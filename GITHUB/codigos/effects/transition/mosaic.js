export default {
  id: 'transition-mosaic',
  name: 'Mosaico Digital',
  category: 'transition',
  icon: '▦',
  description: 'Dissolve os blocos do clipe anterior para revelar o próximo.',
  gpu: 'transition',
  gpuKind: 8,
  gpuAutoProgress: true,
  defaultDuration: 1.2,
  preview: 'mosaic',
  params: [
    { key: 'progress', label: 'Progresso', min: 0, max: 1, step: 0.005, default: 0.5 },
    { key: 'softness', label: 'Suavidade', min: 0.005, max: 0.45, step: 0.005, default: 0.08 },
  ],
};
