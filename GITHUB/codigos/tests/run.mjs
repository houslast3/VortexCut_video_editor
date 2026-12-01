/**
 * Testes de módulos (sem Electron, sem navegador).
 *
 * Cobrem o que não precisa de tela: efeitos carregam, parâmetros universais
 * de texto existem em TODOS os estilos, gatilhos por gesto respondem,
 * render offline gera WAV válido, config não tem YOLO e o FFmpeg funciona.
 *
 * Rodar: npm test
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ffmpegPath = require('ffmpeg-static');
const ffprobePath = require('ffprobe-static').path;

let pass = 0;
const failures = [];
async function test(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    pass++;
    console.log(`  \x1b[32m✓\x1b[0m ${name} \x1b[90m(${Date.now() - t0}ms)\x1b[0m`);
  } catch (e) {
    failures.push({ name, error: e });
    console.log(`  \x1b[31m✗ ${name}\x1b[0m`);
    console.log('     ' + String((e && e.message) || e).split('\n').join('\n     '));
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertiva falhou'); }

/**
 * Canvas 2D falso para executar o código de verdade dos efeitos: registra as
 * chamadas, acusa coordenada NaN e devolve pixels sintéticos para leitura.
 */
const ALL_RECS = [];
function mockCtx(w = 800, h = 600) {
  const rec = { calls: 0, bad: 0, fills: 0, strokes: 0, draws: 0, clips: 0, reads: 0, writes: 0, texts: 0 };
  ALL_RECS.push(rec);
  const num = (name, args) => {
    rec.calls++;
    for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) rec.bad++;
    if (args.some((a) => typeof a === 'number' && !Number.isFinite(a))) rec[name] = (rec[name] || 0) + 1;
  };
  const grad = { addColorStop(a, b) { num('stop', [a]); if (typeof b === 'string' && /NaN|undefined/.test(b)) rec.bad++; } };
  const ctx = {
    canvas: { width: w, height: h },
    save() {}, restore() {},
    setTransform() {}, translate(...a) { num('translate', a); }, scale(...a) { num('scale', a); },
    rotate(...a) { num('rotate', a); }, transform(...a) { num('transform', a); },
    beginPath() {}, closePath() {},
    moveTo(...a) { num('moveTo', a); }, lineTo(...a) { num('lineTo', a); },
    arc(...a) { num('arc', a); }, ellipse(...a) { num('ellipse', a); },
    quadraticCurveTo(...a) { num('quad', a); }, bezierCurveTo(...a) { num('bezier', a); },
    rect(...a) { num('rect', a); }, fillRect(...a) { num('fillRect', a); }, clearRect(...a) { num('clearRect', a); },
    fill() { rec.fills++; }, stroke() { rec.strokes++; }, clip() { rec.clips++; },
    fillText(...a) { rec.texts++; num('fillText', a); }, strokeText(...a) { num('strokeText', a); },
    measureText(s) { return { width: String(s == null ? '' : s).length * 12 }; },
    createLinearGradient(...a) { num('lg', a); return grad; },
    createRadialGradient(...a) { num('rg', a); return grad; },
    createPattern() { return {}; },
    drawImage(...a) { rec.draws++; num('drawImage', a); },
    getImageData(x, y, gw, gh) {
      rec.reads++;
      const W = Math.max(1, Math.abs(Math.round(gw)) || 1);
      const H = Math.max(1, Math.abs(Math.round(gh)) || 1);
      const data = new Uint8ClampedArray(W * H * 4);
      for (let i = 0; i < data.length; i += 4) {
        data[i] = 120;
        data[i + 1] = 110;
        data[i + 2] = 100;
        data[i + 3] = 255;
      }
      return { width: W, height: H, data };
    },
    putImageData() { rec.writes++; },
    set font(v) {}, set textAlign(v) {}, set textBaseline(v) {}, set letterSpacing(v) {},
    set globalAlpha(v) { if (typeof v === 'number' && !Number.isFinite(v)) rec.bad++; },
    set globalCompositeOperation(v) {}, set fillStyle(v) {}, set strokeStyle(v) {},
    set lineWidth(v) { if (typeof v === 'number' && !Number.isFinite(v)) rec.bad++; },
    set lineCap(v) {}, set lineJoin(v) {}, set shadowColor(v) {}, set shadowBlur(v) {}, set filter(v) {},
  };
  return { ctx, rec };
}

/** document falso com canvas: o motor de texto e os efeitos criam canvas próprios. */
function installMockDocument() {
  global.document = {
    createElement(tag) {
      const el = { tagName: String(tag).toUpperCase(), width: 320, height: 180 };
      el.getContext = () => mockCtx(el.width, el.height).ctx;
      return el;
    },
  };
}

function faceFeatures() {
  return {
    parts: {
      face: [[0.04, 0.06], [0.96, 0.06], [0.98, 0.92], [0.04, 0.92]],
      eyes: [
        [[0.18, 0.3], [0.34, 0.28], [0.35, 0.4], [0.19, 0.41]],
        [[0.62, 0.28], [0.79, 0.3], [0.78, 0.41], [0.61, 0.4]],
      ],
      mouth: [[0.3, 0.68], [0.7, 0.68], [0.68, 0.8], [0.32, 0.8]],
    },
    eyes: [{ x: 0.26, y: 0.35, rx: 0.07, ry: 0.04 }, { x: 0.7, y: 0.35, rx: 0.07, ry: 0.04 }],
    mouth: { x: 0.5, y: 0.74, w: 0.4, h: 0.14 },
    head3d: { yaw: 0.18, pitch: 0.04, roll: 0.07 },
  };
}

const NEW_TEXT_STYLES = ['coin3d', 'float', 'explode', 'particles', 'vortex', 'melt', 'sad', 'slam', 'ransom', 'hologram', 'wave', 'stamp',
  // Designs 2026: fundo (painel/raios/fogo/partículas), explosão, neon com faíscas,
  // texto repetido em grade, holofote, cortina e tecido rasgado.
  'panel', 'bg-rays', 'bg-fire', 'bg-particles', 'blast', 'neon-sparks', 'tile', 'spotlight', 'curtain', 'fabric'];
const NEW_VIDEO_EFFECTS = [
  'chaos-blackhole', 'chaos-melt', 'chaos-explode', 'chaos-zoom-punch', 'chaos-bw-zoom', 'chaos-sad',
  'face3d-cabelo-fogo', 'face3d-olho-vermelho', 'face3d-chapeu-festa', 'face3d-pele-alien',
  'chaos-party-zoom', 'chaos-photo-flash', 'chaos-poet', 'chaos-zoom-deep-voice', 'chaos-zoom-high-voice',
  'chaos-echo-last-word', 'face3d-barata-boca', 'face3d-balao-cabeca', 'face3d-sexy', 'face3d-rei-bosta',
  'face3d-calado-poeta', 'face3d-boiola-confetes',
  'chaos-earthquake', 'chaos-implode', 'chaos-tornado', 'chaos-cartoon-bonk', 'chaos-warp', 'chaos-disco',
  'face3d-mosquitos', 'face3d-olho-cor',
  // Lote meme/chaos sem detecção de rosto.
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
  // Lote cômico extra (sem detecção de rosto).
  'meme-boomerang', 'meme-cartoon-speed', 'meme-disco', 'meme-melt-cam', 'meme-paparazzi',
  'meme-underwater-cam', 'meme-god-rays', 'meme-hypno', 'meme-bullet-time', 'meme-censor',
];

