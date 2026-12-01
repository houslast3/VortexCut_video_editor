'use strict';
const path = require('path');
const fs = require('fs');
const { app } = require('electron');

let cached = null;

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
  return p;
}

function getPaths() {
  if (cached) return cached;
  // VCUT_USERDATA permite rodar o app com um diretório isolado (smoke tests).
  const userData = process.env.VCUT_USERDATA || app.getPath('userData');
  const isPackaged = app.isPackaged;
  const appRoot = isPackaged ? process.resourcesPath : path.join(__dirname, '..', '..');
  const assetsDir = path.join(appRoot, 'assets');
  const builtinEffectsDir = path.join(appRoot, 'effects');
  const userEffectsDir = path.join(userData, 'effects');
  const projectsDir = path.join(app.getPath('videos'), 'VortexCut Projects');
  const tempDir = path.join(app.getPath('temp'), 'VortexCut');
  const binDir = path.join(userData, 'bin');
  const modelsDir = path.join(userData, 'models');
  const giphyCacheDir = path.join(userData, 'giphy-cache');
  const settingsFile = path.join(userData, 'settings.json');
  const workspaceDir = path.join(userData, 'workspace');

  for (const d of [userData, assetsDir, builtinEffectsDir, userEffectsDir, projectsDir, tempDir, binDir, modelsDir, giphyCacheDir, workspaceDir]) {
    try { ensureDir(d); } catch (e) { /* ignore */ }
  }

  cached = {
    userData,
    appRoot,
    assetsDir,
    builtinEffectsDir,
    userEffectsDir,
    effectsDirs: [builtinEffectsDir, userEffectsDir],
    projectsDir,
    tempDir,
    binDir,
    modelsDir,
    giphyCacheDir,
    settingsFile,
    workspaceDir,
    isPackaged,
  };
  return cached;
}

module.exports = { getPaths, ensureDir };
