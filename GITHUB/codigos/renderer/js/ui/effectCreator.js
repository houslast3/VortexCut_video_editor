import { $, escapeHtml } from '../core/util.js';
import { openModal } from './modal.js';
import { showToast } from './toast.js';
import { confirmModal } from './modal.js';
import { EFFECT_API_DOC, buildEffectPrompt } from './effectDocs.js';

const TEMPLATES = {
  video: `export default {
  id: 'meu-efeito',
  name: 'Meu Efeito',
  category: 'video',
  icon: '✨',
  description: 'Descreva o efeito.',
  params: [
    { key: 'amount', label: 'Intensidade', min: 0, max: 1, step: 0.01, default: 0.6 },
    { key: 'color', label: 'Cor', type: 'color', default: '#22d3ee' }
  ],
  // Filtro CSS rápido (GPU)
  filter(p, env) {
    return \`saturate(\${1 + p.amount}) contrast(\${1 + p.amount * 0.3})\`;
  },
  // Desenho por cima do clipe
  draw(ctx, w, h, p, env) {
    if (p.amount <= 0) return;
    ctx.save();
    ctx.globalAlpha = p.amount * 0.35;
    ctx.fillStyle = p.color;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}`,
  tracking: `export default {
  id: 'meu-efeito-rastreado',
  name: 'Meu Efeito Rastreado',
  category: 'video',
  icon: '🎯',
  description: 'Aplica algo no rosto/mão/pose detectado pelo MediaPipe.',
  tracking: { detector: 'face', mode: 'rect', shape: 'rounded', feather: 10 },
  params: [
    { key: 'amount', label: 'Intensidade', min: 0, max: 1, step: 0.01, default: 0.8 },
    { key: 'count', label: 'Partículas', min: 10, max: 200, step: 1, default: 60 }
  ],
  draw(ctx, w, h, p, env) {
    const r = env.rect;
    if (!r) return;
    ctx.save();
    for (let i = 0; i < p.count; i++) {
      const x = (r.x + env.rand(i) * r.w) * w;
      const y = (r.y + ((env.localTime * 0.4 + env.rand(i + 3)) % 1) * r.h) * h;
      ctx.fillStyle = \`rgba(120,220,255,\${p.amount})\`;
      ctx.beginPath();
      ctx.arc(x, y, 2 + env.rand(i + 7) * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}`,
  audio: `export default {
  id: 'meu-efeito-audio',
  name: 'Meu Efeito de Áudio',
  category: 'audio',
  icon: '🔊',
  description: 'Processa o áudio do clipe.',
  params: [
    { key: 'gain', label: 'Ganho', min: 0.1, max: 3, step: 0.01, default: 1 },
    { key: 'wet', label: 'Mistura', min: 0, max: 1, step: 0.01, default: 0.5 }
  ],
  audio: {
    create(ctx, p, env) {
      const input = ctx.createGain();
      const output = ctx.createGain();
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.22;
      const fb = ctx.createGain();
      fb.gain.value = p.wet * 0.6;
      input.connect(output);
      input.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(output);
      output.gain.value = p.gain;
      return { input, output, dispose() { try { input.disconnect(); output.disconnect(); } catch (e) {} } };
    }
  }
}`,
  text: `export default {
  id: 'meu-texto',
  name: 'Meu Texto',
  category: 'text',
  icon: '🔤',
  description: 'Template de texto animado.',
  params: [
    { key: 'text', label: 'Texto', type: 'text', default: 'SEU TEXTO' },
    { key: 'color', label: 'Cor', type: 'color', default: '#ffffff' },
    { key: 'size', label: 'Tamanho', min: 0.02, max: 0.25, step: 0.005, default: 0.09 }
  ],
  text: {
    render(ctx, w, h, p, env) {
      const t = Math.min(1, (env.localTime || 0) / 0.4);
      ctx.save();
      ctx.globalAlpha = t;
      ctx.fillStyle = p.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = \`800 \${p.size * h}px Inter, "Segoe UI", sans-serif\`;
      ctx.fillText(String(p.text || env.text || 'TEXTO'), w / 2, h / 2 - (1 - t) * 40);
      ctx.restore();
    }
  }
}`,
  lut: `export default {
  id: 'meu-lut',
  name: 'Meu LUT',
  category: 'lut',
  icon: '🎨',
  description: 'Correção de cor aplicada à composição inteira.',
  params: [
    { key: 'strength', label: 'Força', min: 0, max: 1, step: 0.01, default: 0.8 },
    { key: 'tint', label: 'Matiz', min: -180, max: 180, step: 1, default: 20 }
  ],
  filter(p, env) {
    return \`saturate(\${1 + p.strength * 0.4}) hue-rotate(\${p.tint * p.strength}deg) contrast(1.06)\`;
  }
}`,
};

function slug(name) {
  return String(name || 'meu-efeito')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'meu-efeito';
}

