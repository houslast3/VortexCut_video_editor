'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, nativeTheme, session, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');
const { getPaths, ensureDir } = require('./lib/paths');
const { Store } = require('./lib/settings');
const { MediaServer } = require('./lib/http');
const { ProjectManager } = require('./lib/project');
const { Providers } = require('./lib/providers');
const { ExportService } = require('./lib/export');
const { EffectsService } = require('./lib/effects');
const { VideoAiService } = require('./lib/video-ai');
const { getModelConfig, configFiles } = require('./lib/model-config');
const ff = require('./lib/ffmpeg');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('enable-accelerated-video-decode');
app.commandLine.appendSwitch('enable-features', 'SharedArrayBuffer');

// Testes automatizados usam um userData isolado para não tocar no projeto real.
// O caminho tem de ser definido ANTES do lock: cada instância de teste precisa
// do seu próprio lock (senão uma instância antiga bloqueia a próxima).
if (process.env.VCUT_USERDATA) {
  try {
    fs.mkdirSync(process.env.VCUT_USERDATA, { recursive: true });
    app.setPath('userData', process.env.VCUT_USERDATA);
  } catch (e) { console.error('[test] userData', e.message); }
}

const gotLock = process.env.VCUT_TEST === '1' ? true : app.requestSingleInstanceLock();
if (!gotLock) { app.quit(); }

let win = null;
let server = null;
let store = null;
let project = null;
let providers = null;
let exporter = null;
let effects = null;
let videoai = null;
let initData = null;
let quitting = false;

function send(channel, data) {
  if (win && !win.isDestroyed()) {
    try { win.webContents.send(channel, data); } catch (e) { /* noop */ }
  }
}

function recentMenuItems() {
  const recent = (store && store.get('recentProjects')) || [];
  const items = recent.slice(0, 10).map((r) => ({
    label: `${r.name || path.basename(r.file)}  —  ${path.dirname(r.file)}`,
    click: () => send('menu:action', { action: 'openRecent', file: r.file }),
  }));
  if (!items.length) items.push({ label: 'Nenhum projeto recente', enabled: false });
  items.push({ type: 'separator' });
  items.push({
    label: 'Limpar lista de recentes',
    click: () => { if (store) store.set('recentProjects', []); buildMenu(); },
  });
  return items;
}

