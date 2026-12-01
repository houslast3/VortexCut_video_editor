import { $, formatShort } from '../core/util.js';
import { openModal } from './modal.js';
import { showToast } from './toast.js';
import { addMediaClip } from './actions.js';

function pickMime() {
  const list = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  for (const m of list) {
    try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) { /* noop */ }
  }
  return '';
}

export function initRecordModal(ctx) {
  const { api, state } = ctx;

  async function openRecord() {
    let stream = null;
    let recorder = null;
    let chunks = [];
    let startedAt = 0;
    let timer = null;

    const m = openModal({
      title: 'Gravar tela / câmera',
      subtitle: 'Grave a tela (com áudio do sistema) ou a webcam e envie direto para a timeline.',
      body: `
        <div class="grid2">
          <div>
            <label class="field"><span>Fonte</span>
              <select class="input" id="recSource">
                <option value="screen">Tela do computador</option>
                <option value="camera">Câmera (webcam)</option>
              </select>
            </label>
            <label class="toggle"><input type="checkbox" id="recMic" checked /> Capturar microfone</label>
            <div class="row gap mt8">
              <button class="btn primary" id="recStart">● Iniciar gravação</button>
              <button class="btn ghost" id="recStop" disabled>■ Parar e importar</button>
            </div>
            <div class="hint mt8" id="recStatus">Escolha a fonte e clique em iniciar. Na tela, escolha a janela/monitor.</div>
            <div class="hint mt8" id="recTime">00:00</div>
          </div>
          <div>
            <video id="recPreview" class="record-preview" autoplay muted playsinline></video>
          </div>
        </div>`,
      footer: `<span class="hint" id="recFoot"></span><span class="grow"></span><button class="btn ghost" data-x="close">Fechar</button>`,
    });

    const preview = m.body.querySelector('#recPreview');
    const statusEl = m.body.querySelector('#recStatus');
    const timeEl = m.body.querySelector('#recTime');
    const startBtn = m.body.querySelector('#recStart');
    const stopBtn = m.body.querySelector('#recStop');
    const sourceSel = m.body.querySelector('#recSource');
    const micCb = m.body.querySelector('#recMic');

    async function cleanup() {
      clearInterval(timer);
      timer = null;
      if (recorder && recorder.state !== 'inactive') {
        try { recorder.stop(); } catch (e) { /* noop */ }
      }
      if (stream) {
        for (const t of stream.getTracks()) { try { t.stop(); } catch (e) { /* noop */ } }
        stream = null;
      }
      preview.srcObject = null;
    }

    function sizeStop() {
      stopBtn.disabled = !(recorder && recorder.state === 'recording');
      startBtn.disabled = recorder && recorder.state === 'recording';
      sourceSel.disabled = recorder && recorder.state === 'recording';
      micCb.disabled = recorder && recorder.state === 'recording';
    }

    startBtn.addEventListener('click', async () => {
      try {
        statusEl.textContent = 'Solicitando permissão...';
        const mic = micCb.checked;
        if (sourceSel.value === 'camera') {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
            audio: mic,
          });
        } else {
          const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
          if (mic) {
            try {
              const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
              for (const t of micStream.getAudioTracks()) display.addTrack(t);
            } catch (e) { /* mic opcional */ }
          }
          stream = display;
        }
        if (!stream) throw new Error('Nenhum stream disponível.');
        preview.srcObject = stream;
        preview.play().catch(() => {});
        const mime = pickMime();
        const aTracks = stream.getAudioTracks();
        recorder = new MediaRecorder(stream, {
          mimeType: mime || undefined,
          videoBitsPerSecond: 9000000,
          audioBitsPerSecond: aTracks.length ? 160000 : undefined,
        });
        chunks = [];
        recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
        recorder.onstop = async () => {
          const blob = new Blob(chunks, { type: (mime || 'video/webm').split(';')[0] });
          cleanup();
          sizeStop();
          if (!blob.size) { statusEl.textContent = 'Gravação vazia.'; return; }
          statusEl.textContent = 'Convertendo e importando para o projeto...';
          try {
            const bytes = new Uint8Array(await blob.arrayBuffer());
            const media = await api.recorder.save(bytes, { importToProject: true, name: 'Gravação ' + new Date().toLocaleTimeString('pt-BR') });
            state.upsertMedia(media);
            ctx.bus && ctx.bus.emit('media:changed', {});
            addMediaClip(ctx, media, state.playhead, null, { useRange: false });
            showToast('Gravação importada e adicionada na timeline.', 'success', 6000);
            statusEl.textContent = 'Gravação salva e adicionada na timeline.';
            m.close();
          } catch (e) {
            statusEl.textContent = 'Falha ao importar gravação: ' + e.message;
            showToast('Falha na gravação: ' + e.message, 'error', 7000);
          }
        };
        recorder.start(700);
        startedAt = Date.now();
        timer = setInterval(() => {
          const s = Math.floor((Date.now() - startedAt) / 1000);
          timeEl.textContent = formatShort(s);
        }, 250);
        statusEl.textContent = 'Gravando...';
        sizeStop();
      } catch (e) {
        statusEl.textContent = 'Falha ao gravar: ' + e.message;
        showToast('Falha ao gravar: ' + e.message, 'error', 7000);
        cleanup();
        sizeStop();
      }
    });

    stopBtn.addEventListener('click', () => {
      if (recorder && recorder.state === 'recording') {
        statusEl.textContent = 'Finalizando gravação...';
        recorder.stop();
      }
    });

    m.foot.querySelector('[data-x="close"]').onclick = () => { cleanup(); m.close(); };
    m.modal.querySelector('.modal-close').onclick = () => { cleanup(); m.close(); };
    const prevClose = m.close;
    m.close = () => { cleanup(); prevClose(); };
  }

  ctx.openRecord = openRecord;
}