global.window = {};
const textEngine = await import(pathToFileURL(path.join(root, 'renderer/js/engine/text-engine.js')).href);
global.window.VortexText = {
  baseParams: (extra = []) => textEngine.baseParams(extra),
  render() {},
};
const conditions = await import(pathToFileURL(path.join(root, 'renderer/js/engine/conditions.js')).href);
const offline = await import(pathToFileURL(path.join(root, 'renderer/js/engine/offline.js')).href);

async function loadEffects(dir) {
  const out = [];
  const folder = path.join(root, 'effects', dir);
  for (const file of fs.readdirSync(folder).filter((f) => f.endsWith('.js')).sort()) {
    const mod = await import(pathToFileURL(path.join(folder, file)).href);
    out.push({ file, def: mod.default || mod });
  }
  return out;
}

const videoEffects = await loadEffects('video');
const textEffects = await loadEffects('text');
const audioEffects = await loadEffects('audio');
const lutEffects = await loadEffects('lut');
const transitionEffects = await loadEffects('transition');

console.log('\n\x1b[1mVortexCut — testes de módulos\x1b[0m\n');

await test('efeitos carregam com id, categoria e parâmetros válidos', async () => {
  const all = [...videoEffects, ...textEffects, ...audioEffects, ...lutEffects];
  assert(all.length > 30, 'poucos efeitos: ' + all.length);
  for (const { def, file } of all) {
    assert(def && typeof def === 'object', file + ': sem export default');
    assert(def.id && typeof def.id === 'string', file + ': sem id');
    assert(['video', 'text', 'audio', 'lut'].includes(def.category), file + ': categoria inválida');
    assert(Array.isArray(def.params), file + ': sem params');
    for (const p of def.params) {
      assert(p.key && p.label, file + ': parâmetro sem key/label');
      if (p.min != null && p.max != null) assert(p.min <= p.max, file + ': faixa inválida em ' + p.key);
    }
  }
  assert(videoEffects.length >= 14, 'esperado >= 14 efeitos de vídeo, veio ' + videoEffects.length);
  assert(textEffects.length === 34, 'esperado 34 estilos de texto, veio ' + textEffects.length);
});

await test('transições GPU têm estilos válidos, prévia e progresso automático', async () => {
  const previews = new Set(['wipe', 'iris', 'diagonal', 'blinds', 'mosaic', 'clock', 'wave']);
  const ids = new Set();
  for (const { def, file } of transitionEffects) {
    assert(def.category === 'transition', file + ': categoria de transição inválida');
    assert(def.gpu === 'transition' && def.gpuAutoProgress === true, file + ': shader ou progresso automático ausente');
    assert(Number(def.defaultDuration) > 0 && Number(def.defaultDuration) <= 2, file + ': duração padrão fora do intervalo esperado');
    assert(previews.has(def.preview), file + ': miniatura CSS ausente ou inválida');
    assert(!ids.has(def.id), file + ': id de transição duplicado');
    ids.add(def.id);
  }
  assert(previews.size === transitionEffects.length, 'cada miniatura deve corresponder a uma transição');
  const general = transitionEffects.find(({ def }) => def.id === 'gpu-transition');
  assert(general, 'transição configurável ausente');
  const kind = general.def.params.find((param) => param.key === 'kind');
  assert(kind && kind.options.length >= 10, 'seletor de estilos não oferece as novas opções');
});

await test('transições ficam centradas em cortes conectados e rejeitam gaps', async () => {
  const { addTransitionAtJoin } = await import(pathToFileURL(path.join(root, 'renderer/js/ui/actions.js')).href);
  const { nearestConnectedCut, transitionAtTime } = await import(pathToFileURL(path.join(root, 'renderer/js/engine/transitions.js')).href);
  const mod = transitionEffects.find(({ def }) => def.id === 'transition-iris').def;
  const outgoing = { id: 'out', type: 'video', mediaId: 'media-out', start: 0, duration: 3, enabled: true };
  const incoming = { id: 'in', type: 'video', mediaId: 'media-in', start: 3, duration: 4, enabled: true };
  const track = { id: 'video-1', type: 'video', clips: [outgoing, incoming] };
  const state = {
    project: { tracks: [track] },
    track: () => track,
    clip: (id) => track.clips.find((clip) => clip.id === id),
    checkpoint() {},
    select(id) { this.selected = id; },
    markChanged() {},
  };
  const ctx = { state, registry: { get: () => mod, defaults: () => ({ progress: 0.5, softness: 0.08 }) } };
  const cut = nearestConnectedCut(track, 3.04, 0.05);
  assert(cut && cut.outgoing.id === outgoing.id && cut.incoming.id === incoming.id, 'corte conectado não encontrado');
  const transition = addTransitionAtJoin(ctx, mod.id, track.id, outgoing.id, incoming.id);
  assert(transition && transition.duration === 1.2, 'duração padrão da transição não aplicada');
  const pair = transitionAtTime(track, 3);
  assert(pair && pair.start === 2.4 && pair.end === 3.6, 'janela de transição não ficou centrada na junção');
  assert(!transitionAtTime(track, 2.3) && !transitionAtTime(track, 3.6), 'transição ativa fora de sua janela');
  incoming.start = 3.2;
  assert(!nearestConnectedCut(track, 3, 0.5), 'aceitou um corte com gap');
});

await test('todo efeito de texto aceita cor, sombra, fonte, animação, 3D, textura, neon e brilho', async () => {
  const keys = textEngine.TEXT_BASE_PARAMS.map((p) => p.key);
  const required = ['color', 'shadowColor', 'shadow', 'font', 'entrance', 'exit', 'mode3d', 'texture', 'neon', 'glow'];
  for (const k of required) assert(keys.includes(k), 'motor sem parâmetro universal: ' + k);
  for (const { def, file } of textEffects) {
    const own = new Set(def.params.map((p) => p.key));
    for (const k of required) assert(own.has(k), `${file}: falta o parâmetro universal "${k}"`);
    assert(def.text && typeof def.text.render === 'function', file + ': sem render');
  }
});

await test('gatilhos por gesto têm intensidade contínua (0..1)', async () => {
  const cond = [{ type: 'mouthOpen', op: '>', value: 0.3, ramp: 0.25, hold: 0 }];
  const closed = conditions.evaluateConditions(cond, { mouthOpen: 0.05 });
  assert(!closed.active && closed.level === 0, 'boca fechada deveria desligar');
  const half = conditions.evaluateConditions(cond, { mouthOpen: 0.42 });
  assert(half.active && half.level > 0 && half.level < 1, 'boca entreaberta deveria ser parcial');
  const open = conditions.evaluateConditions(cond, { mouthOpen: 0.9 });
  assert(open.active && open.level > 0.99, 'boca aberta deveria ser intensidade máxima');
  const inverted = conditions.evaluateConditions([{ ...cond[0], not: true }], { mouthOpen: 0.9 });
  assert(!inverted.active, 'condição invertida falhou');
  const smile = conditions.evaluateConditions([{ type: 'smile', op: '>', value: 0.4 }], { smile: 0.75 });
  assert(smile.active && smile.level > 0, 'sorriso não ativou');
});

await test('efeitos reativos já nascem com o gatilho configurado', async () => {
  const reactive = videoEffects.filter(({ def }) => Array.isArray(def.defaultConditions) && def.defaultConditions.length);
  const ids = reactive.map(({ def }) => def.id);
  for (const id of ['face3d-fogo-boca', 'face3d-sorriso-brilho', 'face3d-olhos-raio', 'face3d-fala-ondas']) {
    assert(ids.includes(id), 'efeito reativo ausente: ' + id);
  }
  assert(reactive.length >= 4, 'poucos efeitos reativos');
});

