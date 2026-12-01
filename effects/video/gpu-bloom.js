export default {
  id: 'gpu-bloom',
  name: 'Brilho Neon GPU',
  category: 'video',
  icon: '💡',
  description: 'Bloom nativo para textos, lasers e luzes: realça as áreas claras sem lavar a imagem.',
  gpu: 'bloom',
  params: [
    { key: 'threshold', label: 'Limiar', min: 0.15, max: 0.95, step: 0.005, default: 0.62 },
    { key: 'intensity', label: 'Intensidade', min: 0, max: 2.5, step: 0.01, default: 0.8 },
    { key: 'radius', label: 'Raio', min: 0.5, max: 18, step: 0.1, default: 4 },
  ],
};
