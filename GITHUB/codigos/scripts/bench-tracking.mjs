/**
 * Compara o custo de interpolar features do rosto por quadro: o algoritmo
 * antigo (lerpAny profundo) com o novo blendFeatures.
 *
 * Rodar: node scripts/bench-tracking.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { blendFeatures } = await import(pathToFileURL(path.join(root, 'renderer/js/engine/tracking-index.js')).href);

const pts = (n) => Array.from({ length: n }, (_, i) => [0.1 + i * 0.001, 0.2 + i * 0.002]);
const mk = () => ({
  parts: { face: pts(36), mouth: pts(20), eyes: [pts(6), pts(6)], brows: [pts(4), pts(4)], hair: pts(10), head: pts(4) },
  mouth: pts(20), head: pts(4), hair: pts(10),
  metrics: { smile: 0.2, mouthOpen: 0.1, yaw: 0.3, pitch: 0.01, roll: 0, browRaise: 0 },
  blendshapes: new Array(52).fill(0.3),
});
const A = mk();
const B = mk();

// Cópia do algoritmo antigo (TrackingService.lerpAny).
function lerpAny(a, b, k) {
  if (a == null) return b;
  if (b == null) return a;
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.map((v, i) => lerpAny(v, b[i], k));
  if (typeof a === 'object' && typeof b === 'object') {
    const out = { ...b };
    for (const key of Object.keys(a)) if (key in b) out[key] = lerpAny(a[key], b[key], k);
    return out;
  }
  if (typeof a === 'boolean' || typeof b === 'boolean') return k >= 0.5 ? b : a;
  const na = Number(a);
  const nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb)) return na + (nb - na) * k;
  return b;
}

const runs = 9000; // 5 min a 30 fps, 1 rosto
for (const [name, fn] of [['antigo (lerpAny profundo)', (k) => lerpAny(A, B, k)], ['novo (blendFeatures)', (k) => blendFeatures(A, B, k)]]) {
  const t0 = Date.now();
  let sink = 0;
  for (let i = 0; i < runs; i++) sink += fn((i % 100) / 100).mouth.length;
  console.log(`${name}: ${Date.now() - t0}ms para ${runs} interpolações (${sink ? '' : ''}5 min a 30 fps)`);
}
