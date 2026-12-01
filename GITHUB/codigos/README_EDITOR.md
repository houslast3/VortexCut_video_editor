# VortexCut Studio

Editor de vídeo **nativo para Windows** (Electron), modular, com timeline multicamada,
composição em tempo real, efeitos 3D com MediaPipe + Jeeliz, efeitos criados por IA e export MP4 via FFmpeg.

## Recursos

- **Timeline**: faixas de vídeo, áudio, efeitos (FX) e LUT; clipes com mover, aparar, dividir,
  duplicar, copiar/colar, undo/redo, marcadores, snapping fraco (magnético) e sem sobreposição.
  Seleção múltipla com Shift/Ctrl+clique ou **retângulo de seleção** (excluir/copiar/duplicar em
  lote). Durante o arraste o clipe acompanha o mouse e um **fantasma** mostra a posição exata.
  Cada clipe de vídeo mostra uma **tira de quadros** (filmstrip) para se localizar, e cada áudio
  desenha a **waveform completa do trecho usado**. A roda do mouse dá **zoom** na timeline.
  Nos clipes de áudio a **curva de volume** é editada direto na timeline: clique/arraste a linha
  amarela para criar pontos e animar o volume; Alt+clique (ou botão direito) remove um ponto.
- **Keyframes em tudo**: qualquer parâmetro numérico (posição X/Y, escala/zoom, rotação,
  opacidade, volume, EQ, brilho/contraste/saturação/matiz e parâmetros de efeitos) tem botões
  **◆** (criar/remover keyframe no playhead) e **×** (limpar a animação do parâmetro).
- **Propriedades**: cor e luz (brilho, contraste, saturação, matiz), transformação com
  **arrastar o vídeo/texto/foto direto no monitor**, mesclagem, volume, EQ de 3 bandas por clipe,
  **desvincular áudio do vídeo** e reversão.
- **Preview em tempo real**: composição Canvas 2D acelerada, com opacidade, mesclagem (multiplicar,
  adicionar, tela, overlay…), fades, transformações, qualidade ajustável/automática e visualizador
  de áudio. O desenho é limitado ao FPS do projeto para poupar GPU/CPU.
- **Overlays**: PNG transparente, GIF, vídeos adicionais em camadas superiores com blend modes.
- **Efeitos modulares**: `effects/<categoria>/*.js` com parâmetros viram sliders ao vivo,
  “Definir padrão” / “Restaurar padrão”, modulação por áudio (batida/graves/agudos) e
  sons embutidos com slider de atraso.
- **Criação por IA**: janela “Criar efeito” com prompt pronto, validação e salvamento em
  `%APPDATA%/VortexCut/effects`. Docs completas em [`docs/EFFECT_API.md`](docs/EFFECT_API.md).
- **Detecção automática (sem configurar nada)**: ao entrar na timeline, cada vídeo é catalogado
  sozinho em segundo plano (rostos) e o resultado fica salvo no projeto. Efeitos de rosto usam os
  **478 landmarks do MediaPipe** (olhos, boca, contorno) e a **pose 3D da cabeça** (Jeeliz, com a
  matriz 3D do MediaPipe como reserva) para warps realistas, com **borda suavizada**. As
  Propriedades têm **Deslocar X/Y/Escala da área** para compensar a detecção.
- **Filtros por região e condição (estilo TikTok)**: qualquer efeito pode ser limitado a
  **rosto, pele, boca, olhos, sobrancelhas, cabelo, cabeça, corpo ou roupas** (máscara automática
  dos landmarks/segmentação) e ativado por gatilhos como **boca aberta, sorriso, piscada, olhos
  abertos, direção da cabeça, mão/pessoa visível**, com limiar, inversão e *hold*.
  Cada rosto carrega `env.rect.features.head3d` (yaw/pitch/roll), então o filtro acompanha o giro
  da cabeça. Há também **Script do filtro** (Canvas 2D) por efeito, com `env.features`/`env.metrics`.
- **Rastreio MediaPipe + Jeeliz** (sem YOLO): rosto (478 landmarks), mãos, pose (33 pontos) e pele,
  tudo ao vivo no elemento de vídeo. O **ImageSegmenter selfie** do MediaPipe separa pessoa e fundo
  em cada quadro, com máscara alfa real e **borda suavizada** — é o recorte de fundo usado pelas
  Propriedades (manter a pessoa ou remover a pessoa). O **Jeeliz** fornece a rotação 3D da cabeça
  usada pelos efeitos de warp. Efeitos de vídeo podem ter **som embutido** (`assets/sfx`), alinhado
  pelo slider “Som em (s)”.
- **Efeitos de áudio na timeline**: arraste um efeito de áudio como um clipe de FX; ele vale como
  camada e afeta todo o áudio abaixo dele (vídeo e trilha), com o mesmo comportamento dos efeitos
  de vídeo.
- **Mídia**: importação de vídeo/imagem/GIF/áudio, biblioteca usada/não usada, monitor de
  origem com marcação in/out e arraste apenas do intervalo marcado. Os marcadores **I/O** ficam
  direto na barra de scrubbing (monitor de origem e prévia ao passar o mouse), funcionam para
  vídeo, áudio, GIF e imagem, e o intervalo fica salvo por mídia (o botão **＋** e o arraste usam
  o trecho marcado, não o arquivo inteiro).
- **Menus e salvamento**: menu nativo Arquivo/Editar/Reprodução/Exibir/Ajuda com Novo, Abrir,
  Abrir recente, Abrir último projeto, Salvar, Salvar como, Exportar e Gravar. Salvamento
  automático configurável em Configurações → Projeto (padrão: 60 s).
