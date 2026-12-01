# VortexCut Studio — API de efeitos

Um efeito é um arquivo `.js` dentro de `effects/<categoria>/`. Efeitos do usuário ficam em
`%APPDATA%/VortexCut/effects/<categoria>/` e aparecem automaticamente na aba **Efeitos**.
Nada no núcleo do app precisa ser alterado para criar efeitos novos.

O arquivo roda no renderer (Chromium). Use apenas **JavaScript puro, Canvas 2D, CSS filters e WebAudio**.
`require`, `import`, `process`, `fs` e APIs Node são bloqueados ao salvar.

Categorias válidas: `video`, `audio`, `text`, `lut`, `tracking`, `transition`.

### Transições entre clipes (WebGL ou JavaScript)

Uma transição `category: 'transition'` não é um clipe FX. Arraste-a sobre a junção
de dois vídeos conectados na mesma faixa: a timeline destaca o corte e mostra a
largura que a duração ocupará. A transição fica vinculada ao clipe entrante e é
centrada no corte; clique no marcador para trocar o estilo, ajustar a duração e os
parâmetros. Se os clipes deixarem de se tocar ou forem separados entre faixas, a
transição é removida.

Durante o intervalo, o compositor prepara o quadro do clipe anterior e o do seguinte,
incluindo as alças de mídia disponíveis fora dos pontos de edição. O progresso vai de
0 a 1 ao longo da duração; por padrão é automático. O modo manual, disponível no
inspector, fixa o valor `progress` escolhido.

O caminho WebGL2 recebe duas telas independentes e preserva transparência:

```js
export default {
  id: 'transition-diagonal',
  name: 'Diagonal',
  category: 'transition',
  gpu: 'transition',
  gpuKind: 6,
  defaultDuration: 1.2,
  preview: 'diagonal',
  params: [
    { key: 'progress', label: 'Progresso', min: 0, max: 1, step: 0.005, default: 0.5 },
    { key: 'softness', label: 'Suavidade', min: 0.005, max: 0.45, step: 0.005, default: 0.08 }
  ]
};
```

`gpuKind` escolhe um dos estilos presentes no shader; `preview` é somente a miniatura
CSS da biblioteca. O compositor usa WebGL2 quando disponível e cruza as duas telas
em Canvas 2D como fallback. Para uma máscara nova, adicione um modo ao shader de
transição em `renderer/js/engine/gpu.js`.

Também é possível criar uma transição personalizada em JavaScript. O renderer chama
`transition(ctx, w, h, progress, env, outgoingCanvas, incomingCanvas, params)` e o
módulo desenha o resultado completo no canvas de destino:

```js
export default {
  id: 'transition-soft-mix',
  name: 'Mistura suave',
  category: 'transition',
  defaultDuration: 0.8,
  preview: 'wipe',
  params: [
    { key: 'curve', label: 'Curva', min: 0.5, max: 3, step: 0.1, default: 1.4 }
  ],
  transition(ctx, w, h, progress, env, outgoing, incoming, p) {
    const reveal = Math.pow(progress, p.curve);
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = 1 - reveal;
    ctx.drawImage(outgoing, 0, 0, w, h);
    ctx.globalAlpha = reveal;
    ctx.drawImage(incoming, 0, 0, w, h);
    ctx.globalAlpha = 1;
  }
};
```

Shaders WebGL e módulos `transition()` são renderizados pelo motor do editor; quando
o efeito não tem equivalente FFmpeg, a exportação usa o render fiel.

## Estrutura

```js
export default {
  id: 'meu-efeito',          // único, kebab-case
  name: 'Meu Efeito',
  category: 'video',
  icon: '✨',
  description: 'O que faz.',
  params: [
    { key: 'amount', label: 'Intensidade', min: 0, max: 1, step: 0.01, default: 0.6 },
    { key: 'color', label: 'Cor', type: 'color', default: '#22d3ee' },
    { key: 'mode', label: 'Modo', type: 'select', options: [{ value: 'a', label: 'A' }], default: 'a' },
    { key: 'react', label: 'Reagir', type: 'bool', default: true },
    { key: 'text', label: 'Texto', type: 'text', default: 'OI' }
  ]
};
```

Cada parâmetro numérico (`min`/`max`) vira um **slider em tempo real** no inspector, com:

