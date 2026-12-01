'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args);
const EVENT_WHITELIST = new Set([
  'media:added', 'media:updated', 'media:removed', 'import:error',
  'export:progress', 'export:log', 'export:started',
  'download:progress', 'project:loaded', 'project:saved', 'providers:prefetched',
  'app:ready', 'menu:action',
  'videoai:progress', 'videoai:done', 'videoai:error', 'videoai:setup', 'videoai:log',
]);

const api = {
  init: () => invoke('app:init'),
  refresh: () => invoke('app:refresh'),
  versions: () => invoke('app:versions'),
  openFolder: (dir) => invoke('app:openFolder', dir),
  showItem: (file) => invoke('app:showItem', file),
  openExternal: (url) => invoke('app:openExternal', url),
  menu: () => invoke('app:menu'),
  pathForFile: (file) => {
    try { return webUtils.getPathForFile(file); } catch (e) { return file && file.path ? file.path : ''; }
  },
  dialog: {
    openFiles: (opts) => invoke('dialog:openFiles', opts),
    saveFile: (opts) => invoke('dialog:saveFile', opts),
  },
  project: {
    new: (name) => invoke('project:new', name),
    open: () => invoke('project:open'),
    openPath: (file) => invoke('project:openPath', file),
    save: (data) => invoke('project:save', data),
    saveAs: (data) => invoke('project:saveAs', data),
    markDirty: () => invoke('project:markDirty'),
    recent: () => invoke('project:recent'),
    info: () => invoke('project:info'),
  },
  media: {
    importDialog: () => invoke('media:importDialog'),
    importPaths: (paths) => invoke('media:importPaths', paths),
    delete: (id) => invoke('media:delete', id),
    cleanup: () => invoke('media:cleanup'),
    list: () => invoke('media:list'),
    extractFrames: (opts) => invoke('track:extract', opts),
    cleanupFrames: (dir) => invoke('track:cleanup', dir),
  },
  providers: {
    search: (args) => invoke('providers:search', args),
    download: (item) => invoke('providers:download', item),
    giphyPrefetch: () => invoke('providers:giphyPrefetch'),
    giphyStatus: () => invoke('providers:giphyStatus'),
  },
  effects: {
    list: () => invoke('effects:list'),
    save: (payload) => invoke('effects:save', payload),
    delete: (file) => invoke('effects:delete', file),
    openFolder: () => invoke('effects:openFolder'),
    assetBase: () => invoke('effects:assetBase'),
    read: (file) => invoke('effects:read', file),
  },
  models: {
    config: () => invoke('models:config'),
  },
  auto: {
    read: (name) => invoke('auto:read', name),
    write: (name, data) => invoke('auto:write', name, data),
    clear: (name) => invoke('auto:clear', name),
  },
  exporter: {
    complexity: () => invoke('export:complexity'),
    encoders: () => invoke('export:encoders'),
    start: (opts) => invoke('export:start', opts),
    streamStart: () => invoke('export:streamStart'),
    streamChunk: (id, data) => invoke('export:streamChunk', id, data),
    streamFinish: (id, opts) => invoke('export:streamFinish', id, opts),
    streamCancel: (id) => invoke('export:streamCancel', id),
    streamAudio: (id, data) => invoke('export:streamAudio', id, data),
    parallel: (opts) => invoke('export:parallel', opts),
    parallelCancel: () => invoke('export:parallelCancel'),
    cancel: () => invoke('export:cancel'),
    saveLive: (buffer, opts) => invoke('export:saveLive', buffer, opts),
  },
  recorder: {
    save: (buffer, opts) => invoke('record:save', buffer, opts),
  },
  // Usado só pelas janelas ocultas do render paralelo.
  render: {
    job: () => invoke('render:job'),
    progress: (d) => invoke('render:progress', d),
    log: (d) => invoke('render:log', d),
    done: (d) => invoke('render:done', d),
    error: (d) => invoke('render:error', d),
  },
  videoai: {
    status: (profile) => invoke('videoai:status', profile),
    config: () => invoke('videoai:config'),
    saveConfig: (patch) => invoke('videoai:saveConfig', patch),
    start: (job) => invoke('videoai:start', job),
    cancel: (id) => invoke('videoai:cancel', id),
    list: () => invoke('videoai:list'),
    setup: (comfyPath, profile) => invoke('videoai:setup', comfyPath, profile),
  },
  settings: {
    get: (key) => invoke('settings:get', key),
    set: (key, value) => invoke('settings:set', key, value),
    resetEffect: (id) => invoke('settings:resetEffect', id),
  },
  assets: {
    ensureModel: (kind) => invoke('assets:ensureModel', kind),
  },
  fileUrl: (file) => invoke('file:url', file),
  fileExists: (file) => invoke('file:exists', file),
  on: (channel, callback) => {
    if (!EVENT_WHITELIST.has(channel)) throw new Error('Evento não permitido: ' + channel);
    const listener = (event, data) => callback(data);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
};

contextBridge.exposeInMainWorld('api', api);
