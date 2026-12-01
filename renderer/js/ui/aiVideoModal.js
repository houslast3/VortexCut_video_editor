import { escapeHtml } from '../core/util.js';
import { openModal } from './modal.js';
import { showToast } from './toast.js';

const RES = [
  { id: 'auto', label: 'Automático — mesmo formato do projeto (recomendado)' },
  { id: '768x448', w: 768, h: 448, label: 'Paisagem 768×448' },
  { id: '448x768', w: 448, h: 768, label: 'Retrato 448×768 (TikTok/Reels)' },
  { id: '1024x576', w: 1024, h: 576, label: 'Detalhado 1024×576' },
  { id: '576x1024', w: 576, h: 1024, label: 'Detalhado em pé 576×1024' },
];

const NEG_DEFAULT = 'blurry, low quality, distorted face, deformed, extra limbs, duplicate person, text, watermark, subtitles, jpeg artifacts';

/**
 * Resolução de geração no MESMO formato do projeto.
 * Gerar em paisagem (768×448) um projeto em pé esticava o rosto na entrada do
 * modelo — uma das razões do resultado sair deformado.
 */
function autoRes(width, height, budget = 768 * 448) {
  const pw = Math.max(16, Number(width) || 1920);
  const ph = Math.max(16, Number(height) || 1080);
  const k = Math.sqrt(budget / (pw * ph));
  const r32 = (v) => Math.max(256, Math.round(v / 32) * 32);
  return { w: r32(pw * k), h: r32(ph * k) };
}

/**
 * Frame do playhead em RESOLUÇÃO CHEIA.
 * O canvas do preview roda em 540p: mandar esse quadro para o LTX entregava uma
 * imagem borrada e a geração saía cheia de artefato.
 */
function captureFrame(ctx, state) {
  const comp = ctx.compositor;
  const canvas = document.getElementById('previewCanvas');
  if (!canvas) return '';
  if (!comp) return canvas.toDataURL('image/png');
  const prevW = comp.W;
  const prevH = comp.H;
  const proj = Math.max(409600, (Number(state.width) || 1920) * (Number(state.height) || 1080));
  const target = autoRes(state.width, state.height, Math.min(1920 * 1080, proj));
  try {
    comp.resize(target.w, target.h);
    comp.render(state.playhead, { playing: false });
    return canvas.toDataURL('image/png');
  } catch (e) {
    return '';
  } finally {
    try {
      comp.resize(prevW, prevH);
      comp.render(state.playhead, { playing: false });
    } catch (e) { /* noop */ }
  }
}

/** Estilos que entram como sufixo no prompt (LTX entende melhor em inglês). */
const STYLES = [
  { id: 'fiel', label: 'Continuar a cena (natural)', suffix: '', ptSuffix: '' },
  {
    id: 'comico',
    label: 'Cômico e exagerado',
    suffix: 'comical, exaggerated cartoon physics, rubber-hose animation, expressive funny facial expressions, silly fast movement',
    ptSuffix: 'cômico, exagerado, animação elástica de desenho animado, expressões faciais engraçadas e caricatas, movimento rápido e absurdo',
  },
  {
    id: 'caotico',
    label: 'Caos total',
    suffix: 'absurd slapstick comedy, everything exploding, chaotic fast camera work, saturated colors, over-the-top energy',
    ptSuffix: 'comédia pastelão absurda, tudo explodindo, câmera caótica e rápida, cores saturadas, energia exagerada',
  },
  {
    id: 'cinema',
    label: 'Cinemático',
    suffix: 'cinematic, filmic lighting, shallow depth of field, slow smooth camera move',
    ptSuffix: 'cinematográfico, iluminação de cinema, profundidade de campo curta, câmera lenta e suave',
  },
];

/**
 * Clipe de vídeo de BASE que está sob o tempo pedido — é ele que forneceu o
 * frame para o LTX. A faixa mais ao fundo (índice maior na lista de trilhas)
 * ganha de um overlay por cima.
 */