- **Definir padrão** — salva os valores atuais como padrão do efeito.
- **Restaurar padrão** — volta ao padrão salvo/embutido.
- **♪** — modulação por áudio (`level`, `bass`, `mid`, `treble`, `beat`).

## Funções

| Função | Uso |
| --- | --- |
| `filter(p, env) -> string` | Filtro CSS aplicado ao canvas/clipe, acelerado pela GPU. |
| `pixels(imageData, p, env)` | Manipulação pixel a pixel (mais lento). |
| `draw(ctx, w, h, p, env)` | Desenho por cima do clipe. |
| `applyToComposite(ctx, w, h, p, env)` | Aplicação sobre o frame composto (faixas FX/LUT). |
| `text.render(ctx, w, h, p, env)` | Categoria `text`: renderiza em canvas transparente. |
| `audio.create(ctx, p, env)` | Categoria `audio`: retorne `{ input, output, update?, dispose? }`. |
| `transition(ctx, w, h, progress, env, outgoing, incoming, p)` | Categoria `transition`: compõe as duas telas do corte num canvas de saída. |

### Áudio do efeito de vídeo (`audioFx`)

Efeitos de vídeo **não tocam SFX soltos**. Em vez disso, eles processam **o áudio que
está embaixo do clipe** (clipes de vídeo/áudio de faixas inferiores), exatamente como um
efeito de áudio solto na timeline. Enquanto o clipe do efeito estiver ativo, o som passa
pela cadeia; fora dele, o som fica seco.

```js
audioFx: { preset: 'reverb', mix: 0.45, decay: 2.4, seconds: 2.6, tone: 7000 }
```

Presets: `reverb`, `echo`, `space`, `muffle`, `tinny`, `underwater`, `drive`, `radio`,
`bitcrush`, `tremolo`, `flanger`, `warp`.

- `mix` — quanto do som processado entra (0..1).
- `reverb`: `decay`, `seconds`, `tone`.
- `echo` / `space`: `time`, `feedback`, `tone`.
- `muffle` / `tinny` / `underwater`: `freq` (corte/realce).
- `drive` / `radio` / `warp`: `tone`, e em `radio` também `freq`.
- `bitcrush`: `steps`, `tone`.
- `tremolo`: `rate`, `depth`.
- `flanger`: `rate`, `feedback`.

Para reações quadro a quadro mais elaboradas ainda existe `audio.create(ctx, p, env)`
(retorne `{ input, output }`).

### Som embutido (apenas categorias `text`/`audio`)

```js
sounds: [{ file: 'explosion.wav', offsetParam: 'soundOffset', volumeParam: 'soundVolume' }]
```

Arquivos em `assets/sfx`. Templates de texto podem tocar um SFX ao entrar; os sliders
`offsetParam` e `volumeParam` alinham o som ao momento do efeito.

### Rastreio

```js
tracking: { detector: 'face', mode: 'rect', shape: 'rounded', feather: 10 }
```

- `detector`: `face` (478 landmarks), `hand`, `pose` (MediaPipe) ou `skin`.
- `mode`: `full` (efeito no frame inteiro), `rect` (só a área do objeto), `mask` (área recortada).
- `env.rect` = `{ x, y, w, h }` normalizado (0..1). Sempre retorne cedo se `env.rect` for nulo.

O rosto/pessoa é detectado ao vivo pelo MediaPipe; a remoção de fundo usa o
ImageSegmenter selfie (máscara alfa, sem polígonos).
ou detectores ao vivo de rosto/mão/pele), com pré-visualização das caixas.

### Região (máscara automática)

```js
tracking: { detector: 'face', mode: 'full', region: 'mouth' }
```

Regiões: `face`, `skin`, `mouth`, `eyes`, `brows`, `hair`, `head`, `body`, `clothes`.
O efeito é aplicado **somente dentro da região** (o compositor cria a máscara), então o
módulo pode desenhar no frame inteiro sem se preocupar com o recorte. Também pode ser
definida por clipe no inspetor (Região do efeito).

### Condições e script (inspetor)

```js
// clip.conditions (array) — todas precisam ser verdadeiras
[{ type: 'mouthOpen', op: '>', value: 0.35, hold: 0.4, not: false }]
```