await test('sons embutidos existem e são guiados por offset/volume', async () => {
  const withSound = [...videoEffects, ...textEffects].filter(({ def }) => Array.isArray(def.sounds) && def.sounds.length);
  assert(withSound.length >= 6, 'poucos efeitos com som: ' + withSound.length);
  for (const { def, file } of withSound) {
    for (const snd of def.sounds) {
      assert(snd.file, file + ': som sem arquivo');
      assert(fs.existsSync(path.join(root, 'assets/sfx', snd.file)), file + ': som ausente assets/sfx/' + snd.file);
      const keys = def.params.map((p) => p.key);
      assert(keys.includes(snd.offsetParam), file + ': offsetParam inexistente');
      assert(keys.includes(snd.volumeParam), file + ': volumeParam inexistente');
    }
  }
  assert(fs.existsSync(path.join(root, 'assets/sfx/tv-static.wav')), 'ruído de TV ausente');
});

await test('todo efeito de áudio liga entrada → saída sem valor inválido', async () => {
  // Mock mínimo de AudioContext: grafo de conexões real para provar que cada
  // cadeia chega na saída (efeito que "não faz nada" reprova aqui).
  const param = (v) => ({
    value: v,
    setTargetAtTime(x) { if (!Number.isFinite(Number(x))) throw new Error('valor inválido em AudioParam'); },
    setValueAtTime() {}, linearRampToValueAtTime() {},
  });
  const makeCtx = () => {
    const nodes = [];
    const node = (extra = {}) => {
      const rec = { out: new Set(), ...extra };
      rec.connect = (dest) => { if (!dest) throw new Error('connect sem destino'); rec.out.add(dest); return dest; };
      rec.disconnect = () => {};
      nodes.push(rec);
      return rec;
    };
    const ctx = {
      sampleRate: 48000, currentTime: 0,
      createGain: () => node({ gain: param(1) }),
      createBiquadFilter: () => node({ type: 'lowpass', frequency: param(1000), Q: param(1), gain: param(0) }),
      createDelay: () => node({ delayTime: param(0.1) }),
      createWaveShaper: () => node({ curve: null, oversample: 'none' }),
      createConvolver: () => node({ buffer: null }),
      createOscillator: () => node({ type: 'sine', frequency: param(1), start() {}, stop() {} }),
      createStereoPanner: () => node({ pan: param(0) }),
      createDynamicsCompressor: () => node({
        threshold: param(-24), ratio: param(4), attack: param(0.01), release: param(0.25), knee: param(30),
      }),
      createChannelSplitter: () => node(),
      createChannelMerger: () => node(),
      createBuffer: (ch, len, rate) => ({
        numberOfChannels: ch, length: len, sampleRate: rate, duration: len / rate,
        getChannelData: () => new Float32Array(len),
      }),
      createBufferSource: () => node({ buffer: null, playbackRate: param(1), start() {}, stop() {} }),
      createMediaStreamDestination: () => node({ stream: {} }),
      createAnalyser: () => node({ fftSize: 2048, frequencyBinCount: 1024, connect: (d) => d }),
    };
    return { ctx, nodes };
  };
  for (const { def, file } of audioEffects) {
    const { ctx } = makeCtx();
    const params = def.params.reduce((acc, p) => { acc[p.key] = p.default; return acc; }, {});
    const chain = await def.audio.create(ctx, params, { state: {}, clip: null });
    assert(chain && chain.input && chain.output, file + ': cadeia sem input/output');
    // alcance input → output
    const seen = new Set([chain.input]);
    const queue = [chain.input];
    let reached = false;
    while (queue.length) {
      const cur = queue.shift();
      if (cur === chain.output) { reached = true; break; }
      for (const next of cur.out || []) if (!seen.has(next)) { seen.add(next); queue.push(next); }
    }
    assert(reached, `${file}: o som entra mas não chega na saída (efeito mudo)`);
    if (chain.update) chain.update(params);
  }
});

await test('estilos de texto cobrem laser, 3D, física, TV e chrome', async () => {

await test('sons de texto são coletados e efeito de vídeo não toca SFX solto', async () => {
  // Regressão: collectSounds() usava `fromTime` sem receber o parâmetro, o que
  // lançava ReferenceError e deixava o player E o render sem áudio. Agora os
  // efeitos de vídeo não declaram mais `sounds` (usam `audioFx`): só textos e
  // efeitos de áudio produzem SFX embutido.
  const { AudioEngine } = await import(pathToFileURL(path.join(root, 'renderer/js/engine/audio.js')).href);
  const tpl = textEffects.find((e) => e.def.id === 'text-explode').def;
  const state = {
    project: { tracks: [
      { id: 'v1', type: 'video', clips: [
        { id: 't1', enabled: true, type: 'text', start: 2, duration: 5, text: { templateId: 'text-explode', params: { soundOffset: 0.5, soundVolume: 0.8 } } },
      ] },
      { id: 'fx', type: 'effect', clips: [
        { id: 'c1', enabled: true, type: 'effect', effectId: 'meme-vhs', start: 2, duration: 5, params: {} },
      ] },
    ] },
    media: () => null,
  };
  const registry = {
    get: (id) => (id === 'text-explode' ? tpl : id === 'meme-vhs' ? { id: 'meme-vhs', category: 'video', audioFx: { preset: 'radio' } } : null),
    assetsBase: 'assets',
  };
  const eng = new AudioEngine(state, registry);
  const sounds = eng.collectSounds();
  assert(sounds.length === 1, 'som do texto não coletado: ' + sounds.length);
  assert(Math.abs(sounds[0].at - 2.5) < 1e-6, 'posição do som errada: ' + sounds[0].at);
  assert(Math.abs(sounds[0].vol - 0.8) < 1e-6, 'volume do som errado: ' + sounds[0].vol);
  assert(eng.collectSounds(3).length === 0, 'som anterior ao início ainda é agendado');
});
  const ids = textEffects.map(({ def }) => def.id);
  for (const id of ['text-laser-trace', 'text-cinema-3d', 'text-extrude-3d', 'text-fall', 'text-crash', 'text-tv', 'text-chrome']) {
    assert(ids.includes(id), 'estilo ausente: ' + id);
  }
  const styles = textEngine.STYLES;
  for (const s of ['laser', 'cinema3d', 'extrude3d', 'fall', 'crash', 'tv', ...NEW_TEXT_STYLES]) {
    assert(styles.includes(s), 'motor sem estilo: ' + s);
  }
  for (const s of ['laser', 'cinema3d', 'extrude3d', 'fall', 'crash', 'tv']) {
    // chrome usa extrude3d; os demais são estilos próprios
    if (s === 'chrome') continue;
    assert(styles.includes(s), 'motor sem estilo: ' + s);
  }
});

await test('render offline gera WAV PCM válido', async () => {
  const samples = 480;
  const fake = {
    numberOfChannels: 2,
    length: samples,
    sampleRate: 48000,
    getChannelData: () => new Float32Array(samples).fill(0.25),
  };
  const wav = offline.encodeWav(fake);
  assert(wav.byteLength === 44 + samples * 2 * 2, 'tamanho do WAV errado: ' + wav.byteLength);
  const head = String.fromCharCode(...wav.slice(0, 4));
  const fmt = String.fromCharCode(...wav.slice(8, 12));
  assert(head === 'RIFF' && fmt === 'WAVE', 'cabeçalho WAV inválido');
  const view = new DataView(wav.buffer);
  assert(view.getUint16(22, true) === 2, 'canais errados');
  assert(view.getUint32(24, true) === 48000, 'sample rate errado');
});

