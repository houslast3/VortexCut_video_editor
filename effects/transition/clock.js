export default {
  id: 'transition-clock',
  name: 'Ponteiro Radial',
  category: 'transition',
  icon: '◷',
  description: 'Um leque radial substitui o clipe anterior pelo seguinte.',
  gpu: 'transition',
  gpuKind: 9,
  gpuAutoProgress: true,
  defaultDuration: 1.2,
  preview: 'clock',
  params: [
    { key: 'progress', label: 'Progresso', min: 0, max: 1, step: 0.005, default: 0.5 },
    { key: 'softness', label: 'Suavidade', min: 0.005, max: 0.45, step: 0.005, default: 0.08 },
  ],
};