function buildMenu() {
  if (!store) return;
  const act = (action) => () => send('menu:action', { action });
  const template = [
    {
      label: 'Arquivo',
      submenu: [
        { label: 'Novo projeto', accelerator: 'CmdOrCtrl+N', click: act('new') },
        { label: 'Abrir projeto…', accelerator: 'CmdOrCtrl+O', click: act('open') },
        { label: 'Abrir recente', submenu: recentMenuItems() },
        {
          label: 'Abrir último projeto',
          click: () => {
            const file = store && store.get('lastProject');
            if (file) send('menu:action', { action: 'openRecent', file });
            else dialog.showMessageBox(win, { type: 'info', message: 'Nenhum projeto foi aberto ainda.', buttons: ['OK'] });
          },
        },
        { type: 'separator' },
        { label: 'Salvar', accelerator: 'CmdOrCtrl+S', click: act('save') },
        { label: 'Salvar como…', accelerator: 'CmdOrCtrl+Shift+S', click: act('saveAs') },
        { label: 'Salvar agora (automático)', click: act('autosaveNow') },
        { type: 'separator' },
        { label: 'Exportar MP4…', accelerator: 'CmdOrCtrl+E', click: act('export') },
        { label: 'Gravar câmera/tela', accelerator: 'CmdOrCtrl+Shift+R', click: act('record') },
        { type: 'separator' },
        { label: 'Sair', role: 'quit' },
      ],
    },
    {
      label: 'Editar',
      submenu: [
        // registerAccelerator:false apenas exibe o atalho; o renderer trata o
        // teclado respeitando campos de texto (senão Ctrl+C/Ctrl+V no nome do
        // projeto ou no editor de efeitos seria capturado pelo menu).
        { label: 'Desfazer', accelerator: 'CmdOrCtrl+Z', registerAccelerator: false, click: act('undo') },
        { label: 'Refazer', accelerator: 'CmdOrCtrl+Y', registerAccelerator: false, click: act('redo') },
        { type: 'separator' },
        { label: 'Recortar', accelerator: 'CmdOrCtrl+X', registerAccelerator: false, click: act('cut') },
        { label: 'Copiar', accelerator: 'CmdOrCtrl+C', registerAccelerator: false, click: act('copy') },
        { label: 'Colar', accelerator: 'CmdOrCtrl+V', registerAccelerator: false, click: act('paste') },
        { label: 'Duplicar', accelerator: 'CmdOrCtrl+D', registerAccelerator: false, click: act('duplicate') },
        { label: 'Excluir', accelerator: 'Delete', registerAccelerator: false, click: act('delete') },
        { label: 'Selecionar tudo', accelerator: 'CmdOrCtrl+A', registerAccelerator: false, click: act('selectAll') },
        { type: 'separator' },
        { label: 'Adicionar marcador', click: act('marker') },
        { label: 'Dividir no playhead', click: act('split') },
      ],
    },
    {
      label: 'Reprodução',
      submenu: [
        { label: 'Reproduzir / Pausar', click: act('playPause') },
        { label: 'Parar', click: act('stop') },
        { type: 'separator' },
        { label: 'Monitor de programa', click: act('viewerProgram') },
        { label: 'Monitor de origem', click: act('viewerSource') },
        { type: 'separator' },
        { label: 'Ir para o início', click: act('goStart') },
        { label: 'Ir para o fim', click: act('goEnd') },
      ],
    },
    {
      label: 'Exibir',
      submenu: [
        { label: 'Configurações…', accelerator: 'CmdOrCtrl+,', click: act('settings') },
        { type: 'separator' },
        { label: 'Tela cheia', role: 'togglefullscreen' },
        { label: 'Ferramentas de desenvolvedor', role: 'toggleDevTools' },
        { label: 'Recarregar interface', role: 'reload' },
      ],
    },
    {
      label: 'Ajuda',
      submenu: [
        { label: 'Atalhos e ajuda', click: act('help') },
        { label: 'API de efeitos', click: act('effectDocs') },
        { type: 'separator' },
        { label: `VortexCut ${app.getVersion()}`, enabled: false },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function unpack(p) {
  if (!p) return p;
  return p.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep).replace(/app\.asar([\\/])/g, 'app.asar.unpacked$1');
}

function mediapipeDir() {
  try {
    const pkg = require.resolve('@mediapipe/tasks-vision/package.json');
    return unpack(path.dirname(pkg));
  } catch (e) {
    return unpack(path.join(__dirname, '..', 'node_modules', '@mediapipe', 'tasks-vision'));
  }
}

async function buildInit() {
  const p = getPaths();
  let ffVersion = '';
  let encoders = [];
  try { ffVersion = await ff.version(); } catch (e) { ffVersion = 'indisponível: ' + e.message; }
  try { encoders = await exporter.encoders(); } catch (e) { encoders = ['libx264']; }
  const mpDir = mediapipeDir();
  if (fs.existsSync(mpDir)) {
    server.addRoot(mpDir);
    server.addRoot(path.join(mpDir, 'wasm'));
  }
  const tvDir = (() => { try { return unpack(path.dirname(require.resolve('@mediapipe/tasks-vision/package.json'))); } catch (e) { return mpDir; } })();
  if (fs.existsSync(tvDir)) server.addRoot(tvDir);
  return {
    project: project.decorateProject(),
    settings: store.data,
    paths: {
      projectsDir: p.projectsDir,
      userData: p.userData,
      userEffectsDir: p.userEffectsDir,
      assetsDir: p.assetsDir,
      mediaBase: server.baseUrl(),
      assetsBase: server.dirUrl(p.assetsDir),
      effectsBase: server.dirUrl(p.userEffectsDir),
      mediapipeBase: fs.existsSync(path.join(mpDir, 'wasm')) ? server.dirUrl(path.join(mpDir, 'wasm')) : '',
      tasksVisionBase: fs.existsSync(tvDir) ? server.dirUrl(tvDir) : '',
      modelsBase: server.dirUrl(p.modelsDir),
      tempDir: p.tempDir,
    },
    versions: {
      app: app.getVersion(),
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node,
    },
    ffmpeg: { path: ff.resolveFfmpeg(), version: ffVersion, encoders },
    modelConfig: getModelConfig(),
    modelConfigFiles: configFiles(),
    recent: store.get('recentProjects') || [],
  };
}

async function createWindow() {
  const p = getPaths();
  nativeTheme.themeSource = 'dark';
  win = new BrowserWindow({
    width: 1680,
    height: 980,
    minWidth: 1180,
    minHeight: 680,
    backgroundColor: '#0a0a10',
    title: 'VortexCut Studio',
    show: false,
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
      backgroundThrottling: false,
      spellcheck: false,
    },
  });
  buildMenu();
  win.once('ready-to-show', () => { win.show(); });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    let local = false;
    try {
      const u = new URL(url);
      local = u.hostname === '127.0.0.1' || u.hostname === 'localhost';
    } catch (err) { /* url inválida */ }
    if (local) return;
    e.preventDefault();
    if (/^https?:/i.test(url)) shell.openExternal(url);
  });
  win.on('close', async (e) => {
    if (!quitting) {
      try { await project.save(); } catch (err) { /* noop */ }
    }
  });
  win.on('closed', () => { win = null; });
  if (process.argv.includes('--dev')) win.webContents.openDevTools({ mode: 'detach' });
  // O renderer usa ES modules; Chromium bloqueia módulos em file://, então
  // servimos a interface pelo servidor local (mesma origem HTTP já usada pela mídia).
  const rendererDir = path.join(__dirname, '..', 'renderer');
  server.addRoot(rendererDir);
  const rendererUrl = server.dirUrl(rendererDir) + '/index.html';
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      await win.loadURL(rendererUrl);
      break;
    } catch (e) {
      console.error(`[window] falha ao carregar o renderer (tentativa ${attempt})`, e.message);
      if (attempt === 2) {
        try { fs.appendFileSync(path.join(getPaths().tempDir, 'logs', 'error.log'), new Date().toISOString() + ' renderer load: ' + e.message + '\n'); } catch (err) { /* noop */ }
      } else {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }
  win.setTitle('VortexCut Studio');
  send('app:ready', {});
}

