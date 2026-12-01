/**
 * Smoke test dos efeitos NOVOS com um vídeo REAL COM ROSTO.
 *
 * Sobe o Electron de verdade (janela do app), abre um projeto com um clipe de
 * rosto, roda a análise do MediaPipe (catálogo de rostos) e renderiza cada
 * efeito novo pelo compositor real — o mesmo caminho do preview e do render.
 *
 * Confere: o efeito entrou no quadro (compositor.stats.effects), o quadro mudou
 * de verdade (diferença de pixels contra o quadro sem efeito) e, nos textos,
 * se apareceu tinta na tela. Salva um frame de cada efeito em
 * cache/fx-test/frames para inspeção visual.
 *
 * Rodar: node scripts/smoke-effects.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { _electron } = require('playwright-core');
const ffmpegPath = require('ffmpeg-static');

const VIDEO_EFFECTS = [
  'chaos-blackhole', 'chaos-melt', 'chaos-explode', 'chaos-zoom-punch', 'chaos-bw-zoom', 'chaos-sad',
  'face3d-cabelo-fogo', 'face3d-olho-vermelho', 'face3d-chapeu-festa', 'face3d-pele-alien',
  'chaos-party-zoom', 'chaos-photo-flash', 'chaos-poet', 'chaos-zoom-deep-voice', 'chaos-zoom-high-voice',
  'chaos-echo-last-word', 'face3d-barata-boca', 'face3d-balao-cabeca', 'face3d-sexy', 'face3d-rei-bosta',
  'face3d-calado-poeta', 'face3d-boiola-confetes',
  'chaos-earthquake', 'chaos-implode', 'chaos-tornado', 'chaos-cartoon-bonk', 'chaos-warp', 'chaos-disco',
  'face3d-mosquitos', 'face3d-olho-cor',
  'meme-deep-fried', 'meme-impact', 'meme-dramatic-zoom', 'meme-shake-cam', 'meme-fisheye',
  'meme-kaleido', 'meme-mirror-loop', 'meme-tall', 'meme-wide', 'meme-spin',
  'meme-roll', 'meme-flip', 'meme-pixelate', 'meme-vhs', 'meme-crt',
  'meme-glitch', 'meme-datamosh', 'meme-zoom-recursive', 'meme-rainbow-strobe', 'meme-confetti',
  'meme-emoji-rain', 'meme-fire-edges', 'meme-speed-lines', 'meme-halftone', 'meme-nuke',
  'meme-ghost-trails', 'meme-strobe', 'meme-camera-drop', 'meme-3d-tilt', 'meme-pulse',
  'meme-wobble', 'meme-squeeze', 'meme-jumpscare', 'meme-boom', 'meme-blackout',
  'meme-spotlight', 'meme-prism', 'meme-double-vision', 'meme-static', 'meme-tv-off',
  'meme-old-film', 'meme-thermal', 'meme-cartoon', 'meme-bubbles', 'meme-hearts',
  'meme-star-wipe', 'meme-lens-flare', 'meme-freeze-frame', 'meme-xray', 'meme-rewind',
  'meme-boomerang', 'meme-cartoon-speed', 'meme-disco', 'meme-melt-cam', 'meme-paparazzi',
  'meme-underwater-cam', 'meme-god-rays', 'meme-hypno', 'meme-bullet-time', 'meme-censor',
];
const TEXT_STYLES = ['coin3d', 'float', 'explode', 'particles', 'vortex', 'melt', 'sad', 'slam', 'ransom', 'hologram', 'wave', 'stamp',
  'panel', 'bg-rays', 'bg-fire', 'bg-particles', 'blast', 'neon-sparks', 'tile', 'spotlight', 'curtain', 'fabric'];

/* ---------------- vídeo de teste (rosto) ---------------- */
// Rosto REAL em movimento (não é foto com zoom): é o que revela falha de
// rastreio que a imagem parada esconde. Clipes do Pexels (licença livre),
// reencodados pequenos e com CRF 32 para simular imagem ruim:
//   face-talk.mp4   = homem falando (boca abre/fecha, cabeça se mexe)
//   face-motion.mp4 = homem balançando a cabeça, sem falar
//   curl -o face-talk-src.mp4 \
//     https://videos.pexels.com/video-files/8550466/8550466-hd_1280_720_30fps.mp4
//   ffmpeg -ss 2 -i face-talk-src.mp4 -t 3.2 -vf scale=640:360,fps=24 \
//     -c:v libx264 -crf 32 -pix_fmt yuv420p -an face-talk.mp4
const fxDir = path.join(root, 'cache', 'fx-test');
const motionCandidates = ['face-talk.mp4', 'face-motion.mp4']
  .map((name) => path.join(fxDir, name))
  .filter((file) => fs.existsSync(file));
