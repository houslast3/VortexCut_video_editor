import { bus } from '../core/bus.js';
import { $, $$, escapeHtml, formatShort } from '../core/util.js';
import { showToast } from './toast.js';
import { showContextMenu } from './contextmenu.js';
import { attachHoverPreview } from './hoverpreview.js';
import { addMediaClip } from './actions.js';

const PROVIDERS = {
  'pexels-video': { provider: 'pexels', kind: 'video', label: 'Vídeos Pexels' },
  'pexels-photo': { provider: 'pexels', kind: 'photo', label: 'Fotos Pexels' },
  freesound: { provider: 'freesound', kind: 'audio', label: 'Freesound' },
  giphy: { provider: 'giphy', kind: 'search', label: 'GIPHY' },
};

export function initSearch(ctx) {
  const { api, state } = ctx;
  const tabs = $('#searchProviderTabs');
  const input = $('#searchInput');
  const btn = $('#btnSearch');
  const status = $('#searchStatus');
  const resultsEl = $('#searchResults');
  const moreBtn = $('#searchMore');
  const giphyInfo = $('#giphyInfo');

  let current = 'pexels-video';
  let page = 0;
  let hasMore = false;
  let loading = false;
  let items = [];
  let lastQuery = '';
  const cache = new Map();
  const downloaded = new Map();
  const progress = new Map();

  const cfg = () => PROVIDERS[current];

  function cacheKey(q, p) { return `${current}|${q}|${p}`; }

  function setStatus(text, kind = '') {
    status.textContent = text || '';
    status.style.color = kind === 'error' ? '#fca5a5' : kind === 'warn' ? '#fcd34d' : '';
  }

  function hoverItem(item) {
    return {
      type: item.type === 'audio' ? 'audio' : item.type === 'video' ? 'video' : item.type,
      title: item.title,
      preview: item.preview || item.url,
      thumb: item.thumb,
      duration: item.duration,
    };
  }

  function render() {
    resultsEl.innerHTML = '';
    if (!items.length) {
      resultsEl.innerHTML = `<div class="empty-state" style="grid-column:1/-1">${loading ? 'Buscando...' : 'Nenhum resultado. Faça uma busca.'}</div>`;
      moreBtn.style.display = 'none';
      return;
    }
    for (const item of items) {
      const card = document.createElement('div');
      card.className = 'search-card';
      card.dataset.id = item.id;
      const thumb = item.type === 'audio'
        ? `<div class="thumb audio-thumb">🎵</div>`
        : `<div class="thumb"><img src="${escapeHtml(item.thumb || '')}" alt="" loading="lazy" /></div>`;
      const dur = Number(item.duration) || 0;
      const dlState = downloaded.get(item.id);
      const prog = progress.get(item.id);
      card.innerHTML = `
        ${thumb}
        ${dur > 0 ? `<span class="dur">${formatShort(dur)}</span>` : ''}
        <button class="dl${dlState ? ' done' : ''}" title="${dlState ? 'Baixado — arraste direto para a timeline' : 'Baixar para o projeto'}">${prog != null ? '<span class="spinner"></span>' : dlState ? '●' : '↓'}</button>
        <div class="meta"><b title="${escapeHtml(item.title)}">${escapeHtml(item.title || item.id)}</b><span>${escapeHtml(item.author || '')}</span></div>`;
      const dl = card.querySelector('.dl');
      dl.addEventListener('click', (e) => { e.stopPropagation(); download(item, false); });
      // Depois de baixado, o card pode ser arrastado direto para a timeline.
      const saved = downloaded.get(item.id);
      if (saved) {
        card.draggable = true;
        card.addEventListener('dragstart', (e) => {
          const payload = { kind: 'media', mediaId: saved.id, useRange: false, duration: Number(saved.duration) || 5 };
          state.dragPayload = payload;
          e.dataTransfer.effectAllowed = 'copy';
          e.dataTransfer.setData('application/x-vcut-media', JSON.stringify(payload));
          e.dataTransfer.setData('text/plain', saved.name || 'mídia');
          card.classList.add('dragging');
        });
        card.addEventListener('dragend', () => { state.dragPayload = null; card.classList.remove('dragging'); });
      }
      card.addEventListener('dblclick', () => download(item, true));
      card.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        // Um clique baixa (bolinha verde). Depois de baixado não abre editor:
        // o card já pode ser arrastado direto para a timeline.
        download(item, false);
      });
      card.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        showContextMenu([
          { label: 'Baixar para o projeto', action: () => download(item, false) },
          { label: 'Baixar e adicionar na timeline', action: () => download(item, true) },
          { sep: true },
          { label: 'Abrir página original', action: () => api.openExternal(item.pageUrl) },
          { label: 'Licença: ' + (item.license || '—'), disabled: true },
        ], e.clientX, e.clientY);
      });
      attachHoverPreview(card, () => hoverItem(item));
      resultsEl.appendChild(card);
    }
    moreBtn.style.display = hasMore ? '' : 'none';
  }

  async function search({ more = false } = {}) {
    if (loading) return;
    const q = input.value.trim();
    if (!more) { page = 0; items = []; lastQuery = q; }
    loading = true;
    setStatus(more ? 'Carregando mais...' : 'Buscando...');
    render();
    try {
      const key = cacheKey(q, page);
      let data = cache.get(key);
      if (!data) {
        data = await api.providers.search({ provider: cfg().provider, kind: cfg().kind, query: q, page: page + 1 });
        cache.set(key, data);
      }
      if (more) items = items.concat(data.items || []);
      else items = data.items || [];
      hasMore = !!data.hasMore;
      const total = data.total != null ? ` de ${data.total}` : '';
      setStatus(`${items.length}${total} resultado(s) · ${cfg().label}${data.warning ? ' — ' + data.warning : ''}`, data.warning ? 'warn' : '');
      if (data.warning) showToast(data.warning, 'warn', 6000);
      page++;
    } catch (e) {
      setStatus('Erro: ' + e.message, 'error');
      showToast('Busca falhou: ' + e.message, 'error', 6000);
    } finally {
      loading = false;
      render();
    }
  }

  async function download(item, addToTimeline) {
    if (progress.has(item.id)) return;
    let media = downloaded.get(item.id);
    if (!media) {
      progress.set(item.id, 0);
      render();
      try {
        media = await api.providers.download(item);
        downloaded.set(item.id, media);
        state.upsertMedia(media);
        bus.emit('media:changed', {});
        showToast(`"${media.name}" baixado para o projeto.`, 'success');
      } catch (e) {
        showToast('Download falhou: ' + e.message, 'error', 7000);
        progress.delete(item.id);
        render();
        return;
      } finally {
        progress.delete(item.id);
      }
    }
    render();
    if (addToTimeline) {
      addMediaClip(ctx, media, state.playhead, null, { useRange: false });
      showToast('Clipe adicionado na timeline.', 'success');
    } else {
      // Sem monitor de origem: a mídia já fica na biblioteca pronta para
      // arrastar, com a bolinha verde indicando que o download terminou.
      showToast(`“${media.name}” salvo em Meus baixados — arraste para a timeline.`, 'success', 3000);
    }
  }

  function selectTab(name) {
    if (!PROVIDERS[name] || name === current) return;
    current = name;
    for (const t of $$('.tab', tabs)) t.classList.toggle('active', t.dataset.provider === name);
    items = [];
    page = 0;
    hasMore = false;
    input.placeholder = name === 'freesound' ? 'Som, explosão, batida...' : name === 'giphy' ? 'GIFs: gato, fogo, meme...' : 'Pesquisar...';
    setStatus('');
    render();
    if (name === 'giphy') refreshGiphyInfo();
  }

  async function refreshGiphyInfo() {
    try {
      const s = await api.providers.giphyStatus();
      giphyInfo.textContent = `GIPHY: ${s.count}/100 requisições nesta hora · ${s.prefetched ? 'cache prefetch ativo' : 'prefetch pendente'} · resultados em cache são gratuitos.`;
    } catch (e) { giphyInfo.textContent = ''; }
  }

  tabs.addEventListener('click', (e) => {
    const b = e.target.closest('.tab');
    if (b) selectTab(b.dataset.provider);
  });
  btn.addEventListener('click', () => search());
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') search(); });
  moreBtn.addEventListener('click', () => search({ more: true }));

  api.on('providers:prefetched', () => {
    refreshGiphyInfo();
    if (current === 'giphy' && !items.length) {
      input.value = '';
      search();
    }
  });
  api.on('download:progress', ({ id, progress: p }) => {
    progress.set(id, p);
    const card = resultsEl.querySelector(`[data-id="${id}"] .dl`);
    if (card) card.innerHTML = `<span class="spinner"></span>`;
  });

  const myDownloads = $('#btnMyDownloads');
  if (myDownloads) {
    myDownloads.addEventListener('click', () => {
      if (typeof ctx.setLeftTab === 'function') ctx.setLeftTab('media');
      if (ctx.library && ctx.library.setFilter) ctx.library.setFilter('downloaded');
    });
  }

  refreshGiphyInfo();
  render();
  ctx.search = { search, selectTab, download };
}