async function boot() {
  const p = getPaths();
  ensureDir(path.join(p.tempDir, 'logs'));
  process.on('uncaughtException', (err) => {
    try { fs.appendFileSync(path.join(p.tempDir, 'logs', 'error.log'), new Date().toISOString() + ' ' + (err.stack || err.message) + '\n'); } catch (e) { /* noop */ }
    console.error('[uncaught]', err);
  });
  server = new MediaServer();
  await server.start();
  store = new Store();
  project = new ProjectManager(server, store);
  providers = new Providers(store, project, server);
  exporter = new ExportService(project, store, server);
  effects = new EffectsService(server);
  videoai = new VideoAiService(project, store, server);
  const forward = (type, data) => send(type, data);
  project.onEvent = forward;
  exporter.onEvent = forward;
  videoai.onEvent = forward;

  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
    if (['media', 'display-capture', 'audioCapture', 'videoCapture'].includes(permission)) callback(true);
    else callback(false);
  });
  try {
    session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
      const sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 180 } });
      const screen = sources.find((s) => s.id.startsWith('screen:')) || sources[0];
      callback({ video: screen, audio: 'loopback' });
    }, { useSystemPicker: false });
  } catch (e) { /* older electron */ }

  await project.openOrCreateLast();
  initData = await buildInit();
  await createWindow();

  // background giphy prefetch (rate-limit friendly)
  if (process.env.VCUT_TEST !== '1') {
    setTimeout(() => {
      const g = store.get('giphy');
      if (g && g.prefetched) return;
      providers.giphyPrefetch().then((r) => send('providers:prefetched', r)).catch((e) => console.error('[giphy prefetch]', e.message));
    }, 2500);
  }
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', async (e) => {
  if (quitting) return;
  e.preventDefault();
  quitting = true;
  try { await project.save(); } catch (err) { /* noop */ }
  try { store.save(); } catch (err) { /* noop */ }
  if (server) server.stop();
  app.quit();
});