const videoFile = motionCandidates[0] || path.join(fxDir, 'face.mp4');
if (!fs.existsSync(videoFile)) {
  const portrait = path.join(fxDir, 'portrait.jpg');
  if (!fs.existsSync(portrait)) {
    console.error('Falta cache/fx-test/portrait.jpg (rosto de teste).');
    process.exit(1);
  }
  const gen = spawnSync(ffmpegPath, ['-y', '-hide_banner', '-loglevel', 'error',
    '-loop', '1', '-i', portrait,
    '-vf', 'scale=1280:-2,zoompan=z=1.02+0.03*sin(on/8):x=iw/2-(iw/zoom/2)+40*sin(on/12):y=ih/2-(ih/zoom/2)+25*cos(on/9):d=72:s=640x360:fps=24,format=yuv420p',
    '-t', '3', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '28', '-movflags', '+faststart', videoFile,
  ], { encoding: 'utf8' });
  if (gen.status !== 0) throw new Error('ffmpeg do vídeo de teste falhou: ' + gen.stderr);
}

/* ---------------- projeto temporário ---------------- */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vcut-fx-smoke-'));
const projectDir = path.join(tmp, 'proj');
const userData = path.join(tmp, 'userdata');
fs.mkdirSync(projectDir, { recursive: true });
fs.mkdirSync(userData, { recursive: true });
fs.copyFileSync(videoFile, path.join(projectDir, 'face.mp4'));

const projectFile = path.join(projectDir, 'project.vcut');
fs.writeFileSync(projectFile, JSON.stringify({
  version: 1,
  name: 'fx-smoke',
  fps: 24,
  width: 640,
  height: 360,
  media: [{ id: 'm1', name: 'face.mp4', file: 'face.mp4', kind: 'video', duration: 3, hasAudio: false, width: 640, height: 360 }],
  tracks: [],
  markers: [],
  mediaRanges: {},
}, null, 2), 'utf8');