function sourceClipAt(state, t) {
  const tracks = (state.project && state.project.tracks) || [];
  let best = null;
  for (let i = 0; i < tracks.length; i++) {
    const track = tracks[i];
    if (track.type !== 'video' || track.hidden) continue;
    for (const c of track.clips || []) {
      if (!c.enabled || c.type === 'text' || !c.mediaId) continue;
      if (t < c.start - 0.001 || t >= c.start + c.duration) continue;
      const media = state.media(c.mediaId);
      const score = (media && media.kind === 'video' ? 100 : 0) + i;
      if (!best || score > best.score) best = { clip: c, trackId: track.id, score };
    }
  }
  return best;
}

/** Ponto onde o vídeo gerado entra: o FIM do clipe que está no playhead. */
function insertPointFor(state, t) {
  const base = sourceClipAt(state, t);
  return base ? { at: base.clip.start + base.clip.duration, base } : { at: t, base: null };
}

function promptForExternal(text, duration, w, h) {
  return [
    text.trim(),
    '',
    '---',
    'Gere um vídeo de ' + duration.toFixed(1) + 's em ' + w + 'x' + h + ', 24 fps, movimento de câmera suave,',
    'sem texto, sem marca d\'água, sem legendas, continuando naturalmente a cena.',
  ].join('\n');
}

