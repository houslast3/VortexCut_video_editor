'use strict';
/*
 * Tradução nativa de texto/efeitos para filtros do FFmpeg (libavfilter).
 *
 * Nada aqui desenha em canvas nem executa o vídeo em tempo real: o FFmpeg
 * recebe um grafo de filtros e renderiza quadro a quadro na velocidade da CPU.
 * Este módulo é puro (sem Electron) para poder ser testado.
 */
const fs = require('fs');
const path = require('path');

const FONT_DIR = 'C:/Windows/Fonts';
const FONT_FILES = {
  black: ['ariblk.ttf', 'arialbd.ttf'],
  impact: ['impact.ttf', 'ariblk.ttf', 'arialbd.ttf'],
  serif: ['georgia.ttf', 'times.ttf', 'arial.ttf'],
  mono: ['consola.ttf', 'cour.ttf', 'arial.ttf'],
  rounded: ['trebuc.ttf', 'arial.ttf'],
  comic: ['comic.ttf', 'arial.ttf'],
  condensed: ['ariblk.ttf', 'arialbd.ttf'],
  inter: ['arial.ttf', 'segoeui.ttf'],
};

function escPath(p) {
  return String(p).replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

function escText(t) {
  return String(t == null ? '' : t).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/%/g, '\\%');
}

/** #rrggbb / #rgb -> 0xRRGGBB (formato aceito pelo drawtext). */
function hexColor(value, fallback = '0xFFFFFF') {
  const m = /^#?([a-f\d]{3}|[a-f\d]{6})$/i.exec(String(value || '').trim());
  if (!m) return fallback;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return '0x' + h.toUpperCase();
}

function fontFileFor(params = {}) {
  const list = FONT_FILES[params.font] || FONT_FILES.inter;
  for (const f of list) {
    const full = path.join(FONT_DIR, f);
    try { if (fs.existsSync(full)) return full; } catch (e) { /* noop */ }
  }
  return path.join(FONT_DIR, 'arial.ttf');
}

function clamp01(v) { return Math.max(0, Math.min(1, Number(v) || 0)); }

/**
 * Filtro drawtext de UM clipe de texto.
 * @returns {{filter:string, file:string|null, notes:string[]}}
 */
function drawtextFor(clip, opts = {}) {
  const W = Number(opts.W) || 1920;
  const H = Number(opts.H) || 1080;
  const p = { ...((clip.text && clip.text.params) || {}) };
  const value = String((clip.text && clip.text.text) || p.text || 'Texto');
  const start = Math.max(0, Number(clip.start) || 0);
  const dur = Math.max(0.1, Number(clip.duration) || 1);
  const end = start + dur;
  const notes = [];
  if (!value.trim()) return { filter: '', file: null, notes };

  const fontsize = Math.max(8, Math.round((Number(p.size) || 0.12) * H));
  const color = hexColor(p.color, '0xFFFFFF');
  const shadow = p.shadow !== false;
  const border = !!p.neon;
  const xAlign = p.align || 'center';
  const placement = p.placement || 'center';
  const sizePx = fontsize;
  const pad = Math.round(W * 0.04);

  let x = '(w-text_w)/2';
  if (xAlign === 'left') x = String(pad);
  else if (xAlign === 'right') x = `w-text_w-${pad}`;
  let y = '(h-text_h)/2';
  if (placement === 'lower') y = `h-text_h-${Math.round(H * 0.08)}`;
  else if (placement === 'upper') y = String(Math.round(H * 0.08));

  // Entrada/saída: fade e deslize são expressões nativas (tempo do FFmpeg).
  const enter = p.entrance || 'none';
  const exit = p.exit || 'none';
  const enterDur = Math.max(0.05, Number(p.enterSpeed) || 0.45);
  const exitDur = Math.max(0.05, Number(p.exitSpeed) || 0.45);
  const parts = [];
  if (enter === 'fade') parts.push(`if(lt(t,${(start + enterDur).toFixed(3)}),(t-${start.toFixed(3)})/${enterDur.toFixed(3)})`);
  if (exit === 'fade') parts.push(`if(gt(t,${(end - exitDur).toFixed(3)}),(${end.toFixed(3)}-t)/${exitDur.toFixed(3)})`);
  const alpha = parts.length ? `'${parts[0]}:1'` : null;
  let expr = `drawtext=fontfile='${escPath(fontFileFor(p))}':text='${escText(value)}':fontsize=${fontsize}:fontcolor=${color}@${Number(clip.opacity != null ? clip.opacity : 1)}:x=${x}:y=${y}`;
  if (alpha) expr += `:alpha='min(${parts.join(',')},1)'`;
  expr += `:enable='between(t,${start.toFixed(3)},${end.toFixed(3)})'`;
  if (shadow) {
    expr += `:shadowcolor=0x000000@0.65:shadowx=${Math.round((Number(p.shadowX) || 0.04) * H)}:shadowy=${Math.round((Number(p.shadowY) || 0.05) * H)}`;
  }
  if (border) expr += `:borderw=${Math.max(1, Math.round((Number(p.neonWidth) || 0.018) * H))}:bordercolor=${hexColor(p.neonColor, '0xFF2EA6')}`;
  if (enter === 'slide') {
    // x com deslocamento que zera no fim da entrada.
    const dx = Math.round(W * 0.18);
    expr = expr.replace(/:x=[^:]+/, `:x='${x}+if(lt(t,${(start + enterDur).toFixed(3)}),${dx}*(1-(t-${start.toFixed(3)})/${enterDur.toFixed(3)}),0)'`);
  }
  if (p.mode3d || p.texture && p.texture !== 'none' || p.glow > 0.35) notes.push('3D/textura/brilho do texto são aproximados no modo nativo');
  if (!Number.isFinite(sizePx)) notes.push('tamanho de fonte inválido');
  return { filter: expr, file: null, notes };
}

