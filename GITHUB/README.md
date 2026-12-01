# VortexCut Studio

Editor de vídeo nativo para Windows, feito com Electron, JavaScript e Canvas. Organize
clipes em várias faixas, componha efeitos em tempo real e exporte MP4 pelo motor do
editor ou pelo caminho rápido do FFmpeg.

> **Download:** [Baixar VortexCut portátil](https://drive.google.com/COLE_AQUI_O_LINK_DO_EXECUTAVEL)  
> Troque o endereço acima pelo link compartilhado do Google Drive antes de publicar.
> O executável portátil gerado pelo build fica em `dist/VortexCut-<versão>-portable.exe`.

## Capturas do aplicativo

As imagens abaixo foram capturadas no VortexCut rodando no Windows. A edição mostra
material de demonstração e os controles usados no fluxo descrito neste guia.

### Área de edição

Biblioteca e efeitos à esquerda, monitor no centro, propriedades à direita e timeline
multifaixa na parte inferior. A barra superior reúne projeto, desfazer/refazer,
gravação, vídeo por IA, exportação, configurações e ajuda.

![Área principal do VortexCut](screenshots/editor.png)

### Transições

A categoria **Efeitos → Transições** traz miniaturas animadas em CSS e cartões que podem
ser arrastados até a junção de dois vídeos conectados na mesma faixa. Ao chegar perto
do corte, a timeline destaca o ponto de soltura e desenha uma prévia da duração.
Clicar no marcador abre o inspector para trocar o estilo, ajustar a duração ou editar
os parâmetros. O marcador cresce e diminui junto com a duração.

![Biblioteca de transições](screenshots/transicoes.png)

O marcador aparece sobre a junção real; ao selecioná-lo, o inspector permite editar
estilo, duração e parâmetros sem transformar a transição em um clipe FX separado.

![Transição aplicada e controles do corte](screenshots/transicao-corte.png)

### Biblioteca de efeitos e LUTs

Os painéis organizam efeitos de vídeo e looks de cor. As miniaturas de transição
mostram o estilo visual disponível para arraste na timeline.

![Biblioteca de efeitos de vídeo](screenshots/efeitos.png)

![Biblioteca de LUTs](screenshots/lut.png)

### Qualidade do preview

Em **Configurações → Preview**, escolha a resolução, a qualidade durante a reprodução,
o ajuste automático e o uso de proxies.

![Opções de qualidade do preview](screenshots/preview-config.png)

### Renderização

O modal de exportação compara renderização Web em paralelo, Web em um processo e o
caminho nativo FFmpeg; também mostra incompatibilidades que exigem o compositor.

![Opções de renderização e exportação](screenshots/renderizacao.png)

### Geração de vídeo com IA

O painel configura prompt, modelo, duração, estilo, resolução, passos, fidelidade ao
frame, semente e geração opcional de áudio sincronizado.

![Janela de vídeo com IA](screenshots/video-ia.png)

### Endereço do ComfyUI

Configure o endpoint local ou da rede privada, a pasta desta instalação e o início
automático local. O diálogo explica o bind de rede e alerta para não expor o serviço
à internet.

![Configuração do ComfyUI](screenshots/comfy-config.png)

### Ajuda, atalhos e camadas

A janela de ajuda reúne atalhos e instruções de uso para camadas, rastreio, IA e áudio.

![Ajuda e atalhos](screenshots/ajuda-atalhos.png)

### Projeto e vídeos de demonstração

O projeto editável [showcase.vcut](showcase.vcut) usa os clipes originais abaixo,
com textos, look de cor, efeito de vídeo e transições. O [showreel em MP4](media/demo/vortexcut-showreel.mp4)
é uma montagem de divulgação preparada com FFmpeg para facilitar a visualização e o
download pelo GitHub; use o projeto `.vcut` para experimentar a composição no editor.

Os três fundos foram gerados localmente para este showcase; não dependem de vídeos de
terceiros ou de licenças externas:

- [Aurora](media/demo/aurora-loop.mp4)
- [Amber motion](media/demo/amber-motion.mp4)
- [Prism orbit](media/demo/prism-orbit.mp4)

### Códigos para copiar e executar

A pasta [codigos](codigos/) agora contém uma cópia do **código-fonte completo do
editor** — Electron, renderer, efeitos, assets, configurações, testes e arquivos npm.
O [guia da cópia](codigos/README.md) explica como baixar dependências com `npm ci`,
executar e compilar. Exemplos JavaScript e o gerador Python opcional ficam em
[codigos/exemplos](codigos/exemplos/).

## O que o editor oferece

### Projeto, mídia e monitor

- Importação de vídeo, imagem, GIF e áudio.
- Biblioteca com pesquisa, filtros por tipo/uso, seleção em lote, silenciar, excluir e
  limpeza de cache não usado.
- Busca opcional de vídeos e fotos no Pexels, sons no Freesound e GIFs no GIPHY.
- Monitor de origem com marcação **I/O** e inclusão ou arraste somente do intervalo
  selecionado.
- Gravação de tela com áudio do sistema ou webcam, diretamente para a biblioteca.
- Projetos com resolução, FPS, faixas, marcadores, salvamento automático e arquivos
  `.vcut`.

### Timeline e edição

- Faixas independentes de vídeo, áudio, FX e LUT; camadas de vídeo são compostas de
  baixo para cima.
- Arrastar, mover, aparar, dividir, duplicar, copiar/colar e desfazer/refazer.
- Seleção múltipla com Shift/Ctrl+clique ou seleção por retângulo.
- Encaixe magnético opcional, marcadores, zoom e ajuste à timeline.
- Filmstrip nos vídeos e waveform no áudio.
- Curva de volume editável no próprio clipe de áudio.
- Animação por keyframes de transformação, opacidade, volume, cor e parâmetros de
  efeitos.
- Clipes de vídeo e texto podem ser transformados diretamente no monitor.

### Monitor, propriedades e composição

- Preview Canvas 2D em tempo real, com qualidade configurável e ajuste automático para
  manter a reprodução fluida.
- Posição, escala, rotação, espelhamento, opacidade, modos de mesclagem, fades e ajustes
  de brilho, contraste, saturação e matiz.
- EQ de três bandas e volume por clipe, com possibilidade de desvincular o áudio do
  vídeo.
- Sobreposições de PNG transparente, GIF, imagem e vídeo em faixas superiores.
- Guias de enquadramento, tela cheia e visualizador de áudio.

### Efeitos, LUTs e transições

Os efeitos são módulos JavaScript organizados em `effects/<categoria>/`. Os controles
de cada módulo aparecem no inspector, e os efeitos do usuário podem ser criados pela
janela **Efeitos → Criar**.

- **Vídeo:** distorções, partículas, efeitos de rosto, memes e efeitos criados pelo
  usuário.
- **Áudio:** reverb, echo, filtros, distorção, bitcrush, pitch, tremolo, stereo widening
  e outros processadores WebAudio.
- **Texto:** templates com animações de entrada/saída, estilos 3D, partículas, neon e
  áudio sincronizado.
- **LUT:** looks de cor como noir, vintage, dreamy, cyberpunk e teal-orange.
- **Rastreio:** filtros por rosto, pele, olhos, boca, cabelo, corpo e roupas; condições
  como sorriso, piscada, boca aberta e direção da cabeça.
- **Transições:** varreduras horizontais, círculo/íris, cortina, dissolução, diamante,
  diagonal, persiana, mosaico, relógio radial e onda.

As transições de exemplo incluem **Íris de Cinema, Corte Diagonal, Persiana Neon,
Mosaico Digital, Ponteiro Radial e Onda de Luz**, além de um seletor com 11 estilos.
O compositor prepara os dois quadros do corte e mistura as imagens com máscaras
WebGL2, preservando transparência. Se WebGL2 estiver indisponível, usa uma mistura
Canvas 2D. O progresso acompanha a duração automaticamente; o inspector também
permite fixar um progresso manual.

Transições são ligadas ao vídeo entrante, não ocupam uma faixa FX. Se os clipes forem
movidos e deixarem de formar o mesmo corte, o editor remove a transição e informa o
usuário. Para criar um efeito, uma transição ou um estilo de texto em JavaScript,
consulte [docs/EFFECT_API.md](../docs/EFFECT_API.md), que inclui assinaturas e exemplos
funcionais.

Consulte [docs/EFFECT_API.md](../docs/EFFECT_API.md) para a API dos módulos e exemplos.

### Detecção e rastreio por IA

- **MediaPipe Face Landmarker:** até 8 rostos e 478 landmarks faciais; o catálogo
  automático por vídeo é reutilizado na reprodução e na exportação.
- **MediaPipe Hand Landmarker:** detecção de mãos.
- **MediaPipe Pose Landmarker:** pontos de pose e ancoragem de mídia a partes do corpo.
- **MediaPipe Image Segmenter (selfie):** máscara por quadro para manter a pessoa ou
  remover o fundo, com borda suavizada.
- **Jeeliz FaceFilter:** orientação 3D da cabeça; a matriz facial do MediaPipe é uma
  alternativa.

Os modelos MediaPipe são baixados para a pasta de modelos do usuário quando necessários.
O Jeeliz e sua rede neural são distribuídos em `assets/vendor/jeeliz`. O rastreio usa
delegação de GPU quando disponível; a disponibilidade depende do dispositivo e do
runtime.

### Geração local de vídeo por IA

O botão **IA Vídeo** gera um trecho a partir do frame no playhead usando **ComfyUI
local** e a família **LTX-Video**. O app envia o trabalho ao ComfyUI da máquina,
acompanha a fila e importa o vídeo gerado para a biblioteca. Não é uma geração hospedada
no VortexCut.

- **Qualidade (padrão):** LTX-Video 13B 0.9.8 destilado FP8, checkpoint de cerca de
  15,7 GB.
- **Rápido:** LTX-Video 2B destilado, checkpoint de cerca de 6,3 GB.
- **Áudio opcional:** MMAudio gera efeitos sonoros sincronizados a partir do vídeo;
  seus modelos ocupam aproximadamente 4,7 GB adicionais.
- O modelo T5 usado pelo fluxo também é obtido pelo ComfyUI.
- Prompt positivo/negativo, duração, estilo, resolução, fidelidade ao frame, passos e
  semente podem ser ajustados na janela.

É necessário instalar o ComfyUI e ter os nós/modelos compatíveis. Em **IA Vídeo →
Conectar ComfyUI**, configure o endereço do servidor e, opcionalmente, a pasta local.
No mesmo computador, use `http://127.0.0.1:8188`; para uma máquina na rede, informe o
IP real, por exemplo `http://192.168.1.25:8188`. Para aceitar conexões LAN, inicie o
ComfyUI com `python main.py --listen 0.0.0.0 --port 8188` e permita a porta apenas na
rede local pelo firewall. O endereço `0.0.0.0` é de escuta, não deve ser usado como
destino. **Não exponha o ComfyUI diretamente à internet.**

O caminho de modelos configura a instalação desta máquina. Se o servidor for remoto,
instale os modelos e os nós diretamente no computador do ComfyUI; o VortexCut só
consegue testar a conexão, não inspecionar os arquivos remotos. O início automático
vale apenas para um endereço local. Espaço em disco, VRAM e tempo de geração dependem
da variante e do hardware; o perfil 13B pode exigir o modo de pouca VRAM.

### Exportação e processamento

O render fiel divide a timeline em intervalos de quadros. Cada processo oculto do
Electron renderiza sua parte com o mesmo compositor JavaScript, processa o áudio em
`OfflineAudioContext` e codifica vídeo H.264 com WebCodecs. No Windows, os efeitos
WebGL2 podem usar a GPU por ANGLE/Direct3D quando o driver oferece aceleração.
Finalmente, o FFmpeg concatena as partes e muxa o áudio sem recodificar o vídeo.

Esse particionamento distribui **faixas de quadros entre processos**; não significa que
todo efeito ou modelo seja executado na GPU. Canvas 2D, WebGL, WebCodecs e IA usam
caminhos de hardware diferentes, conforme o driver, o codec e a configuração. Se WebGL2
ou o encoder H.264 não estiver disponível, alguns recursos podem usar outro caminho ou
ficar indisponíveis.

Há também o modo rápido nativo do FFmpeg para operações que ele reproduz diretamente
(cortes, texto, cor, efeitos compatíveis e LUTs embutidas). Quando um efeito não tem
equivalente no grafo FFmpeg — incluindo as novas transições WebGL — o modo automático
usa o render fiel do editor.

## Menus e controles

- **Arquivo:** novo, abrir, abrir recente/último projeto, salvar, salvar como, exportar
  e gravar.
- **Editar:** desfazer/refazer e operações de edição da seleção.
- **Reprodução:** play/pause, parar, alternar os monitores de programa/origem e ir ao
  início ou fim da timeline.
- **Exibir:** configurações, tela cheia, ferramentas de desenvolvedor e recarregar a
  interface.
- **Ajuda:** atalhos e instruções do fluxo de edição.
- **Barra superior:** Novo, Abrir, Salvar, Desfazer/Refazer, IA Vídeo, Gravar, Exportar,
  Configurações e Ajuda.
- **Configurações:** APIs de busca, qualidade do preview, opções de exportação,
  salvamento automático, pastas e versões.

### Atalhos principais

| Tecla | Ação |
| --- | --- |
| `Espaço` | Reproduzir/pausar |
| `←` / `→` | Quadro anterior/próximo |
| `Shift + ←` / `Shift + →` | Voltar/avançar 1 segundo |
| `S` | Dividir no playhead |
| `V` / `C` | Seleção / faca |
| `F` | Ajustar zoom da timeline |
| `M` | Adicionar marcador |
| `Delete` | Excluir seleção |
| `Ctrl + C/X/V` | Copiar/recortar/colar |
| `Ctrl + D` | Duplicar |
| `Ctrl + Z/Y` | Desfazer/refazer |
| `Ctrl + S` | Salvar |
| `Ctrl + E` | Exportar |
| `I` / `O` | Marcar início/fim no monitor de origem |
| `R` | Gravar |
| `?` | Abrir ajuda |
| Roda / `Ctrl + roda` / `Shift + roda` | Rolar / zoom / rolagem horizontal |

## Requisitos

- Windows 10 ou 11, 64 bits.
- Node.js 20 ou superior para executar a partir do código e compilar.
- Conexão com a internet para baixar modelos de detecção na primeira utilização e para
  a busca online. O uso local do editor não exige essas buscas.
- ComfyUI e modelos compatíveis instalados para geração de vídeo por IA.

## Executar e compilar

### Executar o código-fonte

```bat
npm install
npm start
```

Também é possível iniciar com `run.bat`.

### Gerar o executável portátil

```bat
build.bat
```

O script verifica a sintaxe, executa `npm test` e chama o `electron-builder`. Para
compilar sem os testes modulares:

```bat
build.bat --skip-tests
```

Com as dependências já instaladas, os comandos equivalentes são:

```bat
npm run dist
npm run dist:dir
```

`dist` produz o executável portátil; `dist:dir` produz a pasta de aplicação
descompactada. Os resultados ficam em `dist/`.

### Testes

```bat
npm run check
npm test
```

`npm run check` verifica a sintaxe do renderer e dos efeitos. `npm test` executa os
testes de módulos, render offline, integração FFmpeg e render paralelo.

## Estrutura do repositório

```text
electron/                 Inicialização, IPC seguro e serviços nativos
electron/lib/              Projeto, caminhos, FFmpeg, exportação e vídeo por IA
renderer/index.html        Interface do editor
renderer/css/app.css       Estilos e miniaturas CSS das transições
renderer/js/engine/        Compositor, áudio, rastreio, preview e render offline
renderer/js/ui/            Timeline, biblioteca, inspector, painéis e modais
effects/video/             Efeitos visuais
effects/audio/             Efeitos WebAudio
effects/text/              Títulos e templates
effects/lut/                Looks de cor
effects/transition/        Transições por shader WebGL
assets/models/              Modelos baixados na primeira análise
assets/vendor/jeeliz/        Jeeliz e rede neural incluída
assets/sfx/                 Sons embutidos nos efeitos
config/                     Configuração dos modelos e geração de vídeo
docs/EFFECT_API.md           Contrato para criar efeitos próprios
tests/                      Testes modulares e mídias de teste
build.bat                    Build portátil para Windows
run.bat                      Inicialização rápida
```

## Licença

O campo `license` de [package.json](../package.json) declara MIT. Confira também as
licenças individuais de dependências, modelos e assets antes de redistribuí-los.
