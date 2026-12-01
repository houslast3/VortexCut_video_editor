export const EFFECT_API_DOC = `API DE EFEITOS — VORTEXCUT STUDIO
=====================================

Um efeito é um arquivo .js em effects/<categoria>/ e deve começar com
"export default { ... }". Ele roda no renderer (Chromium): apenas JS puro,
Canvas 2D, WebAudio. NÃO use require, import, process, fs ou Node.

Categorias válidas: video | audio | text | lut | tracking | transition

ESTRUTURA BÁSICA
----------------
export default {
  id: 'meu-efeito',              // identificador único (kebab-case)
  name: 'Meu Efeito',
  category: 'video',
  icon: '✨',
  description: 'O que o efeito faz.',
  params: [
    { key: 'amount', label: 'Quantidade', min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: 'color', label: 'Cor', type: 'color', default: '#22d3ee' },
    { key: 'mode', label: 'Modo', type: 'select', options: [{ value: 'a', label: 'A' }], default: 'a' },
    { key: 'reagir', label: 'Reagir ao áudio', type: 'bool', default: true },
    { key: 'texto', label: 'Texto', type: 'text', default: 'OI' }
  ],
  ...
};

Os parâmetros viram sliders automáticos no inspector com "Definir padrão" /
"Restaurar padrão" e modulação por áudio (level, bass, mid, treble, beat).

FUNÇÕES DISPONÍVEIS (todas opcionais)
-------------------------------------
filter(p, env) -> string
  Retorna um filtro CSS aplicado ao canvas (ex: "blur(4px) saturate(1.4)").
  Rápido, roda na GPU.

pixels(imageData, p, env) -> imageData
  Manipulação pixel a pixel (getImageData/putImageData). Mais lento; use
  env.limits ou reduza a resolução se necessário.

draw(ctx, w, h, p, env)
  Desenha por cima do clipe (partículas, texto, formas...).

applyToComposite(ctx, w, h, p, env)
  Aplica no canvas composto da timeline. Para faixas de efeito, recebe o
  frame inteiro e pode desenhar/alterar livremente.

text.render(ctx, w, h, p, env)
  Somente para category 'text'. Recebe um canvas transparente do tamanho do
  vídeo; use p.text / env.text para o conteúdo digitado.

audio.create(ctx, p, env) -> { input, output, update?, dispose? }
  Recebe o AudioContext; conecte input ao primeiro nó e devolva o último nó
  em output. Ex.: filtro, delay, distortion.

audioFx: { preset: 'reverb', mix: 0.45, decay: 2.4, seconds: 2.6 }
  Efeito de VÍDEO processando o áudio geral: enquanto o clipe do efeito está
  ativo, todo som das faixas abaixo passa por essa cadeia (igual a um efeito
  de áudio solto na timeline). Presets: reverb, echo, space, muffle, tinny,
  underwater, drive, radio, bitcrush, tremolo, flanger, warp.

sounds: [{ file: 'explosion.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }]
  Som embutido (arquivo em assets/sfx) para categorias text/audio. Efeitos de
  vídeo usam audioFx e NÃO declaram sounds.

tracking: { detector: 'face'|'hand'|'pose'|'skin', mode: 'mask'|'rect'|'full', shape: 'rect'|'ellipse'|'rounded', feather: 12, region: 'mouth' }
  Habilita rastreio. Use env.rect = { x, y, w, h } (normalizado 0..1) para
  desenhar/mascarar somente o objeto detectado. Combine com o painel Rastreio
  para escolher o objeto (ex.: gato, pessoa, carro).
  region: 'face'|'skin'|'mouth'|'eyes'|'brows'|'hair'|'head'|'body'|'clothes'
  aplica o efeito somente nessa parte (máscara automática).

REGIOES E CONDICOES (inspetor)
-------------------------------
O clipe de efeito aceita conditions: [{ type:'mouthOpen', op:'>', value:0.35, hold:0.4, not:false }]
Tipos: faceVisible, mouthOpen, mouthClosed, smile, blink, eyesOpen,
eyeLeftOpen, eyeRightOpen, headTurnLeft, headTurnRight, handVisible,
personVisible, targetVisible.
clip.script roda por quadro: function(ctx,w,h,p,env,helpers). helpers tem
rect, features, metrics, region e clamp. Use para qualquer reação criativa.

ENV (ambiente de render)
------------------------
env.state        estado do editor
env.clip         clipe atual
env.time         tempo na timeline
env.localTime    tempo dentro do clipe
env.duration     duração do clipe
env.progress     0..1 dentro do clipe
env.w, env.h     resolução do canvas
env.rect         retângulo do objeto rastreado (ou null)
env.audio        { level, bass, mid, treble, beat } (0..1)
env.assetsBase   URL base dos assets (sons, imagens)
env.rand(i)      número pseudoaleatório estável
env.layer        canvas da camada (quando aplicável)
env.features     features do rosto (se houver detecção)
env.metrics      { mouthOpen, smile, eyesOpen, blink, headYaw… }
env.condition    { active, values } das condições do clipe
env.regionPolys  polígonos da região escolhida (normalizados)

EXEMPLO PRONTO
--------------
export default {
  id: 'particulas-gato',
  name: 'Água no Gato',
  category: 'video',
  icon: '💧',
  description: 'Partículas de água sobre o objeto rastreado.',
  tracking: { detector: 'face', mode: 'rect', shape: 'rounded', feather: 10 },
  params: [
    { key: 'count', label: 'Partículas', min: 10, max: 200, step: 1, default: 60 },
    { key: 'speed', label: 'Velocidade', min: 0.2, max: 3, step: 0.05, default: 1 }
  ],
  draw(ctx, w, h, p, env) {
    const r = env.rect; if (!r) return;
    const t = env.localTime * p.speed;
    ctx.save();
    ctx.fillStyle = 'rgba(120,210,255,.75)';
    for (let i = 0; i < p.count; i++) {
      const rx = (env.rand(i) + t * 0.15 * (0.5 + env.rand(i + 3))) % 1;
      const ry = (env.rand(i * 7) + t * 0.6) % 1;
      const x = (r.x + rx * r.w) * w;
      const y = (r.y + ry * r.h) * h;
      ctx.beginPath();
      ctx.arc(x, y, 2 + env.rand(i * 11) * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
};

REGRAS
------
1. Sempre export default um objeto.
2. Parâmetros numéricos precisam de min/max/default para o slider.
3. Em efeitos com rastreio, retorne cedo se env.rect for null.
4. Sons embutidos só funcionam em faixas de efeito (FX).
5. Salve pela janela "Criar efeito" — o arquivo vai para
   %APPDATA%/VortexCut/effects/<categoria>/.
`;

