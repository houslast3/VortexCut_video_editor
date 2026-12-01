import { $, escapeHtml } from '../core/util.js';
import { openModal } from './modal.js';
import { showToast } from './toast.js';
import { confirmModal } from './modal.js';

export function initSettingsModal(ctx) {
  const { api, state, init, player } = ctx;

  async function openSettings() {
    let settings = init.settings || {};
    try { settings = await api.settings.get(null) || settings; } catch (e) { /* noop */ }
    const api_ = settings.api || {};
    const preview = settings.preview || {};
    const exp = settings.export || {};
    const ui = settings.ui || {};
    const auto = settings.autosave || {};
    const autoEnabled = auto.enabled !== false;
    const autoSeconds = Math.max(5, Number(auto.seconds) || 60);

    const m = openModal({
      title: 'Configurações',
      subtitle: 'Chaves de API, preview, exportação e pastas do projeto.',
      body: `
        <div class="tabs-line" id="setTabs">
          <button class="active" data-stab="api">APIs</button>
          <button data-stab="preview">Preview</button>
          <button data-stab="export">Exportação</button>
          <button data-stab="project">Projeto</button>
          <button data-stab="paths">Pastas e versões</button>
        </div>
        <section data-spane="api">
          <label class="field"><span>Pexels API key</span><input class="input" id="setPexels" value="${escapeHtml(api_.pexels || '')}" spellcheck="false" /></label>
          <div class="grid2">
            <label class="field"><span>Freesound Client ID</span><input class="input" id="setFsId" value="${escapeHtml(api_.freesoundClientId || '')}" spellcheck="false" /></label>
            <label class="field"><span>Freesound API key</span><input class="input" id="setFsKey" type="password" value="${escapeHtml(api_.freesoundKey || '')}" spellcheck="false" /></label>
          </div>
          <label class="field"><span>GIPHY API key</span><input class="input" id="setGiphy" value="${escapeHtml(api_.giphy || '')}" spellcheck="false" /></label>
          <div class="row gap mt8">
            <button class="btn" id="setPrefetch">Pré-baixar GIPHY</button>
            <span class="hint" id="setGiphyStatus"></span>
          </div>
          <div class="hint mt8">As chaves são salvas apenas nesta máquina (%APPDATA%/VortexCut/settings.json).</div>
        </section>
        <section data-spane="preview" hidden>
          <label class="field"><span>Qualidade do preview</span>
            <select class="input" id="setQuality">${['360p', '480p', '540p', '720p', '1080p'].map((q) => `<option value="${q}" ${preview.quality === q ? 'selected' : ''}>${q}</option>`).join('')}</select>
          </label>
          <label class="field mt8"><span>Qualidade durante a reprodução (modo edição)</span>
            <select class="input" id="setPlaybackQuality">${['360p', '480p', '540p', '720p'].map((q) => `<option value="${q}" ${(preview.playbackQuality || '480p') === q ? 'selected' : ''}>${q}</option>`).join('')}</select>
          </label>
          <label class="toggle"><input type="checkbox" id="setAuto" ${preview.autoQuality !== false ? 'checked' : ''} /> Ajuste automático de qualidade</label>
          <label class="toggle mt8"><input type="checkbox" id="setProxies" ${preview.proxies !== false ? 'checked' : ''} /> Usar proxies quando disponíveis</label>
          <div class="hint mt8">Durante o play o preview usa uma resolução menor para vídeos pesados não travarem. Ao pausar, volta à qualidade escolhida acima. Se o FPS cair, a qualidade é reduzida automaticamente.</div>
        </section>
        <section data-spane="export" hidden>
          <div class="grid2">
            <label class="field"><span>CRF padrão</span><input class="input" id="setCrf" type="number" min="0" max="51" value="${Number(exp.crf) || 18}" /></label>
            <label class="field"><span>Preset</span>
              <select class="input" id="setPreset">${['ultrafast', 'veryfast', 'fast', 'medium', 'slow'].map((p) => `<option value="${p}" ${exp.preset === p ? 'selected' : ''}>${p}</option>`).join('')}</select>
            </label>
          </div>
          <label class="field"><span>Bitrate de áudio (kbps)</span><input class="input" id="setABitrate" type="number" min="96" max="320" value="${Number(exp.audioBitrate) || 192}" /></label>
          <div class="hint mt8">Encoders disponíveis: ${escapeHtml((ctx.init.ffmpeg && ctx.init.ffmpeg.encoders || []).join(', ') || 'libx264')}. O export tenta fallbacks automaticamente.</div>
        </section>
        <section data-spane="project" hidden>
          <label class="toggle"><input type="checkbox" id="setAutosaveOn" ${autoEnabled ? 'checked' : ''} /> Salvamento automático</label>
          <label class="field mt8"><span>Intervalo do salvamento automático (segundos)</span>
            <input class="input" id="setAutosaveSec" type="number" min="5" max="3600" step="5" value="${autoSeconds}" />
          </label>
          <div class="hint">Padrão: 60 segundos. O projeto também é salvo ao fechar a janela e antes de exportar.</div>
          <label class="field mt12"><span>Nome do projeto</span>
            <div class="row gap"><input class="input grow" id="setProjectName" value="${escapeHtml(state.project.name || 'Sem título')}" spellcheck="false" /><button class="btn" id="setSaveProject">Salvar agora</button></div>
          </label>
          <div class="hint">Arquivo: ${escapeHtml(state.project.file || '—')}</div>
        </section>
        <section data-spane="paths" hidden>
          <label class="field"><span>Pasta do projeto</span><div class="row gap"><input class="input grow" readonly value="${escapeHtml(state.project.dir || '—')}" /><button class="btn" data-open="project">Abrir</button></div></label>
          <label class="field"><span>Pasta de efeitos do usuário</span><div class="row gap"><input class="input grow" readonly value="${escapeHtml(ctx.init.paths.userEffectsDir || '')}" /><button class="btn" data-open="effects">Abrir</button></div></label>
          <label class="field"><span>Assets / Modelos</span><div class="row gap"><input class="input grow" readonly value="${escapeHtml(ctx.init.paths.assetsDir || '')}" /><button class="btn" data-open="assets">Abrir</button></div></label>
          <div class="hint" style="line-height:1.8">
            Electron ${escapeHtml(ctx.init.versions.electron || '')} · Chromium ${escapeHtml(ctx.init.versions.chrome || '')} · Node ${escapeHtml(ctx.init.versions.node || '')}<br>
            FFmpeg: ${escapeHtml(ctx.init.ffmpeg.version || 'indisponível')}<br>
            Modelos: MediaPipe (rosto/mão/pose/selfie) + Jeeliz, baixados na 1ª análise
          </div>
          <button class="btn ghost mt8" id="setResetDefaults">Restaurar padrões de todos os efeitos</button>
        </section>`,
      footer: `<button class="btn ghost" data-x="cancel">Cancelar</button><button class="btn primary" data-x="save">Salvar</button>`,
    });

    const tabs = m.body.querySelector('#setTabs');
    tabs.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-stab]');
      if (!b) return;
      for (const x of tabs.querySelectorAll('button')) x.classList.toggle('active', x === b);
      for (const s of m.body.querySelectorAll('[data-spane]')) s.hidden = s.dataset.spane !== b.dataset.stab;
    });

    api.providers.giphyStatus().then((s) => {
      const el = m.body.querySelector('#setGiphyStatus');
      if (el) el.textContent = `${s.count}/100 nesta hora · ${s.prefetched ? 'cache pronto' : 'prefetch pendente'}`;
    }).catch(() => {});

    m.body.querySelector('#setPrefetch').addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      e.currentTarget.textContent = 'Baixando...';
      try {
        const r = await api.providers.giphyPrefetch();
        showToast(r && r.ok ? 'Cache do GIPHY pronto.' : 'Prefetch falhou: ' + (r && r.reason ? r.reason : 'sem chave'), r && r.ok ? 'success' : 'warn');
      } catch (err) { showToast('Prefetch falhou: ' + err.message, 'error'); }
      e.currentTarget.disabled = false;
      e.currentTarget.textContent = 'Pré-baixar GIPHY';
    });

    for (const b of m.body.querySelectorAll('[data-open]')) {
      b.addEventListener('click', () => {
        const which = b.dataset.open;
        const dir = which === 'project' ? state.project.dir : which === 'effects' ? ctx.init.paths.userEffectsDir : ctx.init.paths.assetsDir;
        if (dir) api.openFolder(dir);
      });
    }
    m.body.querySelector('#setResetDefaults').addEventListener('click', async () => {
      const ok = await confirmModal({ title: 'Restaurar padrões', message: 'Apagar todos os padrões personalizados de efeitos?', confirmLabel: 'Restaurar', danger: true });
      if (!ok) return;
      try {
        await api.settings.set('effectDefaults', {});
        state.settings.effectDefaults = {};
        showToast('Padrões restaurados.', 'success');
      } catch (e) { showToast(e.message, 'error'); }
    });

    const saveNow = m.body.querySelector('#setSaveProject');
    if (saveNow) saveNow.addEventListener('click', async () => {
      const name = m.body.querySelector('#setProjectName').value.trim();
      if (name) {
        state.project.name = name;
        const input = document.getElementById('projectName');
        if (input) input.value = name;
      }
      await ctx.toolbar.save();
    });

    m.foot.querySelector('[data-x="cancel"]').onclick = () => m.close();
    m.foot.querySelector('[data-x="save"]').onclick = async () => {
      const apiPatch = {
        pexels: m.body.querySelector('#setPexels').value.trim(),
        freesoundClientId: m.body.querySelector('#setFsId').value.trim(),
        freesoundKey: m.body.querySelector('#setFsKey').value.trim(),
        giphy: m.body.querySelector('#setGiphy').value.trim(),
      };
      const previewPatch = {
        quality: m.body.querySelector('#setQuality').value,
        autoQuality: m.body.querySelector('#setAuto').checked,
        playbackQuality: m.body.querySelector('#setPlaybackQuality').value,
        proxies: m.body.querySelector('#setProxies').checked,
      };
      const exportPatch = {
        crf: Number(m.body.querySelector('#setCrf').value) || 18,
        preset: m.body.querySelector('#setPreset').value,
        audioBitrate: Number(m.body.querySelector('#setABitrate').value) || 192,
      };
      const autosavePatch = {
        enabled: m.body.querySelector('#setAutosaveOn').checked,
        seconds: Math.max(5, Number(m.body.querySelector('#setAutosaveSec').value) || 60),
      };
      const projectName = m.body.querySelector('#setProjectName').value.trim();
      try {
        await api.settings.set('api', apiPatch);
        await api.settings.set('preview', previewPatch);
        await api.settings.set('export', exportPatch);
        await api.settings.set('autosave', autosavePatch);
        ctx.init.settings = { ...ctx.init.settings, api: apiPatch, preview: previewPatch, export: exportPatch, autosave: autosavePatch };
        state.settings.autosave = autosavePatch;
        if (ctx.autosave) ctx.autosave.setConfig(autosavePatch);
        if (projectName && projectName !== state.project.name) {
          state.project.name = projectName;
          const input = document.getElementById('projectName');
          if (input) input.value = projectName;
          state.dirty = true;
          state.markChanged('project:changed');
        }
        state.quality = previewPatch.quality;
        player.setPlaybackQuality(previewPatch.playbackQuality);
        player.setQuality(previewPatch.quality);
        player.setAutoQuality(previewPatch.autoQuality);
        const q = m.body.querySelector('#setQuality').value;
        document.getElementById('qualitySelect').value = q;
        showToast('Configurações salvas.', 'success');
        m.close();
      } catch (e) { showToast('Falha ao salvar: ' + e.message, 'error'); }
    };
  }

  ctx.openSettings = openSettings;
}