export function initEffectCreator(ctx) {
  const { api, registry } = ctx;

  function openEffectCreator(mod = null, opts = {}) {
    const initialCat = (mod && mod.category) || opts.category || 'video';
    const existing = registry.all().filter((m) => !m.builtin);
    let editingFile = mod && !mod.builtin ? mod.file : '';
    const codeFor = (cat) => (mod && !mod.builtin ? '' : TEMPLATES[cat] || TEMPLATES.video);

    const m = openModal({
      title: mod ? `Editar efeito — ${mod.name}` : 'Criar efeito (IA / código)',
      subtitle: 'Cole o código gerado por uma IA, valide e salve. Nenhuma alteração no núcleo do app.',
      size: 'wide',
      body: `
        <div class="tabs-line" id="fxTabs">
          <button class="active" data-ftab="code">Código</button>
          <button data-ftab="prompt">Prompt para IA</button>
          <button data-ftab="docs">API</button>
        </div>
        <section data-fpane="code">
          <div class="grid3">
            <label class="field"><span>Categoria</span>
              <select class="input" id="fxCat">
                ${['video', 'audio', 'text', 'lut', 'tracking', 'transition'].map((c) => `<option value="${c}" ${c === initialCat ? 'selected' : ''}>${c}</option>`).join('')}
              </select>
            </label>
            <label class="field"><span>Nome / arquivo</span><input class="input" id="fxName" value="${escapeHtml(mod ? mod.id : 'meu-efeito')}" /></label>
            <label class="field"><span>Carregar efeito salvo</span>
              <select class="input" id="fxExisting">
                <option value="">— novo / template —</option>
                ${existing.map((e) => `<option value="${escapeHtml(e.file)}">${escapeHtml(e.name)} (${e.category})</option>`).join('')}
              </select>
            </label>
          </div>
          <textarea class="code-area" id="fxCode" spellcheck="false"></textarea>
          <div class="row gap mt8">
            <button class="btn" id="fxTemplate">Carregar template</button>
            <button class="btn" id="fxValidate">Validar</button>
            <button class="btn ghost" id="fxDelete" ${mod && mod.builtin ? 'disabled' : ''}>Excluir</button>
            <span class="grow"></span>
            <span class="hint" id="fxFile"></span>
          </div>
          <div id="fxResult" class="mt8"></div>
        </section>
        <section data-fpane="prompt" hidden>
          <div class="hint">Copie o prompt, peça a uma IA externa e cole a resposta na aba Código.</div>
          <div class="row gap mt8">
            <label class="field grow"><span>O que o efeito deve fazer</span><input class="input" id="fxIdea" placeholder="ex: partículas de água saindo de um gato detectado" /></label>
            <button class="btn primary" id="fxCopyPrompt">Copiar prompt</button>
          </div>
          <div class="prompt-box mt8" id="fxPrompt"></div>
        </section>
        <section data-fpane="docs" hidden>
          <div class="prompt-box" style="max-height:430px">${escapeHtml(EFFECT_API_DOC)}</div>
        </section>`,
      footer: `<button class="btn ghost" data-x="cancel">Cancelar</button><button class="btn primary" data-x="save">Salvar efeito</button>`,
    });

    const codeEl = m.body.querySelector('#fxCode');
    const catEl = m.body.querySelector('#fxCat');
    const nameEl = m.body.querySelector('#fxName');
    const result = m.body.querySelector('#fxResult');
    const promptEl = m.body.querySelector('#fxPrompt');
    const ideaEl = m.body.querySelector('#fxIdea');

    function refreshPrompt() {
      promptEl.textContent = buildEffectPrompt(catEl.value, ideaEl.value.trim());
    }
    refreshPrompt();
    ideaEl.addEventListener('input', refreshPrompt);
    catEl.addEventListener('change', refreshPrompt);

    codeEl.value = codeFor(initialCat);
    if (editingFile) {
      api.effects.read(editingFile).then((code) => { codeEl.value = code; }).catch(() => {});
      m.body.querySelector('#fxFile').textContent = editingFile;
    }

    const tabs = m.body.querySelector('#fxTabs');
    tabs.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-ftab]');
      if (!b) return;
      for (const x of tabs.querySelectorAll('button')) x.classList.toggle('active', x === b);
      for (const s of m.body.querySelectorAll('[data-fpane]')) s.hidden = s.dataset.fpane !== b.dataset.ftab;
    });

    m.body.querySelector('#fxTemplate').onclick = () => {
      codeEl.value = TEMPLATES[catEl.value] || TEMPLATES.video;
      refreshPrompt();
    };

    m.body.querySelector('#fxCopyPrompt').onclick = async () => {
      const text = promptEl.textContent;
      try {
        await navigator.clipboard.writeText(text);
        showToast('Prompt copiado. Cole na IA e traga o código.', 'success');
      } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        showToast('Prompt copiado.', 'success');
      }
    };

    m.body.querySelector('#fxExisting').addEventListener('change', async (e) => {
      const file = e.target.value;
      if (!file) { codeEl.value = codeFor(catEl.value); return; }
      try {
        const mod2 = registry.all().find((x) => x.file === file);
        codeEl.value = await api.effects.read(file);
        editingFile = file;
        m.body.querySelector('#fxFile').textContent = file;
        if (mod2) { catEl.value = mod2.category; nameEl.value = mod2.id; refreshPrompt(); }
      } catch (err) { showToast('Falha ao ler efeito: ' + err.message, 'error'); }
    });

    async function validate() {
      result.innerHTML = '';
      try {
        const modDef = await registry.importCode(codeEl.value, 'validação');
        const def = modDef.default || modDef;
        if (!def || typeof def !== 'object') throw new Error('O código precisa de "export default { ... }".');
        if (!def.id && !nameEl.value) throw new Error('Defina um id ou um nome.');
        if (def.params && !Array.isArray(def.params)) throw new Error('params precisa ser um array.');
        for (const p of def.params || []) {
          if (!p || !p.key) throw new Error('Cada parâmetro precisa de key.');
          if (p.type !== 'text' && p.type !== 'color' && p.type !== 'bool' && p.type !== 'select' && p.min == null && p.max == null) {
            throw new Error(`Parâmetro ${p.key}: informe min/max ou um type explícito.`);
          }
        }
        const caps = ['filter', 'pixels', 'draw', 'applyToComposite', 'apply'].filter((k) => typeof def[k] === 'function');
        if (def.text && typeof def.text.render === 'function') caps.push('text.render');
        if (def.audio && typeof def.audio.create === 'function') caps.push('audio.create');
        const cat = def.category || catEl.value;
        if (cat !== catEl.value) {
          const note = document.createElement('div');
          note.className = 'warn-box';
          note.textContent = `O código declara categoria "${cat}" mas o seletor está em "${catEl.value}". Vou salvar na pasta "${cat}".`;
          result.appendChild(note);
          catEl.value = cat;
        }
        const box = document.createElement('div');
        box.className = 'ok-box';
        box.textContent = `Válido: ${def.name || def.id} (${cat}) · ${(def.params || []).length} parâmetro(s) · ${caps.join(', ') || 'sem funções'}`;
        result.appendChild(box);
        return def;
      } catch (e) {
        const box = document.createElement('div');
        box.className = 'err-box';
        box.textContent = 'Erro: ' + e.message;
        result.appendChild(box);
        return null;
      }
    }

    m.body.querySelector('#fxValidate').onclick = validate;

    m.body.querySelector('#fxDelete').onclick = async () => {
      if (!editingFile) { showToast('Nada para excluir.', 'info'); return; }
      const ok = await confirmModal({ title: 'Excluir efeito', message: 'Excluir este arquivo de efeito do usuário?', confirmLabel: 'Excluir', danger: true });
      if (!ok) return;
      try {
        await api.effects.delete(editingFile);
        await registry.load();
        showToast('Efeito excluído.', 'success');
        m.close();
      } catch (e) { showToast(e.message, 'error'); }
    };

    m.foot.querySelector('[data-x="cancel"]').onclick = () => m.close();
    m.foot.querySelector('[data-x="save"]').onclick = async () => {
      const def = await validate();
      if (!def) return;
      const category = def.category || catEl.value;
      const filename = slug(nameEl.value || def.id || def.name || 'meu-efeito');
      try {
        const saved = await api.effects.save({ category, filename, code: codeEl.value });
        await registry.load();
        if (ctx.effectsPanel) ctx.effectsPanel.render();
        if (ctx.textPanel) ctx.textPanel.render();
        showToast(`Efeito salvo em ${saved.rel}`, 'success', 6000);
        m.close();
      } catch (e) {
        const box = document.createElement('div');
        box.className = 'err-box';
        box.textContent = 'Falha ao salvar: ' + e.message;
        result.appendChild(box);
      }
    };
  }

  function openEffectDocs() {
    const m = openModal({
      title: 'API de efeitos — VortexCut',
      subtitle: 'Tudo que uma IA precisa para criar efeitos de vídeo, áudio, texto e LUT.',
      size: 'wide',
      body: `<div class="prompt-box" style="max-height:60vh">${escapeHtml(EFFECT_API_DOC)}</div>`,
      footer: `<button class="btn ghost" data-x="copy">Copiar documentação</button><button class="btn ghost" data-x="prompt">Copiar prompt de criação</button><button class="btn primary" data-x="close">Fechar</button>`,
    });
    m.foot.querySelector('[data-x="close"]').onclick = () => m.close();
    m.foot.querySelector('[data-x="copy"]').onclick = async () => {
      try { await navigator.clipboard.writeText(EFFECT_API_DOC); showToast('Documentação copiada.', 'success'); } catch (e) { showToast('Falha ao copiar.', 'error'); }
    };
    m.foot.querySelector('[data-x="prompt"]').onclick = async () => {
      try { await navigator.clipboard.writeText(buildEffectPrompt('video', '')); showToast('Prompt copiado.', 'success'); } catch (e) { showToast('Falha ao copiar.', 'error'); }
    };
  }

  ctx.openEffectCreator = openEffectCreator;
  ctx.openEffectDocs = openEffectDocs;
}