export function buildEffectPrompt(category = 'video', idea = '') {
  return `Crie um efeito para o editor VortexCut Studio em JavaScript puro (ES module), sem imports, sem Node, sem dependências.
Responda SOMENTE com o código, começando por "export default {".

Categoria: ${category}
Objetivo do efeito: ${idea || 'descreva aqui o efeito desejado, ex: laser saindo dos olhos de um rosto detectado pelo MediaPipe'}

Contrato obrigatório:
- export default { id, name, category: '${category}', icon, description, params: [...], ... }
- params: { key, label, min, max, step, default } para números (viram sliders em tempo real)
- Funções opcionais: filter(p, env) -> CSS filter string; pixels(imageData, p, env); draw(ctx, w, h, p, env); applyToComposite(ctx, w, h, p, env)
- Para texto: text: { render(ctx, w, h, p, env) } e category 'text'
- Para áudio: audio: { create(ctx, p, env) { ... return { input, output } } } e category 'audio'
- Para rastreio: tracking: { detector: 'face'|'hand'|'pose'|'skin', mode: 'mask'|'rect'|'full', shape, feather } e use env.rect = {x,y,w,h} normalizado 0..1
- O rosto traz 478 landmarks em env.rect.features (olhos, boca, contorno) e a pose 3D em env.rect.features.head3d
- Som embutido: sounds: [{ file: 'explosion.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }]

Use apenas Canvas 2D, CSS filters e WebAudio. Todos os parâmetros devem funcionar ao vivo.`;
}
