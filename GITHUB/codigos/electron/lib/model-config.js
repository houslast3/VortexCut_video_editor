'use strict';
const fs = require('fs');
const path = require('path');
const { getPaths } = require('./paths');

const DEFAULTS = {
  version: 2,
  face: {
    numFaces: 8,
    numHands: 2,
    delegate: 'GPU',
    catalogFps: 15,
    maxCatalogFrames: 4800,
    outputTransformationMatrix: true,
    minFaceDetectionConfidence: 0.5,
    minFacePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  },
  pose: {
    delegate: 'GPU',
    numPoses: 2,
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5,
  },
  segmentation: {
    model: 'selfie',
    feather: 6,
    smooth: 2,
    minArea: 0.0015,
    expand: 0,
    maskFps: 15,
    threshold: 0.5,
  },
  selfie: { threshold: 0.5, feather: 6, blur: 14, delegate: 'GPU' },
  jeeliz: {
    enabled: true,
    nnPath: 'vendor/jeeliz/NN_DEFAULT.json',
    stabilization: { threshold: 0.2, start: false, duration: 600, deadzone: 0.001, faceFilter: 0.6 },
  },
  catalog: { facesFps: 15 },
};

function deepMerge(base, extra) {
  if (Array.isArray(base)) return Array.isArray(extra) ? extra : base;
  if (base && typeof base === 'object') {
    const out = { ...base };
    if (extra && typeof extra === 'object') for (const k of Object.keys(extra)) out[k] = deepMerge(base[k], extra[k]);
    return out;
  }
  return extra === undefined ? base : extra;
}

function candidates() {
  const p = getPaths();
  return [
    path.join(p.userData, 'models.json'),
    path.join(p.appRoot, 'config', 'models.json'),
  ];
}

let cache = null;
let cacheKey = '';

/** Config efetiva (userData/models.json sobrepõe config/models.json). */
function getModelConfig() {
  const files = candidates();
  const key = files.map((f) => {
    try { return `${f}:${fs.statSync(f).mtimeMs}:${fs.statSync(f).size}`; } catch (e) { return `${f}:0`; }
  }).join('|');
  if (cache && cacheKey === key) return cache;
  let data = JSON.parse(JSON.stringify(DEFAULTS));
  for (let i = files.length - 1; i >= 0; i--) {
    try { data = deepMerge(data, JSON.parse(fs.readFileSync(files[i], 'utf8'))); } catch (e) { /* arquivo opcional */ }
  }
  cache = data;
  cacheKey = key;
  return data;
}

function configFiles() {
  return candidates().map((file) => ({ file, exists: fs.existsSync(file) }));
}

module.exports = { getModelConfig, configFiles, DEFAULTS };