await test('configuração de modelos não tem mais YOLO', async () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'config/models.json'), 'utf8'));
  const text = JSON.stringify(cfg).toLowerCase();
  assert(!text.includes('yolo'), 'config ainda cita YOLO');
  assert(cfg.face && cfg.selfie && cfg.jeeliz, 'modelos MediaPipe/Jeeliz ausentes');
  const lib = await import(pathToFileURL(path.join(root, 'electron/lib/model-config.js')).href);
  assert(!JSON.stringify(lib.default || lib).toLowerCase().includes('yolo'), 'model-config ainda cita YOLO');
});

await test('Jeeliz vendorizado e fontes de teste do motor presentes', async () => {
  assert(fs.existsSync(path.join(root, 'assets/vendor/jeeliz/jeelizFaceFilter.moduleES6.js')), 'módulo Jeeliz ausente');
  assert(fs.existsSync(path.join(root, 'assets/vendor/jeeliz/NN_DEFAULT.json')), 'modelo Jeeliz ausente');
  assert(fs.existsSync(path.join(root, 'renderer/js/engine/fx3d.js')), 'fx3d ausente');
  assert(!fs.existsSync(path.join(root, 'renderer/js/engine/text-lib.js')), 'text-lib antigo ainda existe');
  assert(fs.existsSync(path.join(root, 'renderer/js/engine/offline.js')), 'render offline ausente');
});

await test('FFmpeg e FFprobe geram e leem um MP4', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vcut-mod-'));
  const out = path.join(tmp, 'smoke.mp4');
  const gen = spawnSync(ffmpegPath, ['-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=24:duration=0.6',
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=0.6',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', out], { encoding: 'utf8' });
  assert(gen.status === 0, 'ffmpeg falhou: ' + gen.stderr);
  const probe = spawnSync(ffprobePath, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', out], { encoding: 'utf8' });
  assert(probe.status === 0, 'ffprobe falhou: ' + probe.stderr);
  const info = JSON.parse(probe.stdout);
  assert(info.streams.some((s) => s.codec_type === 'video'), 'MP4 sem vídeo');
  assert(Number(info.format.duration) > 0.3, 'duração inválida');
  fs.rmSync(tmp, { recursive: true, force: true });
});