const problems = [];
let app = null;
try {
  app = await _electron.launch({
    args: ['.'],
    cwd: root,
    env: { ...process.env, VCUT_USERDATA: userData },
    timeout: 90000,
  });
  const page = await app.firstWindow();
  page.on('console', (m) => {
    if (m.type() === 'error' || /\[catalog\]/.test(m.text())) problems.push('console: ' + m.text());
  });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await page.waitForFunction(() => !!(window.__vcut && window.__vcut.ready), null, { timeout: 90000 });
  console.log('app pronto, abrindo projeto…');
  await page.evaluate((file) => window.api.project.openPath(file), projectFile);
  console.log('analisando rostos do vídeo e renderizando cada efeito… (pode levar ~1 min na 1ª vez)');
  const out = await page.evaluate(async ({ effects, styles, videoPath }) => {
    const V = window.__vcut;
    const state = V.state;
    const pool = V.pool;
    const comp = V.compositor;
    const tracking = V.tracking;
    const catalog = V.catalog;
    const errors = [];
    const results = [];
    const frames = [];

    let media = state.project.media.find((m) => m.kind === 'video');
    if (!media) {
      // openPath carrega no processo principal; aqui a biblioteca é preenchida
      // pelo mesmo caminho do drag & drop do app.
      const items = await V.api.media.importPaths([videoPath]);
      for (const item of items || []) state.upsertMedia(item);
      media = state.project.media.find((m) => m.kind === 'video') || (items || []).find((m) => m.kind === 'video');
    }
    if (!media) throw new Error('mídia de vídeo não carregada no projeto');
    comp.resize(640, 360);

    const videoClip = { id: 'c1', type: 'video', mediaId: media.id, start: 0, duration: 3, in: 0, out: 3, enabled: true };
    const fxTrack = { id: 'fx', type: 'effect', name: 'FX', clips: [], hidden: false };
    const videoTrack = { id: 'v1', type: 'video', name: 'V1', clips: [videoClip], hidden: false };
    const textTrack = { id: 't1', type: 'video', name: 'T1', clips: [] };
    state.project.tracks = [fxTrack, videoTrack, textTrack];

    // Catálogo de rostos (MediaPipe FaceLandmarker em modo vídeo).
    // O caminho rápido (FFmpeg extrai os quadros de uma vez, sem seek) falhava
    // em SILÊNCIO e o catálogo caía no caminho lento sem ninguém ver — por isso
    // a instrumentação abaixo registra qual caminho realmente produziu amostras.
    const fast = { frames: 0, samples: 0, boxes: 0, imgCalls: 0, videoCalls: 0 };
    const detectOnImages = catalog.detectOnImages.bind(catalog);
    catalog.detectOnImages = async (...args) => {
      const r = await detectOnImages(...args);
      fast.frames += (r || []).length;
      return r;
    };
    const detectFaceFrame = tracking.detectFaceFrame.bind(tracking);
    tracking.detectFaceFrame = (det, useVideo, el) => {
      if (el && el.tagName === 'IMG') fast.imgCalls++; else fast.videoCalls++;
      return detectFaceFrame(det, useVideo, el);
    };
    // Roda a detecção direto (sem cache) para provar que a extração por FFmpeg
    // entrega amostras de verdade; o catálogo normal pode vir do cache.
    try {
      const probe = await catalog.detectFaces(media, Math.max(1, Number(media.duration) || 3), { fps: 15 });
      const list = (probe && probe.frames) || [];
      fast.samples = list.length;
      fast.boxes = list.reduce((a, f) => a + ((f.boxes || []).length), 0);
    } catch (e) { errors.push('detecção rápida: ' + e.message); }
    catalog.detectOnImages = detectOnImages;
    tracking.detectFaceFrame = detectFaceFrame;
    try { await catalog.build(media.id); } catch (e) { errors.push('catálogo: ' + e.message); }
    const boxes = tracking.faceCatalogBoxes(media.id, 1.2) || [];
    const faceBoxes = boxes.length;

    const stats = (step = 5) => {
      const c = comp.canvas;
      const g = c.getContext('2d');
      const img = g.getImageData(0, 0, c.width, c.height).data;
      let lum = 0;
      let n = 0;
      let ink = 0;
      const samples = [];
      for (let y = 0; y < c.height; y += step) {
        for (let x = 0; x < c.width; x += step) {
          const i = (y * c.width + x) * 4;
          const l = img[i] * 0.299 + img[i + 1] * 0.587 + img[i + 2] * 0.114;
          lum += l;
          n++;
          if (l > 38) ink++;
          samples.push(l);
        }
      }
      return { lum: lum / Math.max(1, n), ink, samples };
    };
    const diff = (a, b) => {
      let s = 0;
      const n = Math.min(a.length, b.length);
      for (let i = 0; i < n; i++) s += Math.abs(a[i] - b[i]);
      return s / Math.max(1, n);
    };
    // Efeito pequeno (olho, mosquito) muda poucos pixels mas muda MUITO: a média
    // do quadro inteiro esconde isso. Contar pixels alterados resolve.
    const changed = (a, b) => {
      let n = 0;
      const len = Math.min(a.length, b.length);
      for (let i = 0; i < len; i++) if (Math.abs(a[i] - b[i]) > 10) n++;
      return n;
    };
    const renderAt = async (t) => {
      await pool.syncAsync(t, 8000);
      comp.render(t);
    };
    const capture = () => {
      const small = document.createElement('canvas');
      small.width = 320;
      small.height = 180;
      small.getContext('2d').drawImage(comp.canvas, 0, 0, 320, 180);
      return small.toDataURL('image/jpeg', 0.72);
    };

    // ---------- efeitos de vídeo ----------
    for (const id of effects) {
      const mod = V.registry.get(id);
      if (!mod) { errors.push('módulo ausente: ' + id); continue; }
      const params = V.registry.defaults(id, state);
      const clip = { id: 'f-' + id, type: 'effect', effectId: id, start: 0, duration: 3, enabled: true, params };
      let applied = 0;
      let best = 0;
      let bestChanged = 0;
      let at = null;
      let snapScore = -1;
      let snapAt = null;
      // Cada instante é comparado com ele MESMO sem efeito: em vídeo com
      // movimento, comparar com outro quadro mede o movimento do vídeo, não o
      // efeito (foi assim que efeito que não desenha nada passou no teste).
      for (const t of [0.9, 1.5, 2.1, 2.7]) {
        fxTrack.clips = [];
        await renderAt(t);
        const base = stats();
        fxTrack.clips = [clip];
        await renderAt(t);
        const st = stats();
        const d = diff(base.samples, st.samples);
        const ch = changed(base.samples, st.samples);
        applied = Math.max(applied, comp.stats.effects || 0);
        if (d > best) { best = d; at = t; }
        bestChanged = Math.max(bestChanged, ch);
        // O retrato prefere um quadro com conteúdo (não o vazio do fim da explosão).
        const score = d * (st.lum > 10 ? 1 : 0.15) + Math.min(6, st.lum * 0.05);
        if (score > snapScore) { snapScore = score; snapAt = t; }
      }
      fxTrack.clips = [clip];
      if (snapAt != null) {
        await renderAt(snapAt);
        frames.push({ id, data: capture() });
      }
      results.push({ id, kind: 'video', applied, diff: Number(best.toFixed(2)), changed: bestChanged, at: snapAt });
    }

    // ---------- textos (sobre fundo preto, para medir a tinta) ----------
    fxTrack.clips = [];
    videoTrack.hidden = true;
    for (const style of styles) {
      const id = 'text-' + style;
      const params = V.registry.defaults(id, state);
      if (!params || !Object.keys(params).length) { errors.push('template de texto ausente: ' + id); continue; }
      textTrack.clips = [{ id: 't-' + style, type: 'text', start: 0, duration: 3, enabled: true, text: { templateId: id, text: 'VORTEX CUT', params } }];
      let ink = 0;
      let at = null;
      for (const t of [0.4, 0.9, 1.5, 2.3]) {
        await renderAt(t);
        const st = stats();
        if (st.ink > ink) { ink = st.ink; at = t; }
      }
      if (at != null) {
        await renderAt(at);
        frames.push({ id, data: capture() });
      }
      results.push({ id, kind: 'text', applied: ink > 0 ? 1 : 0, ink, at });
    }
    textTrack.clips = [];
    videoTrack.hidden = false;

    // ---------- áudio embutido nos efeitos de vídeo (audioFx) ----------
    // Renderiza um tom de verdade por cada preset: prova que o clipe do efeito
    // de vídeo consegue processar o som geral (nada de cadeia muda).
    const audioChecks = [];
    try {
      const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const presets = ['reverb', 'echo', 'space', 'muffle', 'tinny', 'underwater', 'drive', 'radio', 'bitcrush', 'tremolo', 'flanger', 'warp'];
      for (const preset of presets) {
        const octx = new OAC(2, 24000, 48000);
        const buf = octx.createBuffer(1, 24000, 48000);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.sin((i / 48000) * 2 * Math.PI * 440) * 0.4;
        const srcNode = octx.createBufferSource();
        srcNode.buffer = buf;
        const chain = V.audio.buildAudioFxChain(octx, { preset, mix: 1 });
        srcNode.connect(chain.input);
        chain.output.connect(octx.destination);
        srcNode.start(0);
        const rendered = await octx.startRendering();
        const out = rendered.getChannelData(0);
        let sum = 0;
        for (let i = 0; i < out.length; i++) sum += out[i] * out[i];
        audioChecks.push({ preset, rms: Number(Math.sqrt(sum / out.length).toFixed(4)) });
      }
      fxTrack.clips = [{ id: 'au1', type: 'effect', effectId: 'meme-vhs', start: 0, duration: 3, enabled: true, params: {} }];
      const picked = V.audio.audioEffectClips().filter((it) => it.mod && it.mod.category === 'video');
      audioChecks.push({ preset: 'roteamento-da-timeline', rms: picked.length ? 1 : 0 });
      fxTrack.clips = [];
    } catch (e) { errors.push('áudio do efeito: ' + e.message); }

    return { faceBoxes, results, frames, errors, fast, audioChecks };
  }, { effects: VIDEO_EFFECTS, styles: TEXT_STYLES, videoPath: path.join(projectDir, 'face.mp4') });

  /* ---------------- relatório ---------------- */
  const framesDir = path.join(fxDir, 'frames');
  fs.rmSync(framesDir, { recursive: true, force: true });
  fs.mkdirSync(framesDir, { recursive: true });
  out.frames.forEach((f, i) => {
    const buf = Buffer.from(String(f.data).split(',')[1] || '', 'base64');
    fs.writeFileSync(path.join(framesDir, `${String(i).padStart(2, '0')}-${f.id}.jpg`), buf);
  });

  console.log(`\nrostos detectados no vídeo (amostra 1,2 s): ${out.faceBoxes}`);
  const failures = [];
  if (out.faceBoxes < 1) failures.push('NENHUM rosto detectado no vídeo de teste');
  console.log(`catálogo: ${out.fast.frames} amostras pela extração rápida, ${out.fast.samples} no total, ${out.fast.boxes} rostos`);
  console.log(`  detecções: ${out.fast.imgCalls} em imagens extraídas, ${out.fast.videoCalls} por seek`);
  if (!out.fast.frames) failures.push('extração rápida não produziu amostras (análise caiu no seek lento)');
  console.log('\náudio dos efeitos de vídeo (RMS de um tom processado):');
  for (const a of out.audioChecks || []) {
    const ok = a.rms >= 0.01;
    if (!ok) failures.push(`áudio ${a.preset}: RMS ${a.rms} (cadeia muda)`);
    console.log(`  ${ok ? '\x1b[32m✓' : '\x1b[31m✗'} ${a.preset.padEnd(24)} rms=${a.rms}`);
  }
  for (const r of out.results) {
    if (r.kind === 'video') {
      const isFace = r.id.startsWith('face3d-');
      // efeito facial pode não ter rosto em todos os instantes: só precisa ter aplicado e mudado o quadro
      const ok = r.applied >= 1 && (r.diff >= (isFace ? 0.6 : 3) || r.changed >= 5);
      if (!ok) failures.push(`${r.id}: aplicado=${r.applied} diff=${r.diff} pixels=${r.changed}`);
      console.log(`  ${ok ? '\x1b[32m✓' : '\x1b[31m✗'} ${r.id.padEnd(24)} aplicado=${r.applied} diff=${r.diff.toFixed(2).padStart(6)} px=${String(r.changed).padStart(5)} (t=${r.at})`);
    } else {
      const ok = r.applied >= 1 && r.ink > 20;
      if (!ok) failures.push(`${r.id}: ink=${r.ink}`);
      console.log(`  ${ok ? '\x1b[32m✓' : '\x1b[31m✗'} ${r.id.padEnd(24)} tinta=${String(r.ink).padStart(5)} px (t=${r.at})`);
    }
  }
  if (out.errors.length) {
    console.log('\navisos:');
    for (const e of out.errors) console.log('  - ' + e);
  }
  const realProblems = problems.filter((p) => !/autoplay|play\(\) failed|NotAllowedError/i.test(p));
  if (realProblems.length) {
    console.log('\nerros do renderer:');
    for (const p of realProblems.slice(0, 10)) console.log('  - ' + p);
  }
  if (failures.length) {
    console.log('\n\x1b[31mFALHOU:\x1b[0m');
    for (const f of failures) console.log('  - ' + f);
    process.exitCode = 1;
  } else {
    console.log(`\n\x1b[32mOK — ${out.results.length} efeitos novos renderizados com rosto real. Frames em cache/fx-test/frames\x1b[0m`);
  }
} catch (e) {
  console.log('\x1b[31mFALHOU:\x1b[0m ' + (e && e.message));
  if (problems.length) console.log('avisos do renderer:\n  ' + problems.slice(0, 10).join('\n  '));
  process.exitCode = 1;
} finally {
  try { if (app) await app.close(); } catch (e) { /* noop */ }
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* noop */ }
}
