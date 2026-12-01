import { bus } from '../core/bus.js';
import { $, escapeHtml } from '../core/util.js';
import { showToast } from './toast.js';
import { findTrack, nextFreeStart } from './actions.js';
import { ATTACH_GROUPS, ANCHOR_LABELS } from '../engine/pose-anchors.js';

const MODE_LABEL = { face: 'Rosto 3D', pose: 'Pose', hand: 'Mão', skin: 'Pele' };

export function initTrackingPanel(ctx) {
  const { state, tracking } = ctx;
  const mediaSel = $('#trackMedia');
  const startIn = $('#trackStart');
  const endIn = $('#trackEnd');
  const analyzeBtn = $('#btnAnalyze');
  const cancelBtn = $('#btnCancelTrack');
  const resetBtn = $('#btnResetTrack');
  const progressWrap = $('#trackProgressWrap');
  const progressBar = $('#trackProgress');
  const info = $('#trackInfo');
  const labelsEl = $('#trackLabels');
  const previewBtn = $('#btnPreviewTracking');
  const applyBtn = $('#btnApplyTracking');
  const btnSegClip = $('#btnSegClip');
  const boneAnchor = $('#boneAnchor');
  const boneMedia = $('#boneMedia');
  const btnAttach = $('#btnAttach');

  let busy = false;
  let cancelled = false;
  let faceCount = 0;

  const videoMedia = () => state.project.media.filter((m) => m.kind === 'video');
  const visualMedia = () => state.project.media.filter((m) => ['video', 'image', 'gif'].includes(m.kind));

  function refreshMedia() {
    const prev = mediaSel.value;
    const list = videoMedia();
    mediaSel.innerHTML = list.map((m) => `<option value="${m.id}">${escapeHtml(m.name)} (${(Number(m.duration) || 0).toFixed(1)}s)</option>`).join('');
    if (prev && list.some((m) => m.id === prev)) mediaSel.value = prev;
    if (!mediaSel.value && list.length) mediaSel.value = list[0].id;
    const media = state.media(mediaSel.value);
    if (media) {
      endIn.value = Math.min(Number(media.duration) || 5, Math.max(1, Number(startIn.value) + 5)).toFixed(1);
      endIn.max = String(Number(media.duration) || 100);
    }
    fillBoneMedia();
    statusText();
  }

  function fillBoneMedia() {
    const prev = boneMedia.value;
    const list = visualMedia();
    boneMedia.innerHTML = list.map((m) => `<option value="${m.id}">${escapeHtml(m.name)}</option>`).join('');
    if (prev && list.some((m) => m.id === prev)) boneMedia.value = prev;
    if (!boneMedia.value && list.length) boneMedia.value = list[0].id;
  }

  function fillBoneAnchors() {
    if (boneAnchor.options.length) return;
    boneAnchor.innerHTML = ATTACH_GROUPS.map((g) => {
      const opts = g.keys.map((k) => `<option value="${k}" ${k === 'rightWrist' ? 'selected' : ''}>${escapeHtml(ANCHOR_LABELS[k] || k)}</option>`).join('');
      return `<optgroup label="${escapeHtml(g.label)}">${opts}</optgroup>`;
    }).join('');
  }

  function statusText() {
    const media = state.media(mediaSel.value);
    const parts = [];
    if (media) parts.push(media.kind === 'video' ? `vídeo de ${Number(media.duration || 0).toFixed(1)}s` : media.kind);
    parts.push(faceCount ? `${faceCount} quadro(s) com rosto` : 'sem catálogo de rostos ainda');
    parts.push('MediaPipe + Jeeliz');
    info.textContent = parts.join(' · ');
  }

  function renderFaces() {
    labelsEl.innerHTML = '';
    if (!faceCount) return;
    const row = document.createElement('div');
    row.className = 'chip';
    row.textContent = `${faceCount} quadro(s) de rosto salvos`;
    labelsEl.appendChild(row);
  }

  async function analyze() {
    if (busy) return;
    const media = state.media(mediaSel.value);
    if (!media) { showToast('Importe um vídeo primeiro.', 'warn'); return; }
    busy = true;
    cancelled = false;
    analyzeBtn.disabled = true;
    progressWrap.style.display = '';
    progressBar.style.width = '8%';
    info.textContent = 'Preparando FaceLandmarker e analisando o vídeo…';
    try {
      const cat = await ctx.catalog.build(media.id);
      if (!cancelled && cat && cat.faces) faceCount = (cat.faces.frames || []).length;
      progressBar.style.width = '100%';
      showToast(faceCount ? `Rostos detectados em ${faceCount} quadro(s).` : 'Nenhum rosto encontrado nesse vídeo.', faceCount ? 'success' : 'warn');
      renderFaces();
      statusText();
    } catch (e) {
      showToast('Falha ao detectar rostos: ' + e.message, 'error', 6000);
    } finally {
      busy = false;
      analyzeBtn.disabled = false;
      setTimeout(() => { progressWrap.style.display = 'none'; progressBar.style.width = '0%'; }, 500);
    }
  }

  async function reset() {
    const mediaId = mediaSel.value;
    if (!mediaId) return;
    try {
      if (tracking.faceCatalogs) tracking.faceCatalogs.delete(mediaId);
      if (ctx.catalog && ctx.catalog.catalogs) ctx.catalog.catalogs.delete(mediaId);
      await ctx.api.auto.clear(ctx.catalog.cacheName(mediaId));
      faceCount = 0;
      renderFaces();
      statusText();
      showToast('Cache de rostos limpo. Clique em Detectar rostos para refazer.', 'info');
    } catch (e) { showToast('Falha ao limpar: ' + e.message, 'error'); }
  }

  function selectedEffect() {
    return state.selectedClips().find((c) => c.type === 'effect') || null;
  }

  function applyToEffect(detector = 'face') {
    const clip = selectedEffect();
    if (!clip) { showToast('Selecione um clipe de efeito na timeline.', 'warn', 2400); return; }
    state.checkpoint('Aplicar rastro no efeito');
    clip.tracking = { ...(clip.tracking || {}), type: detector, mediaId: mediaSel.value || clip.mediaId };
    tracking.ensureForEffect(clip);
    state.markChanged('clips:changed');
    showToast(`Rastro de ${MODE_LABEL[detector] || detector} aplicado no efeito.`, 'success');
  }

  function preview() {
    const clip = state.selectedClips()[0];
    if (!clip) { showToast('Selecione um clipe com rosto.', 'warn'); return; }
    const fake = { ...clip, effectId: 'face3d-olhos-gigantes' };
    const found = tracking.facesForClip({ ...fake, tracking: { type: 'face', mediaId: mediaSel.value || clip.mediaId } }, { compositor: ctx.compositor });
    faceCount = Math.max(faceCount, found.length);
    renderFaces();
    statusText();
    ctx.player.invalidate();
    showToast(found.length ? `${found.length} rosto(s) ao vivo agora.` : 'Nenhum rosto no quadro atual.', found.length ? 'success' : 'warn');
  }

  async function createSegClip() {
    const clip = state.selectedClips().find((c) => c.type === 'video' && c.mediaId);
    if (!clip) { showToast('Selecione um clipe de vídeo na timeline.', 'warn'); return; }
    state.checkpoint('Recorte de fundo');
    clip.autoSubject = {
      enabled: true,
      mode: 'show',
      feather: 6,
      smooth: 2,
    };
    await tracking.ensureForEffect({ tracking: { type: 'selfie' } });
    state.markChanged('clips:changed');
    ctx.player.invalidate();
    showToast('Remoção de fundo ligada (ImageSegmenter selfie).', 'success');
  }

  async function attachBone() {
    const target = state.clips().find((c) => c.type === 'video' && c.mediaId && !c.attach);
    if (!target) { showToast('Adicione um vídeo com uma pessoa na timeline.', 'warn'); return; }
    const mediaId = boneMedia.value;
    const media = state.media(mediaId);
    if (!media) { showToast('Escolha a mídia para prender.', 'warn'); return; }
    const duration = Number(media.duration) || 5;
    const track = findTrack(ctx, 'video', state.playhead, duration);
    if (!track) return;
    const start = nextFreeStart(track, state.playhead, duration);
    state.checkpoint('Prender mídia na pose');
    state.addClip(track.id, {
      type: 'video', mediaId, start, duration, in: 0, out: duration,
      opacity: 1, blend: 'normal', label: media.name,
      attach: { anchor: boneAnchor.value || 'rightWrist', targetClipId: target.id, mediaId: target.mediaId },
    });
    await tracking.ensureDetector('pose').catch(() => null);
    state.markChanged('clips:changed');
    ctx.player.invalidate();
    showToast('Mídia presa à pose (MediaPipe Pose).', 'success');
  }

  analyzeBtn.addEventListener('click', () => { analyze().catch(() => {}); });
  if (resetBtn) resetBtn.addEventListener('click', () => { reset().catch(() => {}); });
  if (cancelBtn) cancelBtn.addEventListener('click', () => { cancelled = true; showToast('Cancelando…', 'info'); });
  previewBtn.addEventListener('click', preview);
  applyBtn.addEventListener('click', () => applyToEffect('face'));
  if (btnSegClip) btnSegClip.addEventListener('click', () => { createSegClip().catch(() => {}); });
  btnAttach.addEventListener('click', () => { attachBone().catch((e) => showToast('Falha ao prender mídia: ' + e.message, 'error', 6000)); });
  mediaSel.addEventListener('change', () => { faceCount = 0; renderFaces(); statusText(); });

  for (const b of document.querySelectorAll('[data-live-detector]')) {
    b.addEventListener('click', () => applyToEffect(b.dataset.liveDetector));
  }

  bus.on('media:changed', refreshMedia);
  bus.on('catalog:status', ({ mediaId, status }) => {
    if (mediaId !== mediaSel.value) return;
    if (status === 'building') info.textContent = 'Analisando rostos com MediaPipe…';
    else statusText();
  });

  fillBoneAnchors();
  refreshMedia();
  ctx.trackingPanel = { refreshMedia, analyze, apply: applyToEffect, createSegClip, attachBone };
}