await test('grafo nativo do FFmpeg renderiza texto, efeitos e LUT sem canvas', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vcut-native-'));
  const clip = path.join(tmp, 'clip.mp4');
  const gen = spawnSync(ffmpegPath, ['-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=24:duration=0.6',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', clip], { encoding: 'utf8' });
  assert(gen.status === 0, 'ffmpeg base falhou: ' + gen.stderr);

  const { ExportService } = require('../electron/lib/export.js');
  const project = {
    current: {
      width: 320, height: 180, fps: 24,
      tracks: [
        { type: 'video', clips: [
          { id: 'c1', type: 'video', mediaId: 'm1', start: 0, duration: 0.5, in: 0, out: 0.5, transform: {}, enabled: true, effects: [{ effectId: 'gpu-color', params: { brightness: 0.05, contrast: 0.1, saturation: 0.2, hue: 0, vignette: 0.3, grain: 0.01 }, enabled: true }] },
          { id: 't1', type: 'text', start: 0.05, duration: 0.4, enabled: true, text: { text: 'Vortex ção', params: { size: 0.2, color: '#ffcc00', align: 'center', placement: 'lower', entrance: 'fade' } } },
        ] },
        { type: 'effect', clips: [{ effectId: 'gpu-bloom', start: 0, duration: 0.5, enabled: true, params: { radius: 4, threshold: 0.6, intensity: 0.6 } }] },
        { type: 'lut', clips: [{ lutId: 'noir', start: 0, duration: 0.5, enabled: true, params: { contrast: 1.3, grain: 0.05, vignette: 0.3 } }] },
      ],
      media: [{ id: 'm1', file: clip, kind: 'video', duration: 0.6, hasAudio: false, width: 320, height: 180 }],
    },
    absPath: (p) => p,
    save: async () => {},
  };
  const svc = new ExportService(project, { get: () => null }, null);
  const g = svc.buildFilterScript();
  assert(g.filter.includes('drawtext='), 'texto não virou drawtext');
  assert(g.filter.includes('blend=all_mode=screen'), 'bloom nativo ausente');
  assert(g.filter.includes('hue=s=0'), 'LUT noir nativa ausente');
  const filterFile = path.join(tmp, 'f.txt');
  fs.writeFileSync(filterFile, g.filter, 'utf8');
  const out = path.join(tmp, 'native.mp4');
  const args = ['-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', `color=c=black:s=${g.W}x${g.H}:r=${g.FPS}:d=${g.total}`];
  for (const inp of g.inputs) args.push(...inp);
  args.push('-filter_complex_script', filterFile, '-map', '[vout]', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '28', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-t', String(g.total), out);
  const run = spawnSync(ffmpegPath, args, { encoding: 'utf8' });
  assert(run.status === 0, 'ffmpeg nativo falhou: ' + run.stderr.slice(-1200));
  assert(fs.existsSync(out) && fs.statSync(out).size > 1000, 'MP4 nativo não foi gerado');
  const probe = spawnSync(ffprobePath, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', out], { encoding: 'utf8' });
  assert(probe.status === 0, 'ffprobe falhou: ' + probe.stderr);
  const info = JSON.parse(probe.stdout);
  assert(Number(info.format.duration) > 0.3, 'duração nativa inválida');
  fs.rmSync(tmp, { recursive: true, force: true });
});

await test('render offline desliga a detecção ao vivo (usa o catálogo pronto)', async () => {
  const ctx = {
    state: { project: { tracks: [{ clips: [{ start: 0, duration: 0.1 }] }] }, fps: 10, playhead: 0 },
    compositor: { canvas: null, render() {} },
    pool: { setOffline() {}, async syncAsync() {}, sync() {} },
    player: { pause() {} },
    tracking: { offline: false },
  };
  let offlineDuranteQuadro = null;
  await offline.renderFrames(ctx, {
    fps: 10,
    duration: 0.2,
    onFrame: async () => { offlineDuranteQuadro = ctx.tracking.offline; },
  });
  assert(offlineDuranteQuadro === true, 'o render não desativou a detecção ao vivo');
  assert(ctx.tracking.offline === false, 'o estado do rastreio não foi restaurado');
});

await test('índice de rastreio: busca binária, posições prontas e interpolação', async () => {
  const mod = await import(pathToFileURL(path.join(root, 'renderer/js/engine/tracking-index.js')).href);
  const frames = [];
  for (let i = 0; i < 4800; i++) {
    frames.push({
      t: i / 8,
      boxes: [{
        id: 0,
        x: 0.1 + i / 20000, y: 0.2, w: 0.3, h: 0.35,
        features: { mouth: [[0.3, 0.7], [0.7, 0.7], [0.5, 0.8]], head3d: { yaw: 0.01 * i, pitch: 0, roll: 0 } },
      }],
    });
  }
  const idx = mod.buildFaceIndex({ frames });
  assert(idx.count === 4800 && idx.rows.length === 1, 'índice incompleto');

  const t0 = Date.now();
  let last = null;
  for (let i = 0; i < 4000; i++) last = mod.queryFaceIndex(idx, (i % 480) / 8 + 0.03);
  const ms = Date.now() - t0;
  assert(ms < 500, 'configuração lenta: 4000 consultas em ' + ms + 'ms');
  assert(last && last.length === 1, 'consulta não devolveu o rosto');

  const mid = mod.queryFaceIndex(idx, 0.0625);
  assert(mid && Math.abs(mid[0].x - (0.1 + 0.5 / 20000)) < 1e-5, 'interpolação da caixa errada: ' + (mid && mid[0].x));
  assert(mid[0].features && Math.abs(mid[0].features.head3d.yaw - 0.005) < 1e-6, 'yaw interpolado errado');
  assert(mod.queryFaceIndex(idx, 5000) === null, 'deveria ignorar tempo fora do catálogo');
});

await test('render paralelo: emenda H.264/WAV das partes sem recodificar o vídeo', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vcut-par-'));
  const parts = [];
  for (let i = 0; i < 3; i++) {
    const h264 = path.join(tmp, `p${i}.h264`);
    const wav = path.join(tmp, `p${i}.wav`);
    const v = spawnSync(ffmpegPath, ['-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', `testsrc2=size=160x90:rate=24:duration=0.5`,
      '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '24', '-bf', '0', '-an', '-f', 'h264', h264], { encoding: 'utf8' });
    assert(v.status === 0, 'h264 da parte falhou: ' + v.stderr);
    const a = spawnSync(ffmpegPath, ['-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000:duration=0.5',
      '-ac', '2', '-c:a', 'pcm_s16le', wav], { encoding: 'utf8' });
    assert(a.status === 0, 'wav da parte falhou: ' + a.stderr);
    parts.push({ video: h264, audio: wav });
  }
  const { ExportService, joinWavFiles } = require('../electron/lib/export.js');
  // Junção de WAV preserva o PCM (1.5 s de áudio somando 3 × 0.5 s).
  const joined = joinWavFiles(parts.map((p) => p.audio), path.join(tmp, 'audio.wav'));
  const wavBuf = fs.readFileSync(joined);
  const seconds = (wavBuf.length - 44) / (48000 * 2 * 2);
  assert(Math.abs(seconds - 1.5) < 0.02, 'duração do WAV emendado errada: ' + seconds.toFixed(3));

  const svc = new ExportService({ current: null }, { get: () => null }, null);
  const out = path.join(tmp, 'final.mp4');
  const r = await svc.parallelFinish(parts, { filePath: out, fps: 24, total: 1.5, crf: 26, workDir: path.join(tmp, 'work') });
  assert(r.parts === 3, 'esperava 3 partes no MP4 final');
  assert(fs.existsSync(out) && fs.statSync(out).size > 2000, 'MP4 final não foi gerado');
  const probe = spawnSync(ffprobePath, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', out], { encoding: 'utf8' });
  assert(probe.status === 0, 'ffprobe falhou: ' + probe.stderr);
  const info = JSON.parse(probe.stdout);
  const dur = Number(info.format.duration);
  assert(dur > 1.2 && dur < 1.9, 'duração do MP4 emendado fora do esperado: ' + dur);
  assert(info.streams.some((s) => s.codec_type === 'audio'), 'MP4 emendado sem áudio');
  fs.rmSync(tmp, { recursive: true, force: true });
});

await test('efeito de áudio só vale dentro do próprio trecho na timeline', async () => {
  // Regressão: a cadeia do efeito ficava no caminho do áudio inteiro, então o
  // eco/reverb continuava tocando depois do fim do elemento na timeline.
  const { AudioEngine } = await import(pathToFileURL(path.join(root, 'renderer/js/engine/audio.js')).href);
  const eng = new AudioEngine({ project: { tracks: [] }, media: () => null }, {});
  const fx = [{ trackIndex: 0, clip: { start: 2, duration: 1 } }];
  const inside = eng.timelineFxFor({ start: 0, duration: 5 }, 1, fx, 0, 5);
  assert(inside.length === 1, 'efeito não entrou no clipe');
  assert(Math.abs(inside[0].os - 2) < 1e-6 && Math.abs(inside[0].oe - 3) < 1e-6, 'janela do efeito errada: ' + JSON.stringify(inside[0]));
  const after = eng.timelineFxFor({ start: 4, duration: 2 }, 1, fx, 4, 6);
  assert(after.length === 0, 'efeito ainda vale depois de acabar na timeline');
  const other = eng.timelineFxFor({ start: 0, duration: 5 }, 0, fx, 0, 5);
  assert(other.length === 0, 'efeito de faixa não deveria valer para faixa de mesma ordem');
});

await test('rastreio: ID do rosto segue o ROSTO, mesmo quando o detector troca a ordem', async () => {
  // Regressão: o id era o índice que o MediaPipe devolvia naquele quadro. Com
  // dois rostos, a ordem mudava e os ids trocavam de dono — o efeito pulava de
  // um rosto para o outro ("fica mostrando no lugar errado").
  const mod = await import(pathToFileURL(path.join(root, 'renderer/js/engine/tracking-index.js')).href);
  const counter = { next: 0 };
  const a = [
    { x: 0.05, y: 0.2, w: 0.2, h: 0.25 },
    { x: 0.6, y: 0.2, w: 0.2, h: 0.25 },
  ];
  mod.assignFaceIds(a, [], counter);
  assert(a[0].id === 0 && a[1].id === 1, 'ids iniciais errados: ' + a.map((b) => b.id));
  const b = [
    { x: 0.61, y: 0.2, w: 0.2, h: 0.25 },
    { x: 0.06, y: 0.2, w: 0.2, h: 0.25 },
  ];
  mod.assignFaceIds(b, a, counter);
  assert(b[0].id === 1 && b[1].id === 0, 'ids trocaram de rosto: ' + b.map((x) => x.id));
  const c = [
    { x: 0.32, y: 0.6, w: 0.2, h: 0.25 },
    { x: 0.61, y: 0.2, w: 0.2, h: 0.25 },
  ];
  mod.assignFaceIds(c, b, counter);
  assert(c[0].id === 2 && c[1].id === 1, 'id do rosto novo errado: ' + c.map((x) => x.id));
});

await test('índice de rastreio não deixa fantasma do rosto que saiu do quadro', async () => {
  // Regressão: a amostra sem rosto nem entrava no catálogo, então o último
  // quadro com rosto continuava valendo por segundos e o efeito ficava parado.
  const mod = await import(pathToFileURL(path.join(root, 'renderer/js/engine/tracking-index.js')).href);
  const frames = [];
  for (let i = 0; i < 24; i++) {
    const boxes = [{ id: 1, x: 0.6, y: 0.2, w: 0.2, h: 0.25 }];
    if (i < 8) boxes.unshift({ id: 0, x: 0.1, y: 0.2, w: 0.2, h: 0.25 });
    frames.push({ t: i / 8, boxes });
  }
  const idx = mod.buildFaceIndex({ frames });
  const inicio = mod.queryFaceIndex(idx, 0.5);
  assert(inicio.length === 2, 'os dois rostos deveriam aparecer no início: ' + inicio.length);
  const fim = mod.queryFaceIndex(idx, 2.0);
  assert(fim.length === 1 && fim[0].id === 1, 'sobrou fantasma do rosto 0: ' + JSON.stringify(fim.map((x) => x.id)));
});

await test('vídeo IA entra depois do clipe do frame e empurra o resto sem picar o áudio', async () => {
  // Regressão: a reserva era no playhead, então o vídeo gerado caía POR CIMA do
  // clipe que forneceu o frame. Agora ele entra no fim desse clipe.
  const { EditorState } = await import(pathToFileURL(path.join(root, 'renderer/js/state.js')).href);
  const project = {
    fps: 30, width: 640, height: 360, media: [
      { id: 'm1', kind: 'video', duration: 4 },
      { id: 'm2', kind: 'video', duration: 3 },
      { id: 'm3', kind: 'audio', duration: 12 },
    ],
    tracks: [
      { id: 'v1', type: 'video', clips: [
        { id: 'a', type: 'video', mediaId: 'm1', start: 0, duration: 4, in: 0, out: 4, enabled: true },
        { id: 'b', type: 'video', mediaId: 'm2', start: 4, duration: 3, in: 0, out: 3, enabled: true },
      ] },
      { id: 'fx', type: 'effect', clips: [
        { id: 'f', type: 'effect', effectId: 'x', start: 3, duration: 4, enabled: true },
      ] },
      { id: 'au', type: 'audio', clips: [
        { id: 'music', type: 'audio', mediaId: 'm3', start: 0, duration: 12, in: 0, out: 12, enabled: true },
      ] },
    ],
  };
  const st = new EditorState(project, {});
  const clip = st.reserveAiClip({ start: 4, duration: 2.5, prompt: 'teste' });
  assert(clip && Math.abs(clip.start - 4) < 1e-6, 'vídeo IA no ponto errado');
  const a = st.clip('a');
  assert(Math.abs(a.start + a.duration - 4) < 1e-6, 'o clipe do frame não deveria ser cortado');
  assert(Math.abs(st.clip('b').start - 6.5) < 1e-6, 'clipe seguinte não foi empurrado: ' + st.clip('b').start);
  assert(st.track('v1').clips.filter((c) => c.mediaId === 'm2').length === 1, 'vídeo seguinte foi partido');
  const left = st.clip('f');
  assert(Math.abs(left.duration - 1) < 1e-6, 'efeito não cortado no ponto: ' + left.duration);
  const right = st.track('fx').clips.find((c) => c.id !== 'f');
  assert(right && Math.abs(right.start - 6.5) < 1e-6, 'parte do efeito não foi para depois da IA');
  const music = st.clip('music');
  assert(Math.abs(music.start) < 1e-6 && Math.abs(music.duration - 12) < 1e-6, 'música não podia ser cortada');
});

await test('efeito facial é aplicado em CADA rosto do quadro (métrica de cada um)', async () => {
  // Regressão: só rects[0] era desenhado; com dois rostos aparecia UM objeto e,
  // se a identidade trocasse, ele parecia andar de um rosto para o outro.
  const { subjectPlans } = await import(pathToFileURL(path.join(root, 'renderer/js/engine/subjects.js')).href);
  const rects = [
    { id: 0, x: 0.1, y: 0.2, w: 0.2, h: 0.25, features: { metrics: { mouthOpen: 0.9, smile: 0.1, eyesOpen: 1, headYaw: 0 } } },
    { id: 1, x: 0.6, y: 0.2, w: 0.2, h: 0.25, features: { metrics: { mouthOpen: 0.0, smile: 0.1, eyesOpen: 1, headYaw: 0 } } },
  ];
  const both = subjectPlans(rects, 'face', null, { clipId: 'c1', time: 1 });
  assert(both.length === 2, 'os dois rostos deveriam receber o efeito: ' + both.length);
  assert(both[0].rect.id !== both[1].rect.id, 'os planos deveriam ser de rostos diferentes');
  assert(both.filter((p) => p.first).length === 1, 'só um plano pode ser o "primeiro"');
  const open = subjectPlans(rects, 'face', [{ type: 'mouthOpen', op: '>', value: 0.3 }], { clipId: 'c1', time: 1 });
  assert(open.length === 1 && open[0].rect.id === 0, 'só o rosto de boca aberta deveria desenhar: ' + open.map((p) => p.rect.id));
  assert(open[0].metrics.mouthOpen > 0.8, 'métrica do próprio sujeito não foi usada');
});

await test('máscara facial: caminho do rosto com buracos nos olhos e na boca', async () => {
  const fx = await import(pathToFileURL(path.join(root, 'renderer/js/engine/fx3d.js')).href);
  const features = {
    parts: {
      face: [[0, 0], [1, 0], [1, 1], [0, 1]],
      eyes: [
        [[0.2, 0.3], [0.3, 0.3], [0.3, 0.4], [0.2, 0.4]],
        [[0.6, 0.3], [0.7, 0.3], [0.7, 0.4], [0.6, 0.4]],
      ],
      mouth: [[0.3, 0.7], [0.7, 0.7], [0.7, 0.8], [0.3, 0.8]],
    },
    eyes: [
      { x: 0.25, y: 0.35, rx: 0.06, ry: 0.03 },
      { x: 0.65, y: 0.35, rx: 0.06, ry: 0.03 },
    ],
  };
  const env = { rect: { x: 0.2, y: 0.2, w: 0.4, h: 0.4, features } };
  const outline = fx.faceOutline(env, 0.1);
  assert(outline.length === 4, 'contorno deveria manter o loop: ' + outline.length);
  assert(outline[0][0] < 0 && outline[0][1] < 0, 'expandir deveria afastar os pontos do centro');
  // 1 contorno + 2 olhos + 1 boca = 4 sub-caminhos (é o que abre os buracos).
  let subs = 0;
  const ctx = { beginPath() {}, moveTo() { subs++; }, lineTo() {}, closePath() {} };
  assert(fx.faceMaskPath(ctx, env, 800, 600, {}), 'máscara não gerou caminho');
  assert(subs === 4, 'esperava 4 sub-caminhos (rosto + 2 olhos + boca), veio ' + subs);
  let only = 0;
  const noHoles = { beginPath() {}, moveTo() { only++; }, lineTo() {}, closePath() {} };
  fx.faceMaskPath(noHoles, env, 800, 600, { holes: 'none' });
  assert(only === 1, 'sem buracos deveria ter 1 sub-caminho: ' + only);
  const bigger = fx.scaleLoop(features.parts.mouth, 1.5);
  assert(bigger[0][0] < 0.3 && bigger[0][1] < 0.7, 'buraco não cresceu em torno do centro');
});

await test('efeitos faciais giram junto com a cabeça (linha dos olhos manda)', async () => {
  const fx = await import(pathToFileURL(path.join(root, 'renderer/js/engine/fx3d.js')).href);
  const mk = (drop) => ({
    rect: {
      x: 0.2, y: 0.2, w: 0.4, h: 0.4,
      features: {
        parts: { face: [[0, 0], [1, 0], [1, 1], [0, 1]], eyes: [], mouth: [] },
        eyes: [{ x: 0.25, y: 0.35 }, { x: 0.65, y: 0.35 + drop }],
        head3d: { yaw: 0, pitch: 0, roll: 0 },
      },
    },
  });
  const flat = fx.faceAngle(mk(0), 800, 600);
  assert(Math.abs(flat) < 1e-6, 'rosto reto deveria dar ângulo 0: ' + flat);
  const tilt = fx.faceAngle(mk(0.08), 800, 600);
  assert(tilt > 0.1, 'rosto inclinado deveria dar ângulo positivo: ' + tilt);
});

await test('efeito Máscara 3D desenha, recorta com evenodd e gira com a cabeça', async () => {
  const fx = await import(pathToFileURL(path.join(root, 'renderer/js/engine/fx3d.js')).href);
  global.window = global.window || {};
  fx.installFX3D();
  const mod = (await import(pathToFileURL(path.join(root, 'effects/video/face3d-mascara.js')).href)).default;
  const rec = { fill: 0, stroke: 0, rotate: 0, rule: null, arc: 0 };
  const grad = { addColorStop() {} };
  const ctx = {
    canvas: { width: 800, height: 600 },
    save() {}, restore() {}, translate() {}, rotate() { rec.rotate++; }, transform() {}, scale() {},
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
    clip(rule) { rec.rule = rule; },
    fill() { rec.fill++; }, stroke() { rec.stroke++; }, fillRect() {}, arc() { rec.arc++; },
    createLinearGradient() { return grad; },
    set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {}, set globalAlpha(v) {},
    set globalCompositeOperation(v) {}, set shadowColor(v) {}, set shadowBlur(v) {},
  };
  const features = {
    parts: {
      face: [[0.05, 0.1], [0.95, 0.1], [0.95, 0.95], [0.05, 0.95]],
      eyes: [[[0.2, 0.3], [0.3, 0.3], [0.3, 0.4], [0.2, 0.4]], [[0.6, 0.3], [0.7, 0.3], [0.7, 0.4], [0.6, 0.4]]],
      mouth: [[0.3, 0.7], [0.7, 0.7], [0.7, 0.8], [0.3, 0.8]],
    },
    eyes: [{ x: 0.25, y: 0.35 }, { x: 0.65, y: 0.36 }],
    head3d: { yaw: 0.2, pitch: 0, roll: 0.1 },
  };
  const env = { rect: { x: 0.2, y: 0.2, w: 0.4, h: 0.4, features }, localTime: 1 };
  mod.applyToComposite(ctx, 800, 600, { style: 'caveira', color: '#111111', color2: '#ff0000', size: 0.05, holes: 1.16, opacity: 1, glow: 1, texture: 0.5 }, env);
  assert(rec.rule === 'evenodd', 'máscara deveria recortar com a regra evenodd: ' + rec.rule);
  assert(rec.fill >= 1, 'máscara não foi preenchida');
  assert(rec.stroke >= 1, 'borda da máscara não foi desenhada');
  assert(rec.rotate === 1, 'máscara não rotacionou junto com o rosto');
});

await test('catálogo de rostos: buraco curto de detecção não faz o efeito piscar', async () => {
  // Regressão: uma amostra sem detecção "apagava" o efeito por um instante.
  const mod = await import(pathToFileURL(path.join(root, 'renderer/js/engine/tracking-index.js')).href);
  const frames = [];
  for (let i = 0; i < 40; i++) {
    const empty = i === 10 || i === 11;
    frames.push({ t: i / 12, boxes: empty ? [] : [{ id: 0, x: 0.1 + i * 0.005, y: 0.2, w: 0.2, h: 0.25 }] });
  }
  const idx = mod.buildFaceIndex({ frames });
  const hole = mod.queryFaceIndex(idx, 11 / 12);
  assert(hole && hole.length === 1, 'buraco curto deveria ser preenchido: ' + (hole && hole.length));
  assert(hole[0].x > 0.13 && hole[0].x < 0.18, 'posição interpolada errada: ' + hole[0].x);
  // Buraco longo continua sem desenhar (nada de fantasma parado no ar).
  const long = [];
  for (let i = 0; i < 40; i++) long.push({ t: i / 12, boxes: i >= 5 && i <= 30 ? [] : [{ id: 0, x: 0.3, y: 0.2, w: 0.2, h: 0.25 }] });
  const idx2 = mod.buildFaceIndex({ frames: long });
  const none = mod.queryFaceIndex(idx2, 20 / 12);
  assert(!none || none.length === 0, 'buraco longo virou fantasma: ' + JSON.stringify(none && none.map((b) => b.id)));
});

await test('geração com áudio: MMAudio entra no grafo e o CreateVideo recebe o som', async () => {
  const { VideoAiService } = require('../electron/lib/video-ai.js');
  const svc = new VideoAiService({}, { get: () => null }, null);
  const q = svc.workflow({ duration: 2, width: 448, height: 768, seed: 7, prompt: 'a woman jumps', profile: 'quality', audio: true });
  const types = Object.values(q.workflow).map((n) => n.class_type);
  for (const need of ['MMAudioModelLoader', 'MMAudioFeatureUtilsLoader', 'MMAudioSampler', 'CreateVideo', 'SaveVideo']) {
    assert(types.includes(need), 'nó ausente: ' + need);
  }
  const cv = Object.values(q.workflow).find((n) => n.class_type === 'CreateVideo');
  assert(cv.inputs.audio, 'CreateVideo sem entrada de áudio');
  const smp = Object.values(q.workflow).find((n) => n.class_type === 'MMAudioSampler');
  const wantDur = q.frames / 24;
  assert(Math.abs(smp.inputs.duration - wantDur) < 0.2, 'duração do áudio não bate com o vídeo: ' + smp.inputs.duration + ' vs ' + wantDur);
  assert(smp.inputs.images, 'MMAudio sem as imagens do vídeo (perde a sincronização)');
  assert(q.hasAudio === true, 'trabalho não marcado como áudio');
  // Sem áudio pedido, o grafo continua sem os nós de som.
  const q2 = svc.workflow({ duration: 2, width: 448, height: 768, seed: 7, prompt: 'x', profile: 'quality', audio: false });
  assert(!Object.values(q2.workflow).some((n) => n.class_type === 'MMAudioSampler'), 'áudio apareceu sem ser pedido');
  assert(q2.hasAudio === false, 'trabalho sem áudio marcado errado');
});

await test('gerador IA usa o LTX 13B por padrão (e aceita a variante rápida)', async () => {
  const { VideoAiService } = require('../electron/lib/video-ai.js');
  const svc = new VideoAiService({}, { get: () => null }, null);
  const q = svc.workflow({ duration: 2.5, width: 448, height: 768, seed: 1 });
  const ckpt = q.workflow[1].inputs.ckpt_name;
  assert(/13b/.test(ckpt), 'checkpoint padrão não é o 13B: ' + ckpt);
  assert(q.workflow[5].inputs.width === 448 && q.workflow[5].inputs.height === 768, 'formato do pedido não chegou ao nó');
  const f = svc.workflow({ duration: 2.5, profile: 'fast', width: 768, height: 448, seed: 1 });
  assert(/2b/.test(f.workflow[1].inputs.ckpt_name), 'variante rápida não usou o 2B: ' + f.workflow[1].inputs.ckpt_name);
  assert(svc.variant('quality').steps >= 4 && svc.modelFiles('quality').some((m) => /13b/.test(m.file) || /t5/.test(m.file)), 'arquivos da variante de qualidade ausentes');
});

await test('endpoint ComfyUI valida HTTP(S), recusa 0.0.0.0 e diferencia host local', async () => {
  const { normalizeComfyUrl, isLocalComfyUrl } = require('../electron/lib/video-ai.js');
  assert(normalizeComfyUrl('http://127.0.0.1:8188/') === 'http://127.0.0.1:8188', 'barra final não normalizada');
  assert(normalizeComfyUrl('http://192.168.1.25:8188') === 'http://192.168.1.25:8188', 'IP LAN válido recusado');
  assert(isLocalComfyUrl('http://localhost:8188') && isLocalComfyUrl('http://127.0.0.1:8188'), 'host local não reconhecido');
  assert(!isLocalComfyUrl('http://192.168.1.25:8188'), 'IP remoto marcado como local');
  for (const invalid of ['not-a-url', 'ftp://127.0.0.1:8188', 'http://user:pass@127.0.0.1:8188', 'http://0.0.0.0:8188']) {
    let rejected = false;
    try { normalizeComfyUrl(invalid); } catch (e) { rejected = true; }
    assert(rejected, 'endpoint inválido aceito: ' + invalid);
  }
});

await test('novos estilos de texto desenham de verdade (moeda, flutuar, explodir, partículas, redemoinho, derreter, triste, slam)', async () => {
  installMockDocument();
  const base = textEngine.baseParams([]).reduce((acc, p) => { acc[p.key] = p.default; return acc; }, {});
  for (const style of NEW_TEXT_STYLES) {
    ALL_RECS.length = 0;
    const { ctx } = mockCtx(800, 600);
    const tpl = textEffects.find(({ def }) => def.id === 'text-' + style);
    assert(tpl, 'efeito de texto sem template: text-' + style);
    // Igual ao app: padrões do template por cima dos universais do motor.
    const params = { ...base, ...tpl.def.params.reduce((acc, q) => { acc[q.key] = q.default; return acc; }, {}), text: 'VORTEX CUT' };
    textEngine.renderText(ctx, 800, 600, params, { localTime: 1.4, duration: 4, text: 'VORTEX CUT' }, { style });
    const calls = ALL_RECS.reduce((a, r) => a + r.calls, 0);
    const bad = ALL_RECS.reduce((a, r) => a + r.bad, 0);
    const texts = ALL_RECS.reduce((a, r) => a + r.texts, 0);
    assert(calls > 12, `estilo ${style} não desenhou nada (${calls} chamadas)`);
    assert(bad === 0, `estilo ${style} gerou coordenada inválida (${bad})`);
    // todo estilo novo precisa produzir desenho próprio (letras, pontos, gotas…)
    assert(texts > 0 || ALL_RECS.some((r) => r.fills > 0 || r.draws > 0), `estilo ${style} não pintou nada`);
  }
});

await test('novos efeitos de vídeo existem e desenham sem erro nem NaN', async () => {
  installMockDocument();
  const fx = await import(pathToFileURL(path.join(root, 'renderer/js/engine/fx3d.js')).href);
  const chaos = await import(pathToFileURL(path.join(root, 'renderer/js/engine/chaos-fx.js')).href);
  global.window = global.window || {};
  fx.installFX3D();
  chaos.installChaosFX();
  const byId = new Map(videoEffects.map(({ def }) => [def.id, def]));
  for (const id of NEW_VIDEO_EFFECTS) {
    const def = byId.get(id);
    assert(def, 'efeito ausente: ' + id);
    const params = def.params.reduce((acc, p) => { acc[p.key] = p.default; return acc; }, {});
    const { ctx, rec } = mockCtx(800, 600);
    const env = {
      localTime: 1.3,
      duration: 3,
      progress: 0.62,
      w: 800,
      h: 600,
      rand: (i) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1,
      rect: def.tracking && def.tracking.detector === 'face'
        ? { id: 0, x: 0.24, y: 0.14, w: 0.42, h: 0.56, features: faceFeatures() }
        : null,
      power: 1,
    };
    try {
      def.applyToComposite(ctx, 800, 600, params, env);
    } catch (e) {
      throw new Error(`${id} lançou erro: ${e.message}`);
    }
    assert(rec.calls > 5, `${id} não desenhou nada (${rec.calls} chamadas)`);
    assert(rec.bad === 0, `${id} gerou coordenada/valor inválido (${rec.bad})`);
    if (def.tracking && def.tracking.detector === 'face') {
      // Efeito de detecção precisa continuar desenhando com o rosto em outra posição.
      const { ctx: c2, rec: r2 } = mockCtx(800, 600);
      def.applyToComposite(c2, 800, 600, params, { ...env, rect: { id: 3, x: 0.05, y: 0.4, w: 0.3, h: 0.4, features: faceFeatures() } });
      assert(r2.calls > 3 && r2.bad === 0, `${id} falhou com o rosto em outra posição`);
    }
  }
  // Efeitos de vídeo NÃO tocam SFX soltos: eles tratam o áudio geral que está
  // embaixo do clipe (`audioFx`), igual um efeito de áudio na timeline.
  for (const { def, file } of videoEffects) {
    assert(!Array.isArray(def.sounds) || !def.sounds.length, file + ' ainda tem som embutido (use audioFx)');
    if (def.audioFx) {
      assert(typeof def.audioFx === 'object', file + ': audioFx inválido');
      assert(['reverb', 'echo', 'space', 'muffle', 'tinny', 'underwater', 'drive', 'radio', 'bitcrush', 'tremolo', 'flanger', 'warp'].includes(def.audioFx.preset), file + ': preset de áudio desconhecido ' + def.audioFx.preset);
    }
  }
  // Sons embutidos dos TEXTOS continuam existindo de verdade.
  for (const id of ['text-explode', 'text-sad', 'text-melt']) {
    const def = textEffects.find((e) => e.def.id === id)?.def;
    assert(def, 'efeito ausente: ' + id);
    assert(Array.isArray(def.sounds) && def.sounds.length, id + ' ficou sem som');
    for (const snd of def.sounds) assert(fs.existsSync(path.join(root, 'assets/sfx', snd.file)), id + ': som ausente ' + snd.file);
  }
});

await test('efeito de vídeo com audioFx entra como processamento do áudio geral', async () => {
  const audio = await import(pathToFileURL(path.join(root, 'renderer/js/engine/audio.js')).href);
  const tracks = [
    { id: 'fx', type: 'effect', hidden: false, clips: [
      { id: 'c1', enabled: true, effectId: 'meme-vhs' },
      { id: 'c2', enabled: true, effectId: 'meme-tall' },
    ] },
    { id: 'v1', type: 'video', hidden: false, clips: [] },
  ];
  const mods = {
    'meme-vhs': { id: 'meme-vhs', category: 'video', audioFx: { preset: 'radio' } },
    'meme-tall': { id: 'meme-tall', category: 'video' },
    reverb: { id: 'reverb', category: 'audio', audio: { create() {} } },
  };
  const eng = new audio.AudioEngine(
    { project: { tracks }, media: () => null },
    { get: (id) => mods[id] || null },
  );
  const list = eng.audioEffectClips();
  assert(list.length === 1, 'esperado 1 efeito de vídeo com áudio, veio ' + list.length);
  assert(list[0].mod.id === 'meme-vhs', 'efeito errado virou processamento de áudio: ' + list[0].mod.id);
  const chain = eng.buildAudioFxChain({
    createGain: () => ({ connect() {}, disconnect() {}, gain: { value: 0, setTargetAtTime() {} } }),
    createBiquadFilter: () => ({ connect() {}, disconnect() {}, frequency: {}, Q: {}, gain: {} }),
    createDelay: () => ({ connect() {}, disconnect() {}, delayTime: {} }),
    createConvolver: () => ({ connect() {}, disconnect() {}, buffer: null }),
    createWaveShaper: () => ({ connect() {}, disconnect() {}, curve: null, oversample: '' }),
    createOscillator: () => ({ connect() {}, disconnect() {}, start() {}, stop() {}, frequency: {}, type: '' }),
    createBuffer: () => ({ getChannelData: () => new Float32Array(8), duration: 0 }),
    sampleRate: 48000,
  }, { preset: 'reverb' });
  assert(chain && chain.input && chain.output, 'cadeia de áudio do efeito de vídeo não foi montada');
});

console.log('');
if (failures.length) {
  console.log(`\x1b[31mResultado: ${pass} passaram, ${failures.length} falharam\x1b[0m`);
  for (const f of failures) console.log(` - ${f.name}: ${(f.error && f.error.stack) || f.error}`);
  process.exit(1);
}
console.log(`\x1b[32mResultado: ${pass} passaram, 0 falharam\x1b[0m`);