- **Busca online**: Pexels (vídeos/fotos), Freesound (áudios) e GIPHY (GIFs com cache/prefetch).
  Prévia em hover após 1s com play/pause/seek e liberação de memória ao sair.
- **Gravação** de tela (com áudio do sistema) ou webcam, indo direto para a timeline.
- **Export MP4 em paralelo** (padrão): a timeline é dividida em N faixas de quadros e cada faixa
  roda num **processo próprio** (compositor + efeitos + textos + partículas + warps + rastreador
  pelo catálogo salvo), codifica H.264 com WebCodecs e o áudio sai de um **OfflineAudioContext**.
  No fim o **FFmpeg emenda as partes** (concat) e muxa o MP4 **sem recodificar o vídeo**. Nada é
  gravado da tela e nada roda em tempo real. Também há o modo de **1 processo** (mesmo motor) e o
  **FFmpeg nativo** (cortes/texto/cor/LUT, o mais rápido).

## Requisitos

- Windows 10/11 (64-bit)
- Node.js 20+ (para rodar/compilar)
- Internet apenas na primeira execução de cada detector MediaPipe (rosto/mão/pose/selfie), que é
  baixado para a pasta de modelos do usuário. O Jeeliz já vem em `assets/vendor/jeeliz`.

## Rodar

```bat
run.bat
```

ou

```bash
npm install
npm start
```

## Compilar (.exe portátil)

```bat
build.bat
```

Gera `dist/VortexCut-<versão>-portable.exe` com electron-builder. Para pular testes:
`build.bat --skip-tests`. Também disponível: `npm run dist` / `npm run dist:dir`
(este último gera a pasta `dist/win-unpacked`, usada pelo smoke test do pacote).

## Testes

```bash
npm run check   # sintaxe de todos os arquivos
npm test        # módulos: efeitos, sons, FFmpeg, ffprobe, configs, render paralelo
node scripts/smoke-parallel.mjs   # Electron real: render em 2 partes → MP4 final
node scripts/smoke-videoai.mjs    # IA de vídeo: fila → ComfyUI → download → mídia
npm run test:ui # integração real: Electron + Playwright (userData temporário)
npm run test:effects # renderiza cada efeito/texto num quadro sintético

# verificações opcionais (rede / build):
npm run test:api      # chaves Pexels, Freesound e GIPHY
node tests/tracking.mjs        # MediaPipe: baixa modelos e roda rosto/mão
node tests/packaged-smoke.mjs  # valida o .exe em dist/win-unpacked
```

O teste de UI usa um diretório de usuário isolado (`VCUT_USERDATA`), importa MP4/PNG/WAV gerados
pelo FFmpeg, exercita timeline (dividir/undo/redo/colar/duplicar/arrastar entre faixas), reprodução
com áudio e efeito embutido, marcação in/out, export MP4, overlays, texto animado, faixa de áudio,
criação de efeito por código, catálogo automático de rostos por vídeo, detecção com MediaPipe
(landmarks, regiões, gatilhos e scripts), warps 3D com borda suave, efeitos de vídeo/áudio/texto,
rolagem estável e Ctrl+roda
vertical, arraste da biblioteca com intervalo marcado, marcadores
I/O na prévia, menu nativo, autosave configurável, layout sem deslocar o player, preview sem tela
preta, keyframes pela interface, zoom com a roda e persistência após recarregar. São 27 verificações.

## Estrutura

```
electron/
  main.js            boot, IPC, janela, servidor local
  preload.js         bridge seguro (window.api)
  lib/               paths, settings, http (Range), project, providers, export, ffmpeg, effects, model-config
renderer/
  index.html, css/app.css
  js/main.js         bootstrap, atalhos, clipboard, drag&drop
  js/state.js        estado, histórico, helpers de clipe
  js/core/           util, bus
  js/engine/         effects, mediapool, audio (WebAudio), compositor, tracking, player
  js/ui/             timeline, transport, toolbar, library, search, inspector, painéis e modais
effects/             efeitos embutidos (video, audio, text, lut)
assets/models/       modelos MediaPipe baixados na 1ª execução
assets/vendor/jeeliz/ Jeeliz FaceFilter + NN_DEFAULT.json
assets/sfx/          sons embutidos (explosion, fire-crackle, …)
tests/               testes de módulos e integração
scripts/             verificação de sintaxe
```

## Atalhos principais

`Espaço` play/pause · `←/→` frame · `Shift+←/→` 1s · `S` dividir · `V` seleção ·
`C` faca · `F` fit · `M` marcador · `Del` excluir · `Ctrl+C/X/V` copiar/colar ·
`Ctrl+D` duplicar · `Ctrl+Z/Y` undo/redo · `Ctrl+S` salvar · `Ctrl+E` exportar ·
`I/O` marcar in/out · `R` gravar · `?` ajuda. Roda do mouse = zoom na timeline; Shift+roda =
rolagem horizontal; Shift/Ctrl+clique ou arrastar na timeline = selecionar vários clipes.

## Chaves de API

Já vêm preenchidas em Configurações → APIs (Pexels, Freesound, GIPHY). Elas são salvas apenas
em `%APPDATA%/VortexCut/settings.json`. Se uma chave expirar, troque na mesma tela.

## Observações

- Os modelos MediaPipe (rosto, mão, pose e selfie) ficam na pasta de modelos do usuário e são
  baixados automaticamente na primeira execução de cada detector. O Jeeliz é local.
- O modo “FFmpeg + todos os efeitos” reproduz a timeline uma vez na resolução do projeto. Se o
  WebCodecs/H.264 não estiver disponível, ele cai automaticamente para o render fiel (WebM → MP4).
- A pasta de projetos padrão é `Vídeos/VortexCut Projects`.