app.whenReady().then(boot).catch((e) => {
  console.error('boot failed', e);
  dialog.showErrorBox('VortexCut — falha ao iniciar', String(e && e.stack || e));
  app.quit();
});

/* ---------------- IPC ---------------- */

ipcMain.handle('app:init', async () => {
  if (!initData) initData = await buildInit();
  // O renderer também pode recarregar (Ctrl+R): nunca devolver um projeto velho.
  initData.project = project.decorateProject();
  return initData;
});
ipcMain.handle('app:refresh', async () => { initData = await buildInit(); return initData; });
ipcMain.handle('app:versions', () => ({ ...process.versions, app: app.getVersion() }));
ipcMain.handle('app:openFolder', (e, dir) => shell.openPath(dir));
ipcMain.handle('app:showItem', (e, file) => { if (fs.existsSync(file)) shell.showItemInFolder(file); return true; });
ipcMain.handle('app:openExternal', (e, url) => { if (/^https?:/i.test(url)) return shell.openExternal(url); return false; });
ipcMain.handle('app:menu', () => {
  const m = Menu.getApplicationMenu();
  if (!m) return null;
  return m.items.map((i) => ({
    label: i.label,
    submenu: i.submenu ? i.submenu.items.map((s) => s.label || s.type) : [],
  }));
});

ipcMain.handle('dialog:openFiles', async (e, opts = {}) => {
  const r = await dialog.showOpenDialog(win, {
    title: opts.title || 'Importar mídia',
    properties: ['openFile', 'multiSelections'],
    filters: opts.filters || [
      { name: 'Mídia', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', 'gif', 'png', 'jpg', 'jpeg', 'webp', 'bmp', 'svg', 'mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'] },
      { name: 'Vídeo', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v'] },
      { name: 'Imagem', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'svg'] },
      { name: 'Áudio', extensions: ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'] },
    ],
  });
  return r.canceled ? [] : r.filePaths;
});
ipcMain.handle('dialog:saveFile', async (e, opts = {}) => {
  const r = await dialog.showSaveDialog(win, {
    title: opts.title || 'Salvar',
    defaultPath: opts.defaultPath,
    filters: opts.filters || [{ name: 'Todos os arquivos', extensions: ['*'] }],
  });
  return r.canceled ? '' : r.filePath;
});

ipcMain.handle('project:new', async (e, name) => {
  const p = await project.newProject(name || 'Sem título');
  initData = null;
  buildMenu();
  send('project:loaded', p);
  return p;
});
ipcMain.handle('project:open', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Abrir projeto', properties: ['openFile'], filters: [{ name: 'VortexCut', extensions: ['vcut', 'json'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const p = await project.open(r.filePaths[0]);
  initData = null;
  buildMenu();
  send('project:loaded', p);
  return p;
});
ipcMain.handle('project:openPath', async (e, file) => {
  const p = await project.open(file);
  initData = null;
  buildMenu();
  send('project:loaded', p);
  return p;
});
ipcMain.handle('project:save', async (e, data) => {
  const p = await project.save(data);
  send('project:saved', { file: p.file, at: Date.now() });
  return p;
});
ipcMain.handle('project:saveAs', async (e, data) => {
  const name = (project.current && project.current.name) || 'projeto';
  const r = await dialog.showSaveDialog(win, {
    title: 'Salvar projeto como',
    defaultPath: path.join(getPaths().projectsDir, name.replace(/[^\w\-. ]+/g, '_') + '.vcut'),
    filters: [{ name: 'VortexCut', extensions: ['vcut'] }],
  });
  if (r.canceled || !r.filePath) return null;
  const p = await project.saveAs(r.filePath.endsWith('.vcut') ? r.filePath : r.filePath + '.vcut');
  if (data) await project.save(data);
  buildMenu();
  send('project:saved', { file: p.file, at: Date.now() });
  return p;
});
ipcMain.handle('project:markDirty', () => { project.markDirty(); return true; });
ipcMain.handle('project:recent', () => store.get('recentProjects') || []);
ipcMain.handle('project:info', () => ({ dir: project.dir, file: project.file, name: project.current && project.current.name }));

ipcMain.handle('media:importDialog', async () => {
  const files = await dialog.showOpenDialog(win, {
    title: 'Importar mídia', properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Mídia', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', 'gif', 'png', 'jpg', 'jpeg', 'webp', 'bmp', 'svg', 'mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'] },
      { name: 'Vídeo', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v'] },
      { name: 'Imagem', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'svg'] },
      { name: 'Áudio', extensions: ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'] },
    ],
  });
  if (files.canceled) return [];
  return project.importFiles(files.filePaths);
});
ipcMain.handle('media:importPaths', async (e, paths) => {
  const valid = (paths || []).filter((p) => typeof p === 'string' && fs.existsSync(p));
  return project.importFiles(valid);
});
ipcMain.handle('media:delete', async (e, id) => project.deleteMedia(id));
ipcMain.handle('media:cleanup', async () => { await project.cleanupCache(); return true; });
ipcMain.handle('media:list', () => project.current.media.map((m) => project.decorate(m)));