export function initAiVideoModal(ctx) {
  const { api, state, player } = ctx;
  let status = null;
  let profile = null;

  async function refreshStatus(next) {
    if (next) profile = next;
    try { status = await api.videoai.status(profile || undefined); } catch (e) { status = null; }
    if (status && status.variant) profile = status.variant;
    return status;
  }

  function statusHtml() {
    if (!status) return '<div class="hint">Não foi possível consultar o ComfyUI.</div>';
    const rows = [];
    const v = (status.variants || []).find((x) => x.id === status.variant);
    rows.push(`<div>Modelo: <b>${escapeHtml(v ? v.label : status.model)}</b></div>`);
    rows.push(`<div>ComfyUI: <b>${status.comfyAlive ? 'online' : 'offline'}</b> · <span class="hint">${escapeHtml(status.comfyUrl || '')}</span></div>`);
    if (status.comfyPath) rows.push(`<div class="hint">Pasta local de modelos: ${escapeHtml(status.comfyPath)}</div>`);
    if (status.comfyRemote) rows.push('<div class="hint">Servidor remoto: instale os modelos diretamente no computador do ComfyUI; esta tela não consegue verificar os arquivos remotos.</div>');
    if (status.comfyRemote) {
      rows.push('<div>Modelos: <b>verifique no servidor remoto</b></div>');
    } else if (status.modelsMissing && status.modelsMissing.length) {
      rows.push(`<div style="color:#ffb86b">Falta baixar: ${status.modelsMissing.map((m) => escapeHtml(m.file)).join(', ')}</div>`);
    } else {
      rows.push('<div>Modelos: <b>ok</b></div>');
    }
    if (status.audio && status.comfyRemote) {
      rows.push(`<div>Áudio: <b>verifique no servidor remoto</b> <span class="hint">— ${escapeHtml(status.audio.label || 'efeitos sonoros sincronizados')}</span></div>`);
    } else if (status.audio) {
      rows.push(`<div>Áudio: <b>${status.audioReady ? 'pronto' : 'falta baixar (~4,5 GB)'}</b> <span class="hint">— ${escapeHtml(status.audio.label || 'efeitos sonoros sincronizados')}</span></div>`);
    }
    if (v && v.note) rows.push(`<div class="hint">${escapeHtml(v.note)}</div>`);
    rows.push(`<div class="hint">${escapeHtml(status.gpuHint || '')}</div>`);
    if (!status.comfyFound && !status.comfyRemote) {
      rows.push('<div style="margin-top:6px">Instale o ComfyUI (comfy.org/download) e rode no projeto:<br><code>node scripts/setup-ltx.mjs --comfy "C:\\ComfyUI"</code></div>');
    }
    return rows.join('');
  }

  async function openComfyConfig() {
    let config;
    try { config = await api.videoai.config(); } catch (e) {
      showToast('Não foi possível carregar a configuração do ComfyUI: ' + e.message, 'error');
      return;
    }
    const modal = openModal({
      title: 'Conectar ao ComfyUI',
      subtitle: 'Use o servidor local desta máquina ou um endereço da sua rede local.',
      size: 'wide',
      body: `
        <div class="grid2">
          <label class="field" style="grid-column:1/-1"><span>Endereço do ComfyUI</span>
            <input class="input" id="comfyUrl" type="url" value="${escapeHtml(config.comfyUrl || 'http://127.0.0.1:8188')}" placeholder="http://127.0.0.1:8188" />
            <span class="hint">Neste computador: http://127.0.0.1:8188. Outro computador: http://IP-DA-REDE:8188.</span>
          </label>
          <label class="field" style="grid-column:1/-1"><span>Pasta ComfyUI nesta máquina (opcional)</span>
            <input class="input" id="comfyPath" value="${escapeHtml(config.comfyPath || '')}" placeholder="C:\\ComfyUI" />
            <span class="hint">Necessária para iniciar o servidor local e baixar modelos aqui. Para servidor remoto, instale os modelos na própria máquina remota.</span>
          </label>
          <label class="field" style="grid-column:1/-1;display:flex;align-items:center;gap:8px">
            <input type="checkbox" id="comfyAutoStart"${config.autoStart !== false ? ' checked' : ''} />
            <span style="margin:0">Iniciar automaticamente quando o endereço for local</span>
          </label>
        </div>
        <div class="hint" style="margin-top:10px;line-height:1.6">
          Para aceitar conexões de outro computador, inicie o ComfyUI com <code>python main.py --listen 0.0.0.0 --port 8188</code> e permita a porta 8188 apenas na rede local pelo firewall.
          No VortexCut, informe o IP real do servidor, por exemplo <code>http://192.168.1.25:8188</code> — não use <code>0.0.0.0</code> como destino.
          Não exponha o ComfyUI diretamente à internet.
        </div>
        <div class="hint" id="comfyConfigStatus" role="status" style="margin-top:8px"></div>
      `,
      footer: '<button class="btn ghost" data-act="cancel">Cancelar</button><button class="btn primary" data-act="save">Salvar e testar conexão</button>',
    });
    modal.foot.querySelector('[data-act="cancel"]').addEventListener('click', () => modal.close());
    modal.foot.querySelector('[data-act="save"]').addEventListener('click', async (event) => {
      const button = event.currentTarget;
      const info = modal.body.querySelector('#comfyConfigStatus');
      const rawUrl = modal.body.querySelector('#comfyUrl').value.trim();
      let endpoint;
      try {
        endpoint = new URL(rawUrl);
        if (!['http:', 'https:'].includes(endpoint.protocol) || !endpoint.hostname || endpoint.username || endpoint.password || endpoint.search || endpoint.hash || endpoint.hostname === '0.0.0.0') {
          throw new Error('Use um endereço HTTP(S) válido, sem credenciais, e informe o IP real do servidor.');
        }
      } catch (e) {
        info.textContent = e instanceof TypeError ? 'Endereço inválido. Exemplo: http://127.0.0.1:8188.' : e.message;
        return;
      }
      const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(endpoint.hostname.toLowerCase());
      button.disabled = true;
      info.textContent = 'Salvando e verificando /system_stats…';
      try {
        await api.videoai.saveConfig({
          comfyUrl: rawUrl,
          comfyPath: modal.body.querySelector('#comfyPath').value.trim(),
          autoStart: local && modal.body.querySelector('#comfyAutoStart').checked,
        });
        await refreshStatus();
        info.textContent = status && status.comfyAlive
          ? 'Conexão estabelecida com o ComfyUI.'
          : `Configuração salva, mas ${status && status.comfyUrl ? status.comfyUrl : rawUrl} não respondeu. Verifique o endereço, o ComfyUI e o firewall.`;
        const statusEl = document.getElementById('aiStatus');
        if (statusEl) statusEl.innerHTML = statusHtml();
        if (status && status.comfyAlive) {
          showToast('ComfyUI conectado.', 'success');
          modal.close();
        } else {
          showToast('Configuração salva; ComfyUI ainda offline.', 'warn');
        }
      } catch (e) {
        info.textContent = 'Falha ao salvar ou testar: ' + e.message;
        showToast('Falha ao configurar ComfyUI: ' + e.message, 'error');
      } finally {
        if (!modal.closed) button.disabled = false;
      }
    });
  }

  async function openAiVideo() {
    await refreshStatus();
    const startAt = state.playhead;
    const insert = insertPointFor(state, startAt);
    const defaultDur = 5;
    const m = openModal({
      title: 'Criar vídeo com IA (LTX-Video)',
      subtitle: 'Parte do frame exato do playhead, gera em segundo plano e reserva o espaço na timeline.',
      size: 'wide',
      closeOnBackdrop: false,
      body: `
        <div id="aiStatus" class="card" style="padding:10px 12px;margin-bottom:10px;font-size:12px;line-height:1.7">${statusHtml()}</div>
        <div class="grid2">
          <label class="field" style="grid-column:1/-1"><span>O que acontece no vídeo</span>
            <textarea class="input" id="aiPrompt" rows="5" placeholder="Ex.: she turns to the camera and jumps scared, her head inflates like a balloon, the room starts shaking"></textarea>
            <span class="hint">O LTX entende português, mas prompts em inglês saem mais nítidos (o codificador de texto é treinado em inglês).</span>
          </label>
          <label class="field"><span>Modelo</span>
            <select class="input" id="aiModel">${((status && status.variants) || []).map((v) => `<option value="${v.id}"${status && v.id === status.variant ? ' selected' : ''}>${escapeHtml(v.label)}</option>`).join('') || '<option value="quality">LTX-Video 13B</option>'}</select>
          </label>
          <label class="field"><span>Estilo</span>
            <select class="input" id="aiStyle">${STYLES.map((s) => `<option value="${s.id}">${s.label}</option>`).join('')}</select>
          </label>
          <label class="field"><span>Duração (s)</span><input class="input" id="aiDuration" type="number" min="1" max="15" step="0.5" value="${defaultDur}" /></label>
          <label class="field"><span>Resolução</span>
            <select class="input" id="aiRes">${RES.map((r) => `<option value="${r.id}">${escapeHtml(r.label)}</option>`).join('')}</select>
          </label>
          <label class="field"><span>Passos</span>
            <select class="input" id="aiSteps">
              ${[8, 12, 16, 24].map((s) => `<option value="${s}"${s === ((status && status.steps) || 8) ? ' selected' : ''}>${s}${s === 8 ? ' — padrão do modelo destilado' : s === 12 ? ' — mais detalhe' : s === 16 ? ' — qualidade' : ' — máximo (lento)'}</option>`).join('')}
            </select>
          </label>
          <label class="field" style="grid-column:1/-1;display:flex;align-items:center;gap:8px">
            <input type="checkbox" id="aiAudio"${status && status.audioReady ? ' checked' : ' disabled'} />
            <span style="margin:0">Gerar áudio junto — efeitos sonoros sincronizados com a imagem (MMAudio)</span>
          </label>
          <label class="field"><span id="aiStrengthVal">Fidelidade ao frame: 100%</span>
            <input class="input" id="aiStrength" type="range" min="0.6" max="1" step="0.05" value="1" />
          </label>
          <label class="field"><span>Semente (-1 = aleatória)</span><input class="input" id="aiSeed" type="number" value="-1" /></label>
        </div>
        <details style="margin-top:6px"><summary class="hint">Prompt negativo (avançado)</summary>
          <textarea class="input" id="aiNegative" rows="3" style="margin-top:6px">${escapeHtml(NEG_DEFAULT)}</textarea>
        </details>
        <div class="hint" id="aiInfo" style="margin-top:8px">${insert.base
    ? `O frame sai do clipe em ${startAt.toFixed(2)}s e o vídeo gerado entra em <b>${insert.at.toFixed(2)}s</b>, logo depois dele.`
    : `O vídeo entra em <b>${insert.at.toFixed(2)}s</b>.`} O que vier depois é cortado nesse ponto e empurrado para depois do vídeo IA; música e efeitos sonoros só se deslocam inteiros.</div>
        <div class="hint" id="aiSetupInfo" style="margin-top:8px"></div>
      `,
      footer: `
        <button class="btn ghost" id="aiCopy">Copiar prompt para IA</button>
        <button class="btn ghost" id="aiConfig">Conectar ComfyUI</button>
        <button class="btn ghost" id="aiSetup">Instalar modelos</button>
        <button class="btn primary" id="aiGenerate">Gerar vídeo</button>
      `,
    });

    m.body.querySelector('#aiPrompt').focus();

    const chosenRes = () => {
      const raw = m.body.querySelector('#aiRes').value || 'auto';
      if (raw === 'auto') return autoRes(state.width, state.height);
      const [w, h] = raw.split('x').map(Number);
      return { w: w || 768, h: h || 448 };
    };

    const strengthInput = m.body.querySelector('#aiStrength');
    const strengthLabel = m.body.querySelector('#aiStrengthVal');
    strengthInput.addEventListener('input', () => {
      strengthLabel.textContent = `Fidelidade ao frame: ${Math.round(Number(strengthInput.value) * 100)}%`;
    });

    m.foot.querySelector('#aiConfig').addEventListener('click', openComfyConfig);
    m.body.querySelector('#aiModel').addEventListener('change', async (e) => {
      const next = e.target.value;
      await refreshStatus(next);
      const el = m.body.querySelector('#aiStatus');
      if (el) el.innerHTML = statusHtml();
      const steps = m.body.querySelector('#aiSteps');
      if (steps && status && status.steps) steps.value = String(status.steps);
    });

    m.foot.querySelector('#aiCopy').addEventListener('click', async () => {
      const prompt = m.body.querySelector('#aiPrompt').value.trim();
      if (!prompt) { showToast('Escreva o prompt primeiro.', 'warn'); return; }
      const dur = Math.max(1, Number(m.body.querySelector('#aiDuration').value) || 5);
      const { w, h } = chosenRes();
      try {
        await navigator.clipboard.writeText(promptForExternal(prompt, dur, w, h));
        showToast('Prompt copiado. Cole na IA externa e use o vídeo gerado.', 'success');
      } catch (e) { showToast('Não foi possível copiar.', 'error'); }
    });

    m.foot.querySelector('#aiSetup').addEventListener('click', async () => {
      const info = m.body.querySelector('#aiSetupInfo');
      const missing = (status && status.modelsMissing) || [];
      if (!missing.length) { showToast('Modelos já estão instalados.', 'info'); return; }
      const sizeGb = missing.reduce((acc, m) => acc + (Number(m.size) || 0), 0) / 1e9;
      info.innerHTML = `Baixando modelos… ${sizeGb ? `≈${sizeGb.toFixed(1)} GB. ` : ''}Isso pode levar um tempo. Você pode continuar editando.`;
      const off = api.on('videoai:setup', (s) => {
        if (!s) return;
        const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
        info.innerHTML = `Baixando <b>${escapeHtml(s.file || '')}</b> — ${pct}%`;
        if (s.status === 'done') { info.innerHTML = 'Modelo concluído: ' + escapeHtml(s.file || ''); refreshStatus().then(() => { const el = document.getElementById('aiStatus'); if (el) el.innerHTML = statusHtml(); }); }
      });
      try {
        const r = await api.videoai.setup(null, m.body.querySelector('#aiModel').value || undefined);
        showToast(r && r.busy ? 'Download já em andamento.' : 'Modelos LTX-Video instalados.', 'success');
        await refreshStatus();
        const el = document.getElementById('aiStatus');
        if (el) el.innerHTML = statusHtml();
      } catch (e) { info.innerHTML = 'Falha: ' + escapeHtml(e.message); }
      finally { try { off(); } catch (e) { /* noop */ } }
    });

    m.foot.querySelector('#aiGenerate').addEventListener('click', async () => {
      const styleId = m.body.querySelector('#aiStyle').value || 'fiel';
      const style = STYLES.find((s) => s.id === styleId) || STYLES[0];
      const typed = m.body.querySelector('#aiPrompt').value.trim();
      // Prompt = o que o usuário escreveu + o tempero do estilo escolhido.
      const prompt = [typed, style.ptSuffix, style.suffix].filter(Boolean).join('. ');
      if (!prompt) { showToast('Escreva o que acontece no vídeo.', 'warn'); return; }
      const duration = Math.max(1, Math.min(15, Number(m.body.querySelector('#aiDuration').value) || 5));
      const { w: width, h: height } = chosenRes();
      const steps = Number(m.body.querySelector('#aiSteps').value) || 8;
      const seed = Number(m.body.querySelector('#aiSeed').value);
      const negative = m.body.querySelector('#aiNegative').value.trim();
      const strength = Math.max(0.5, Math.min(1, Number(strengthInput.value) || 1));
      const profileId = m.body.querySelector('#aiModel').value || profile || undefined;
      const audioBox = m.body.querySelector('#aiAudio');
      const withAudio = !!(audioBox && audioBox.checked && !audioBox.disabled);
      // O frame exato do playhead vira a primeira imagem do LTX, em resolução
      // cheia (o canvas do preview é 540p e borrava a entrada do modelo).
      let imageData = '';
      try {
        try { player.pause(); player.seek(state.playhead, { keepPlaying: false }); } catch (e) { /* noop */ }
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        imageData = captureFrame(ctx, state);
      } catch (e) { /* noop */ }
      // Recalcula na hora de gerar: o usuário pode ter mexido na timeline
      // enquanto o modal estava aberto.
      const target = insertPointFor(state, state.playhead);
      const clip = state.reserveAiClip({
        start: target.at,
        duration,
        prompt,
        trackId: target.base ? target.base.trackId : null,
        source: target.base
          ? {
            clipId: target.base.clip.id,
            mediaId: target.base.clip.mediaId,
            at: Math.round(Math.max(0, state.playhead - target.base.clip.start) * 1000) / 1000,
          }
          : { clipId: null, mediaId: null, at: Math.round(Math.max(0, state.playhead) * 1000) / 1000 },
      });
      if (!clip) { showToast('Nenhuma trilha disponível.', 'error'); return; }
      try {
        const res = await api.videoai.start({ prompt, duration, width, height, steps, seed, negative, imageData, strength, profile: profileId, audio: withAudio });
        clip.ai.jobId = res.id;
        state.updateAiClip(res.id, { jobId: res.id, status: 'queued', frames: res.frames });
        showToast('Geração iniciada em segundo plano. Pode continuar editando.', 'success', 4000);
        m.close();
      } catch (e) {
        state.updateAiClip(clip.ai.jobId, { status: 'error', error: e.message });
        showToast('Falha ao iniciar: ' + e.message, 'error', 7000);
      }
    });
  }

  api.on('videoai:progress', (d) => {
    if (!d || !d.id) return;
    state.updateAiClip(d.id, { status: d.status, progress: d.progress, elapsed: d.elapsed, queuePos: d.queuePos });
    try { player.invalidate(); } catch (e) { /* noop */ }
  });
  api.on('videoai:done', (d) => {
    if (!d || !d.id || !d.media) return;
    state.upsertMedia(d.media);
    state.finishAiClip(d.id, d.media);
    showToast('Vídeo IA pronto e inserido na timeline.', 'success', 4000);
  });
  api.on('videoai:error', (d) => {
    if (!d || !d.id) return;
    state.updateAiClip(d.id, { status: 'error', error: d.error });
    showToast('Geração IA falhou: ' + d.error, 'error', 8000);
  });

  /**
   * Clipes de IA que ficaram "gerando" de uma sessão anterior não têm mais
   * trabalho vivo no processo principal (a fila é em memória). Marca como
   * erro para o usuário poder gerar de novo em vez de esperar para sempre.
   */
  async function reconcileStaleClips() {
    let list = [];
    try { list = await api.videoai.list(); } catch (e) { return; }
    const alive = new Set((list || []).map((j) => j.id));
    const pending = new Set(['queued', 'starting', 'generating', 'downloading']);
    for (const track of state.project.tracks) {
      for (const clip of track.clips) {
        if (!clip.ai || !clip.ai.jobId) continue;
        if (!pending.has(clip.ai.status)) continue;
        if (alive.has(clip.ai.jobId)) continue;
        state.updateAiClip(clip.ai.jobId, { status: 'error', error: 'Geração interrompida (o app foi fechado).' });
      }
    }
  }

  reconcileStaleClips().catch(() => {});

  ctx.openAiVideo = openAiVideo;
}