/** Filtros de uma faixa de efeito (um input -> um output), ou null se não houver equivalente. */
function nativeEffect(effectId, params = {}, opts = {}) {
  const W = Number(opts.W) || 1920;
  const H = Number(opts.H) || 1080;
  const pr = params || {};
  const parts = [];
  if (effectId === 'gpu-color') {
    const b = Number(pr.brightness) || 0;
    const ct = Math.max(0, 1 + (Number(pr.contrast) || 0));
    const sat = Math.max(0, 1 + (Number(pr.saturation) || 0));
    parts.push(`eq=brightness=${b.toFixed(3)}:contrast=${ct.toFixed(3)}:saturation=${sat.toFixed(3)}`);
    if (Number(pr.hue)) parts.push(`hue=h=${(Number(pr.hue) * 180).toFixed(2)}`);
    const grain = Math.max(0, Number(pr.grain) || 0) * 120;
    if (grain > 0.1) parts.push(`noise=alls=${grain.toFixed(1)}:allf=t+u`);
    const v = Math.max(0, Math.min(1, Number(pr.vignette) || 0));
    if (v > 0.001) parts.push(`vignette=angle=${(v * 1.2 + 0.15).toFixed(3)}`);
    return parts.join(',');
  }
  if (effectId === 'gpu-distortion' && Number(pr.mode) === 3) {
    const a = Math.max(0, Math.min(0.12, Number(pr.amount) || 0.018));
    return `rgbashift=rh=${Math.round(a * W)}:bh=${-Math.round(a * W)}`;
  }
  if (effectId === 'gpu-distortion') return null; // ondas/lente: sem filtro nativo equivalente
  if (effectId === 'gpu-bloom') return null;      // tratado como grafo (split/blend) no export
  if (effectId === 'gpu-particles') return null;  // partículas: sem filtro nativo
  return null;
}

/** LUTs embutidas (são filtros JS no app) traduzidas para filtros nativos. */
function nativeLut(lutId, params = {}) {
  const p = params || {};
  const grain = Math.max(0, Math.min(1, Number(p.grain) || 0));
  const v = Math.max(0, Math.min(1, Number(p.vignette) || 0));
  const ct = Number(p.contrast) || 1;
  const tail = `${grain > 0.01 ? ',noise=alls=' + (grain * 60).toFixed(1) + ':allf=t+u' : ''}${v > 0.01 ? ',vignette=angle=' + (v * 1.4 + 0.1).toFixed(3) : ''}`;
  switch (lutId) {
    case 'noir': return `hue=s=0,eq=contrast=${ct.toFixed(2)}:brightness=-0.02${tail}`;
    case 'vintage-8mm': return `curves=preset=vintage,eq=contrast=${ct.toFixed(2)}:saturation=0.8${tail}`;
    case 'teal-orange': return 'colorbalance=rs=0.12:bs=-0.12:rm=0.05:bm=0.08,eq=saturation=1.15';
    case 'cyberpunk': return 'eq=contrast=1.15:saturation=1.3,hue=h=12,colorbalance=bs=0.18:rm=0.06';
    case 'dreamy': return 'gblur=sigma=1.2,eq=brightness=0.04:saturation=0.9';
    case 'bleach-bypass': return 'hue=s=0.35,eq=contrast=1.35:brightness=0.03';
    default: return null;
  }
}

const NATIVE_EFFECTS = new Set(['gpu-color', 'gpu-bloom', 'gpu-particles', 'gpu-distortion']);
const NATIVE_FRAME_EFFECTS = new Set(['gpu-color', 'gpu-bloom']);
const NATIVE_LUTS = new Set(['noir', 'vintage-8mm', 'teal-orange', 'cyberpunk', 'dreamy', 'bleach-bypass']);

module.exports = {
  drawtextFor, nativeEffect, nativeLut, hexColor, fontFileFor, escPath, escText,
  NATIVE_EFFECTS, NATIVE_FRAME_EFFECTS, NATIVE_LUTS,
};