ipcMain.handle('providers:search', async (e, args) => {
  const { provider, kind, query, page } = args || {};
  if (provider === 'pexels') return providers.pexelsSearch(kind || 'video', query || '', page || 1);
  if (provider === 'freesound') return providers.freesoundSearch(query || '', page || 1);
  if (provider === 'giphy') return providers.giphySearch(query || '', page || 0, kind || 'search');
  throw new Error('Provedor desconhecido.');
});
ipcMain.handle('providers:download', async (e, item) => {
  const host = (() => { try { return new URL(item.url).hostname; } catch (err) { return ''; } })();
  const allowed = /(^|\.)(pexels\.com|freesound\.org|giphy\.com|giphy\.media|vimeo\.com|vimeocdn\.com|akamaized\.net)$/i;
  if (!allowed.test(host)) throw new Error('Host de download não permitido: ' + host);
  return providers.download(item);
});
ipcMain.handle('providers:giphyPrefetch', async () => providers.giphyPrefetch());
ipcMain.handle('providers:giphyStatus', () => ({ count: providers.giphyRequests.length, last: store.get('giphy.lastFetch'), prefetched: store.get('giphy.prefetched') }));

ipcMain.handle('effects:list', () => effects.list());
ipcMain.handle('effects:save', (e, { category, filename, code }) => effects.save(category, filename, code));
ipcMain.handle('effects:delete', (e, file) => effects.delete(file));
ipcMain.handle('effects:openFolder', () => shell.openPath(getPaths().userEffectsDir));
ipcMain.handle('effects:assetBase', () => effects.assetBase());
ipcMain.handle('effects:read', (e, file) => effects.read(file));

ipcMain.handle('models:config', () => ({ config: getModelConfig(), files: configFiles() }));
ipcMain.handle('auto:read', (e, name) => project.readAutoCache(name));
ipcMain.handle('auto:write', (e, name, data) => project.writeAutoCache(name, data));
ipcMain.handle('auto:clear', (e, name) => { try { const f = project.autoCachePath(name); if (fs.existsSync(f)) fs.unlinkSync(f); return true; } catch (err) { return false; } });

ipcMain.handle('export:complexity', () => exporter.analyzeComplexity());
ipcMain.handle('export:encoders', () => exporter.encoders());
/* ---------------- IA de vídeo local (LTX-Video via ComfyUI) ---------------- */
ipcMain.handle('videoai:status', (e, profile) => (videoai ? videoai.status(profile) : null));
ipcMain.handle('videoai:config', () => (videoai ? videoai.config() : null));
ipcMain.handle('videoai:saveConfig', (e, patch) => (videoai ? videoai.saveConfig(patch) : null));
ipcMain.handle('videoai:start', (e, job) => {
  if (!videoai) throw new Error('Serviço de IA não iniciado.');
  return videoai.start(job || {});
});
ipcMain.handle('videoai:cancel', (e, id) => (videoai ? videoai.cancel(id) : false));
ipcMain.handle('videoai:list', () => (videoai ? videoai.list() : []));
ipcMain.handle('videoai:setup', async (e, comfyPath, profile) => {
  if (!videoai) throw new Error('Serviço de IA não iniciado.');
  return videoai.setup(comfyPath, profile);
});