Tipos: `faceVisible`, `mouthOpen`, `mouthClosed`, `smile`, `blink`, `eyesOpen`,
`eyeLeftOpen`, `eyeRightOpen`, `headTurnLeft`, `headTurnRight`, `handVisible`,
`personVisible`, `targetVisible`. `hold` mantém o efeito ativo por N segundos.

`clip.script` (ou `ref.script`) roda a cada quadro com a assinatura:
`new Function('ctx','w','h','p','env','helpers', code)`. Use `helpers.features`,
`helpers.metrics`, `helpers.rect` e `helpers.region` para criar qualquer reação nas partes
segmentadas (ex.: bola de fogo quando `helpers.metrics.mouthOpen > 0.5`).

### Features do rosto em `env.rect.features`

- `eyes[]`: `{ x, y, rx, ry, open, closed, loop, brow }`
- `mouth`: `{ x, y, w, h, open, smile, loop, inner }`
- `nose`: `{ x, y, tip }`; `oval`: contorno do rosto ([[x,y], …])
- `parts`: `{ face, skin:{outer,holes}, eyes, brows, mouth, hair, head }`
- `metrics`: `{ mouthOpen, smile, eyesOpen, eyeLeftOpen, eyeRightOpen, blink, headYaw }`
- `env.rect.features.head3d`: pose 3D da cabeça (yaw/pitch/roll, Jeeliz ou matriz do MediaPipe)

## Ambiente (`env`)

```
state, clip, time, localTime, duration, progress,
w, h, fps, frame, rect, layer, assetsBase,
audio: { level, bass, mid, treble, beat },
rand(i)  // pseudoaleatório estável
```

## Exemplo: partículas em um gato

```js
export default {
  id: 'agua-gato',
  name: 'Água no Gato',
  category: 'video',
  icon: '💧',
  tracking: { detector: 'face', mode: 'rect', shape: 'rounded', feather: 10 },
  params: [
    { key: 'count', label: 'Partículas', min: 10, max: 200, step: 1, default: 60 },
    { key: 'speed', label: 'Velocidade', min: 0.2, max: 3, step: 0.05, default: 1 }
  ],
  draw(ctx, w, h, p, env) {
    const r = env.rect;
    if (!r) return;
    const t = env.localTime * p.speed;
    ctx.save();
    ctx.fillStyle = 'rgba(120,210,255,.75)';
    for (let i = 0; i < p.count; i++) {
      const rx = (env.rand(i) + t * 0.15) % 1;
      const ry = (env.rand(i * 7) + t * 0.6) % 1;
      ctx.beginPath();
      ctx.arc((r.x + rx * r.w) * w, (r.y + ry * r.h) * h, 2 + env.rand(i * 11) * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
};
```

## Exemplo: efeito de texto em JavaScript

Um módulo `category: 'text'` fornece `text.render(ctx, w, h, p, env)`. O renderer
combina os parâmetros universais de texto (fonte, cor, sombra, animação e 3D) com os
parâmetros específicos declarados pelo módulo:

```js
export default {
  id: 'text-title-card',
  name: 'Título central',
  category: 'text',
  params: [
    { key: 'text', label: 'Texto', type: 'text', default: 'VORTEX CUT' },
    { key: 'color', label: 'Cor', type: 'color', default: '#ffffff' },
    { key: 'size', label: 'Tamanho', min: 0.04, max: 0.2, step: 0.005, default: 0.09 }
  ],
  text: {
    render(ctx, w, h, p, env) {
      const fade = Math.min(1, env.localTime / 0.25, (env.duration - env.localTime) / 0.25);
      ctx.save();
      ctx.globalAlpha = Math.max(0, fade);
      ctx.fillStyle = p.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.round(h * p.size)}px sans-serif`;
      ctx.fillText(p.text, w / 2, h / 2);
      ctx.restore();
    }
  }
};
```

Use `env.localTime`, `env.duration` e `env.progress` para animar o texto no próprio
clipe. Os sliders aparecem no inspector e o conteúdo também pode ser editado na seção
**Texto**.

## Criando com IA

1. Abra **Efeitos → ＋ Criar → aba “Prompt para IA”**.
2. Descreva o efeito e clique em **Copiar prompt**.
3. Cole a resposta da IA na aba **Código**, clique em **Validar** e **Salvar efeito**.

O prompt já inclui o contrato completo (params, funções, rastreio, som embutido).
