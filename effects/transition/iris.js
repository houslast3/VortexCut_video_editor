export default {
  id: 'transition-iris',
  name: 'Íris de Cinema',
  category: 'transition',
  icon: '◉',
  description: 'Revela o clipe seguinte a partir do centro, sobre o clipe anterior.',
  gpu: 'transition',
  gpuKind: 2,
  gpuAutoProgress: true,
  defaultDuration: 1.2,
  preview: 'iris',
  params: [
    { key: 'progress', label: 'Progresso', min: 0, max: 1, step: 0.005, default: 0.5 },
    { key: 'softness', label: 'Suavidade', min: 0.005, max: 0.45, step: 0.005, default: 0.08 },
  ],
};
