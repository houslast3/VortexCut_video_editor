const T = window.VortexText;
export default {
  id: 'text-comic',
  name: 'Impacto Comic',
  category: 'text',
  icon: '💢',
  description: 'Explosão de HQ atrás do texto, com contorno grosso e extrusão. Cores, fonte, sombra e textura configuráveis.',
  params: (T ? T.baseParams([]) : []).concat([
    { key: 'burstColor', label: 'Cor da explosão', type: 'color', default: '#ffd60a' },
    { key: 'mode3d', label: '3D (extrusão)', type: 'bool', default: true },
    { key: 'entrance', label: 'Animação de entrada', type: 'select', default: 'none', options: [
      { value: 'none', label: 'Nenhuma' }, { value: 'pop', label: 'Pop' }, { value: 'zoom', label: 'Zoom' },
    ] },
  ]),
  sounds: [{ file: 'explosion.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }],
  text: {
    render(ctx, w, h, p, env) {
      const V = window.VortexText;
      if (V) V.render(ctx, w, h, p, env, { style: 'comic' });
    },
  },
};
