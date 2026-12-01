export default {
  id: 'transition-diagonal',
  name: 'Corte Diagonal',
  category: 'transition',
  icon: '◩',
  description: 'Revela o clipe seguinte com uma diagonal cinematográfica.',
  gpu: 'transition',
  gpuKind: 6,
  gpuAutoProgress: true,
  defaultDuration: 1.2,
  preview: 'diagonal',
  params: [
    { key: 'progress', label: 'Progresso', min: 0, max: 1, step: 0.005, default: 0.5 },
    { key: 'softness', label: 'Suavidade', min: 0.005, max: 0.45, step: 0.005, default: 0.08 },
  ],
};
