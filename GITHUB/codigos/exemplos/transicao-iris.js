export default {
  id: 'demo-js-iris',
  name: 'Íris JavaScript',
  category: 'transition',
  icon: '◉',
  description: 'Revela o clipe entrante a partir do centro do quadro.',
  defaultDuration: 1,
  preview: 'iris',
  transition(ctx, w, h, progress, env, outgoing, incoming) {
    const amount = Math.max(0, Math.min(1, progress));
    const radius = amount * Math.hypot(w, h);

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(outgoing, 0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(incoming, 0, 0, w, h);
    ctx.restore();
  },
};