ipcMain.handle('export:start', async (e, opts) => {
  await project.save();
  return exporter.start(opts);
});
ipcMain.handle('export:cancel', () => exporter.cancel());
ipcMain.handle('export:streamStart', () => exporter.streamStart());
ipcMain.handle('export:streamChunk', (e, id, data) => exporter.streamChunk(id, data));
ipcMain.handle('export:streamFinish', (e, id, opts) => exporter.streamFinish(id, opts));
ipcMain.handle('export:streamCancel', (e, id) => exporter.streamCancel(id));
ipcMain.handle('export:streamAudio', (e, id, data) => exporter.streamAudio(id, data));

/* ---------------- extração de quadros para o rastreio ---------------- */
const { FrameExtractor } = require('./lib/frames');
// `server` só é criado quando a janela abre: instanciar o extrator aqui prendia
// `null`, todo quadro saía com url vazia, o renderer não abria nenhuma imagem e
// o catálogo caía no seek lento sem avisar. Cria na primeira chamada.
let frameExtractor = null;
const getFrameExtractor = () => (frameExtractor || (frameExtractor = new FrameExtractor(server)));
ipcMain.handle('track:extract', (e, opts) => getFrameExtractor().extract(opts || {}));
ipcMain.handle('track:cleanup', (e, dir) => getFrameExtractor().cleanup(dir));

/* ---------------- render paralelo (janelas ocultas + FFmpeg) ---------------- */
const { ParallelExport } = require('./lib/parallel-export');
let parallelExport = null;
function parallelExporter() {
  if (!parallelExport) {
    parallelExport = new ParallelExport(exporter, server);
    parallelExport.onEvent = (type, data) => send(type, data);
  }
  return parallelExport;
}
ipcMain.handle('export:parallel', async (e, opts) => {
  await project.save();
  return parallelExporter().start(opts || {});
});
ipcMain.handle('export:parallelCancel', () => parallelExporter().cancel());
ipcMain.handle('render:job', (e) => parallelExporter().jobFor(e.sender.id));
ipcMain.handle('render:progress', (e, d) => { parallelExporter().onProgress(e.sender.id, d); return true; });
ipcMain.handle('render:log', (e, d) => { parallelExporter().onLog(e.sender.id, d); return true; });
ipcMain.handle('render:done', (e, d) => { parallelExporter().onDone(e.sender.id, d); return true; });
ipcMain.handle('render:error', (e, d) => { parallelExporter().onError(e.sender.id, d); return true; });
ipcMain.handle('export:saveLive', async (e, buffer, opts) => {
  const r = await exporter.saveLiveBuffer(buffer, opts || {});
  return r;
});
ipcMain.handle('record:save', async (e, buffer, opts) => exporter.saveRecording(buffer, opts || {}));

ipcMain.handle('settings:get', (e, key) => store.get(key));
ipcMain.handle('settings:set', (e, key, value) => store.set(key, value));
ipcMain.handle('settings:resetEffect', (e, effectId) => {
  const d = store.get('effectDefaults') || {};
  delete d[effectId];
  store.set('effectDefaults', d);
  return true;
});

ipcMain.handle('file:url', (e, file) => server.url(file));
ipcMain.handle('file:exists', (e, file) => fs.existsSync(file));

ipcMain.handle('assets:ensureModel', async (e, kind) => {
  const urls = {
    face: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
    hand: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    pose: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
    selfie: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite',
  };
  if (!urls[kind]) throw new Error('Modelo desconhecido.');
  const ext = kind === 'selfie' ? '.tflite' : '_landmarker.task';
  const dest = path.join(getPaths().modelsDir, kind === 'selfie' ? 'selfie_segmenter.tflite' : `${kind}_landmarker.task`);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 10000) return { url: server.url(dest), path: dest, cached: true };
  const res = await fetch(urls[kind], { redirect: 'follow' });
  if (!res.ok) throw new Error('Falha ao baixar modelo ' + kind + ': ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  return { url: server.url(dest), path: dest, cached: false };
});
