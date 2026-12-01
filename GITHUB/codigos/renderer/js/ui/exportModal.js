import { bus } from '../core/bus.js';
import { $, escapeHtml, formatShort } from '../core/util.js';
import { openModal } from './modal.js';
import { showToast } from './toast.js';
import { renderFrames, encodeWav, timelineEnd } from '../engine/offline.js';

export function initExportModal(ctx) {
  const { api, state, player, init } = ctx;

  async function openExport() {
    // O export no processo principal usa o projeto salvo: salva antes de
    // medir a complexidade e de exportar, senão o MP4 fica desatualizado.
    try { await api.project.save(state.serialize()); } catch (e) { /* noop */ }
    let complexity = { complex: false, reasons: [] };
    try { complexity = await api.exporter.complexity(); } catch (e) { /* noop */ }
    const encoders = (init.ffmpeg && init.ffmpeg.encoders) || ['libx264'];
    let filePath = '';
    let running = false;
    let unsubs = [];

    const m = openModal({
      title: 'Exportar MP4',
      subtitle: 'Render offline quadro a quadro. Nada é gravado em tempo real: texto e efeitos são gerados pelo FFmpeg ou pelo compositor offline.',
      closeOnBackdrop: false,
      body: `
        <div class="grid2">
          <div>
            <label class="field"><span>Modo de render</span>
              <select class="input" id="exMode">
                <option value="parallel" selected>Web em paralelo (vários processos + junção no FFmpeg) — todos os efeitos</option>
                <option value="effects">Web em 1 processo (todos os efeitos, mais lento)</option>
                <option value="ffmpeg">Nativo FFmpeg (só cortes/texto/cor/LUT, o mais rápido)</option>
              </select>
            </label>
            <label class="field"><span>Arquivo de saída</span>
              <div class="row gap"><input class="input grow" id="exPath" placeholder="Escolha onde salvar o .mp4" readonly /><button class="btn" id="exBrowse">Escolher…</button></div>
            </label>
            <div class="grid2">
              <label class="field"><span>Qualidade (CRF — menor = melhor)</span><input class="input" id="exCrf" type="number" min="0" max="51" value="16" /></label>
              <label class="field"><span>Preset</span>
                <select class="input" id="exPreset">
                  ${['ultrafast', 'veryfast', 'fast', 'medium', 'slow'].map((p) => `<option value="${p}" ${p === 'medium' ? 'selected' : ''}>${p}</option>`).join('')}
                </select>
              </label>
            </div>
            <label class="field"><span>Encoder</span>
              <select class="input" id="exEncoder">
                <option value="auto">Automático (com fallback)</option>
                ${encoders.map((e) => `<option value="${e}">${e}</option>`).join('')}
              </select>
            </label>
            <label class="field"><span>Partes em paralelo (1–12)</span>
              <input class="input" id="exParts" type="number" min="1" max="12" value="4" />
            </label>
            <div class="hint" id="exSummary"></div>
          </div>
          <div>
            <div class="${complexity.complex ? 'warn-box' : 'ok-box'}" id="exComplex">
              ${complexity.complex
                ? 'Recursos que só o compositor reproduz: ' + escapeHtml(complexity.reasons.join(', ')) + '. Use Canvas offline para incluí-los (sem gravar a tela).'
                : 'Compatível com o render nativo do FFmpeg: texto, cor/grão/vinheta, LUTs, bloom, glitch, fades e áudio.'}
            </div>
            <div class="mt8" id="exProgressWrap" style="display:none">
              <div class="progress-big"><div id="exBar"></div></div>
              <div class="hint mt8" id="exStatus">Preparando…</div>
              <div class="prompt-box mt8" id="exLog" style="max-height:110px"></div>
            </div>
            <div class="hint mt8">Nenhum modo grava a tela. No <b>paralelo</b> a timeline é dividida em faixas: cada faixa roda num processo próprio (compositor, efeitos, textos, partículas, warps e <b>OfflineAudioContext</b>), codifica H.264 com WebCodecs e o FFmpeg emenda as partes sem recodificar. Mais partes = mais rápido até o limite de núcleos/GPU.</div>
          </div>
        </div>`,
      footer: `<button class="btn ghost" data-x="cancel">Fechar</button><button class="btn primary" data-x="start">Exportar</button>`,
    });

    const $body = m.body;
    const modeSel = $body.querySelector('#exMode');
    const pathIn = $body.querySelector('#exPath');
    const crfIn = $body.querySelector('#exCrf');
    const presetSel = $body.querySelector('#exPreset');
    const encSel = $body.querySelector('#exEncoder');
    const summary = $body.querySelector('#exSummary');
    const progressWrap = $body.querySelector('#exProgressWrap');
    const bar = $body.querySelector('#exBar');
    const statusEl = $body.querySelector('#exStatus');
    const logEl = $body.querySelector('#exLog');
    const startBtn = m.foot.querySelector('[data-x="start"]');
    const cancelBtn = m.foot.querySelector('[data-x="cancel"]');

    const dur = state.projectDuration();
    summary.textContent = `${state.width}×${state.height} · ${state.fps} fps · ${formatShort(dur)} · ${state.clips().length} clipes`;

    function log(line) {
      logEl.textContent += (logEl.textContent ? '\n' : '') + line;
      logEl.scrollTop = logEl.scrollHeight;
    }

    function setProgress(pct, text) {
      progressWrap.style.display = '';
      bar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      if (text) statusEl.textContent = text;
    }

    $body.querySelector('#exBrowse').addEventListener('click', async () => {
      const name = (state.project.name || 'video').replace(/[^\w\-. ]+/g, '_');
      const p = await api.dialog.saveFile({
        title: 'Salvar MP4',
        defaultPath: `${name}.mp4`,
        filters: [{ name: 'Vídeo MP4', extensions: ['mp4'] }],
      });
      if (p) {
        filePath = p.toLowerCase().endsWith('.mp4') ? p : p + '.mp4';
        pathIn.value = filePath;
      }
    });

    unsubs.push(api.on('export:progress', (d) => {
      if (!running) return;
      setProgress(d.progress || 0, `Exportando… ${d.progress || 0}% (${(d.time || 0).toFixed(1)}s / ${(d.total || dur).toFixed(1)}s)`);
    }));
    unsubs.push(api.on('export:log', (d) => { if (running && d.message) log(d.message); }));

    let activeStreamId = null;

    /**
     * Exportação com todos os efeitos: desenha a timeline no compositor real,
     * codifica H.264 via WebCodecs e envia os pedaços ao FFmpeg (main), que
     * junta com o áudio do WebAudio (efeitos de áudio e sons embutidos).
     */
    /**
     * Render RÁPIDO (offline): percorre a timeline quadro a quadro, sem
     * reprodução em tempo real. O áudio sai de um OfflineAudioContext e o
     * FFmpeg só remuxa/recodifica. 40 min de vídeo não levam 40 min.
     */
    async function effectsRender() {
      if (typeof window.VideoEncoder !== 'function' || typeof window.VideoFrame !== 'function') {
        throw new Error('WebCodecs (H.264) indisponível neste Electron.');
      }
      const W = Math.max(2, Math.round(Number(state.width) || 1920));
      const H = Math.max(2, Math.round(Number(state.height) || 1080));
      const fps = Math.max(1, Math.round(Number(state.fps) || 30));
      const total = Math.max(1 / fps, Math.ceil(timelineEnd(state) * fps) / fps);
      const prevW = ctx.compositor.W;
      const prevH = ctx.compositor.H;
      const prevQuality = player.quality;
      const prevAuto = player.autoQuality;
      player.pause();
      player.setAutoQuality(false);
      ctx.compositor.resize(W, H);
      player.invalidate();
      await new Promise((r) => requestAnimationFrame(r));
      let stream = null;
      let encoder = null;
      let encError = null;
      let cancelled = false;
      const pending = [];
      try {
        stream = await api.exporter.streamStart();
        activeStreamId = stream.id;
        const configs = [
          { codec: 'avc1.640028', width: W, height: H, bitrate: 26000000, framerate: fps, latencyMode: 'quality', avc: { format: 'annexb' } },
          { codec: 'avc1.4d0028', width: W, height: H, bitrate: 26000000, framerate: fps, latencyMode: 'quality', avc: { format: 'annexb' } },
          { codec: 'avc1.42E01E', width: W, height: H, bitrate: 18000000, framerate: fps, latencyMode: 'quality', avc: { format: 'annexb' } },
        ];
        let cfg = null;
        for (const c of configs) {
          try {
            const s = await VideoEncoder.isConfigSupported(c);
            if (s.supported) { cfg = c; break; }
          } catch (e) { /* tenta o próximo */ }
        }
        if (!cfg) throw new Error('Nenhum codificador H.264 compatível com WebCodecs.');
        encoder = new VideoEncoder({
          output: (chunk) => {
            const buf = new ArrayBuffer(chunk.byteLength);
            chunk.copyTo(buf);
            pending.push(api.exporter.streamChunk(stream.id, buf).catch((e) => { encError = e; }));
          },
          error: (e) => { encError = e; },
        });
        encoder.configure(cfg);

        setProgress(1, 'Renderizando o áudio (offline)…');
        let audioBytes = null;
        try {
          const buf = await ctx.audio.renderOffline(total, { sampleRate: 48000 });
          audioBytes = encodeWav(buf);
        } catch (e) {
          log('Áudio offline falhou (' + e.message + '). O vídeo será exportado sem áudio.');
        }

        setProgress(3, 'Renderizando quadros (fora do tempo real)…');
        const started = performance.now();
        const res = await renderFrames(ctx, {
          fps,
          duration: total,
          isCancelled: () => cancelled || !running,
          onFrame: async (canvas, t, i) => {
            if (encError) throw encError;
            const frame = new VideoFrame(canvas, { timestamp: Math.round(t * 1e6), duration: Math.round(1e6 / fps) });
            encoder.encode(frame, { keyFrame: i % Math.max(1, fps * 2) === 0 });
            frame.close();
            if (encoder.encodeQueueSize > 10) await new Promise((r) => setTimeout(r, 4));
          },
          onProgress: (pct, t, ms) => {
            setProgress(3 + Math.round(pct * 0.9), `Quadros ${pct}% — ${t.toFixed(1)}s / ${total.toFixed(1)}s (${(ms / 1000).toFixed(1)}s)`);
          },
        });
        if (cancelled || !running) throw new Error('Cancelado.');
        setProgress(94, 'Fechando o codificador H.264…');
        await encoder.flush();
        encoder.close();
        encoder = null;
        await Promise.all(pending);
        if (encError) throw encError;
        const elapsed = (performance.now() - started) / 1000;
        log(`Render offline: ${res.frames} quadros em ${elapsed.toFixed(1)}s (${(total / Math.max(0.001, elapsed)).toFixed(2)}× o tempo real).`);
        setProgress(96, 'Montando o MP4 com FFmpeg…');
        const out = await api.exporter.streamFinish(stream.id, {
          filePath,
          audio: audioBytes || undefined,
          audioExt: '.wav',
          fps,
          total,
          crf: Number(crfIn.value) || 16,
          preset: presetSel.value,
          encoder: encSel.value,
          width: W,
          height: H,
        });
        activeStreamId = null;
        stream = null;
        return { ...out, width: W, height: H, fps };
      } finally {
        cancelled = true;
        try { if (encoder) encoder.close(); } catch (e) { /* noop */ }
        try { if (stream) await api.exporter.streamCancel(stream.id); } catch (e) { /* noop */ }
        activeStreamId = null;
        player.setAutoQuality(prevAuto);
        player.setQuality(prevQuality);
        try { ctx.compositor.resize(prevW, prevH); } catch (e) { /* noop */ }
        player.invalidate();
      }
    }



    /**
     * Pré-cálculo do rastreio: para cada vídeo sem catálogo, roda a análise de
     * rostos UMA vez e guarda em disco. O render depois só lê as posições,
     * sem MediaPipe nem warp sendo calculado quadro a quadro.
     */
    async function precomputeTracking() {
      if (!ctx.catalog) return;
      const videos = state.project.media.filter((m) => m && m.kind === 'video');
      for (const m of videos) {
        if (ctx.catalog.has(m.id)) continue;
        setProgress(1, 'Pré-calculando rastreio de ' + m.name + ' (uma vez só)…');
        log('Analisando rostos de ' + m.name + ' para deixar o render rápido…');
        try { await ctx.catalog.build(m.id); } catch (e) { log('Rastreio de ' + m.name + ' falhou: ' + e.message); }
      }
    }

    async function start() {
      if (running) return;
      if (!filePath) {
        const name = (state.project.name || 'video').replace(/[^\w\-. ]+/g, '_');
        filePath = await api.dialog.saveFile({
          title: 'Salvar MP4',
          defaultPath: `${name}.mp4`,
          filters: [{ name: 'Vídeo MP4', extensions: ['mp4'] }],
        });
        if (!filePath) { showToast('Escolha um arquivo de saída.', 'warn'); return; }
        if (!filePath.toLowerCase().endsWith('.mp4')) filePath += '.mp4';
        pathIn.value = filePath;
      }
      running = true;
      startBtn.disabled = true;
      logEl.textContent = '';
      setProgress(1, 'Iniciando…');
      try {
        try { await api.project.save(state.serialize()); } catch (e) { log('Aviso: não foi possível salvar o projeto antes de exportar.'); }
        try { await precomputeTracking(); } catch (e) { log('Aviso: pré-cálculo de rastreio: ' + e.message); }
        let result;
        if (modeSel.value === 'parallel') {
          try {
            result = await api.exporter.parallel({
              filePath,
              crf: Number(crfIn.value) || 16,
              preset: presetSel.value,
              encoder: encSel.value,
              parts: Math.max(1, Math.min(12, Number($body.querySelector('#exParts').value) || 4)),
            });
            setProgress(100, `Concluído (${result.parts || 1} partes em paralelo)`);
          } catch (e) {
            if (!running) { log('Cancelado.'); return; }
            log('Render paralelo falhou (' + e.message + '). Caindo para um processo só…');
            result = await effectsRender();
            setProgress(100, 'Concluído (compositor web)');
          }
        } else if (modeSel.value === 'ffmpeg') {
          try {
            result = await api.exporter.start({
              mode: 'ffmpeg',
              filePath,
              crf: Number(crfIn.value) || 16,
              preset: presetSel.value,
              encoder: encSel.value,
            });
            setProgress(100, `Concluído (${result.encoder})`);
          } catch (e) {
            if (!running) { log('Cancelado.'); return; }
            log('Render nativo falhou (' + e.message + '). Usando o compositor offline…');
            result = await effectsRender();
            setProgress(100, 'Concluído (compositor offline)');
          }
        } else {
          result = await effectsRender();
          setProgress(100, 'Concluído (compositor offline)');
        }
        const sizeMb = result.size ? (result.size / (1024 * 1024)).toFixed(2) + ' MB' : '';
        log(`Arquivo: ${result.filePath} ${sizeMb}`);
        showToast('Exportação concluída: ' + result.filePath, 'success', 7000);
        m.setFooter(`<button class="btn ghost" data-x="folder">Abrir pasta</button><button class="btn ghost" data-x="cancel">Fechar</button><button class="btn primary" data-x="again">Exportar de novo</button>`);
        m.foot.querySelector('[data-x="folder"]').onclick = () => api.showItem(result.filePath);
        m.foot.querySelector('[data-x="cancel"]').onclick = () => m.close();
        m.foot.querySelector('[data-x="again"]').onclick = () => { running = false; startBtn.disabled = false; start(); };
      } catch (e) {
        running = false;
        startBtn.disabled = false;
        setProgress(0, 'Falhou: ' + e.message);
        log(String(e.message || e));
        showToast('Exportação falhou: ' + e.message, 'error', 8000);
      }
    }

    startBtn.addEventListener('click', () => start());
    cancelBtn.addEventListener('click', () => {
      if (running) {
        try { api.exporter.parallelCancel(); } catch (e) { /* noop */ }
        try { api.exporter.cancel(); } catch (e) { /* noop */ }
        try { if (activeStreamId) api.exporter.streamCancel(activeStreamId); } catch (e) { /* noop */ }
        activeStreamId = null;
        try { player.pause(); } catch (e) { /* noop */ }
        running = false;
        statusEl.textContent = 'Cancelado.';
        startBtn.disabled = false;
      } else m.close();
    });
    m.root.addEventListener('click', (e) => { if (e.target === m.root) m.close(); });
    const oldClose = m.close;
    m.close = () => {
      if (running) {
        try { api.exporter.parallelCancel(); } catch (err) { /* noop */ }
        try { api.exporter.cancel(); } catch (err) { /* noop */ }
        try { if (activeStreamId) api.exporter.streamCancel(activeStreamId); } catch (err) { /* noop */ }
        activeStreamId = null;
        try { player.pause(); } catch (err) { /* noop */ }
        running = false;
      }
      for (const u of unsubs) { try { u(); } catch (err) { /* noop */ } }
      unsubs = [];
      oldClose();
    };
    m.modal.querySelector('.modal-close').onclick = () => m.close();

    modeSel.addEventListener('change', () => {
      const live = modeSel.value === 'live';
      $body.querySelector('#exComplex').className = live ? 'ok-box' : 'warn-box';
    });
  }

  ctx.openExport = openExport;
}
