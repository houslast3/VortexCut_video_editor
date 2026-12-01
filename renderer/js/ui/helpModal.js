import { openModal } from './modal.js';

const SHORTCUTS = [
  ['Espaço', 'Reproduzir / pausar'],
  ['← / →', 'Frame anterior / próximo'],
  ['Shift + ← / →', 'Voltar / avançar 1 segundo'],
  ['Home / End', 'Início / fim da timeline'],
  ['S', 'Dividir clipes no playhead'],
  ['V', 'Ferramenta seleção'],
  ['C', 'Ferramenta faca (razor)'],
  ['F', 'Ajustar zoom da timeline'],
  ['+ / -', 'Zoom da timeline'],
  ['M', 'Adicionar marcador'],
  ['Delete / Backspace', 'Excluir seleção'],
  ['Ctrl + C / X / V', 'Copiar / recortar / colar'],
  ['Ctrl + D', 'Duplicar seleção'],
  ['Ctrl + A', 'Selecionar todos os clipes'],
  ['Ctrl + Z / Ctrl + Y', 'Desfazer / refazer'],
  ['Ctrl + S / Ctrl+Shift+S', 'Salvar / salvar como'],
  ['Ctrl + N / Ctrl + O', 'Novo / abrir projeto'],
  ['Ctrl + E', 'Exportar MP4'],
  ['Roda do mouse', 'Rolar a timeline para cima / baixo'],
  ['Ctrl + roda', 'Zoom (aproximar / afastar) a timeline'],
  ['Shift + roda', 'Rolar a timeline para os lados'],
  ['R', 'Gravar tela ou câmera'],
  ['Esc', 'Limpar seleção / fechar menus'],
  ['?', 'Esta ajuda'],
];

export function initHelpModal(ctx) {
  function openHelp() {
    const rows = SHORTCUTS.map(([k, d]) => `<tr><td><kbd>${k}</kbd></td><td>${d}</td></tr>`).join('');
    const m = openModal({
      title: 'Ajuda e atalhos',
      subtitle: 'Fluxo rápido: importe/busque mídia, marque o intervalo na prévia da biblioteca, arraste para a timeline e exporte.',
      body: `
        <div class="grid2">
          <div>
            <table class="shortcut-table">${rows}</table>
          </div>
          <div>
            <div class="insp-section"><div class="sec-head"><span>Camadas e efeitos</span></div><div class="sec-body hint" style="line-height:1.75">
              Faixas de vídeo compõem de baixo para cima. Faixas <b>FX</b> e <b>LUT</b> afetam tudo que está abaixo delas naquele instante.
              Arraste um efeito da aba Efeitos para uma faixa FX, ou clique nele com um clipe selecionado para aplicar no clipe.
              <br><br>
              Overlays (PNG transparente, outro vídeo, GIF) vão em faixas de vídeo superiores. Use Opacidade e Mesclagem (multiplicar, adicionar, tela...).
            </div></div>
            <div class="insp-section"><div class="sec-head"><span>Rastreio e IA</span></div><div class="sec-body hint" style="line-height:1.75">
              O rastreio usa <b>MediaPipe</b> (rosto com 478 landmarks, mãos e pose) e o <b>Jeeliz</b> para a rotação 3D da cabeça.
              No painel Rastreio você detecta os rostos do vídeo e aplica no efeito selecionado; o botão <b>Recortar fundo</b> liga a
              segmentação selfie do MediaPipe, que separa a pessoa do fundo em cada quadro.
              <br><br>
              Crie qualquer efeito colando código na janela <b>Criar efeito</b>; use o prompt pronto para pedir a uma IA externa.
            </div></div>
            <div class="insp-section"><div class="sec-head"><span>Áudio</span></div><div class="sec-body hint" style="line-height:1.75">
              Clipes de vídeo e áudio têm volume, fade in/out e efeitos de áudio empilháveis. Todo efeito de áudio tem o slider
              <b>Força / Volume</b> na plaquinha do efeito. Em qualquer efeito dá para abrir <b>Editar áudio</b>, carregar um som do PC
              (ou arrastar da aba Mídia), ajustar início/fim e salvar: o áudio volta sempre que aquele efeito for usado.
              O visualizador no rodapé do preview mostra o espectro em tempo real.
            </div></div>
          </div>
        </div>`,
      footer: `<button class="btn primary" data-x="close">Entendi</button>`,
    });
    m.foot.querySelector('[data-x="close"]').onclick = () => m.close();
  }

  ctx.openHelp = openHelp;
}
