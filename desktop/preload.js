const { contextBridge, ipcRenderer, webUtils } = require('electron');

function safeOn(channel, cb) {
  if (typeof cb !== 'function') return;
  ipcRenderer.on(channel, (_e, payload) => cb(payload));
}

contextBridge.exposeInMainWorld('mochyAPI', {
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  searchMusic: (query) => ipcRenderer.invoke('ytm:search', query),
  getTrendingMusic: (category) => ipcRenderer.invoke('ytm:trending', category),
  getLyrics: (track) => ipcRenderer.invoke('lyrics:get', track),
  translateLyrics: (lines) => ipcRenderer.invoke('lyrics:translate', lines),
  getCanvasArtwork: (track) => ipcRenderer.invoke('canvas:get', track),
  playYouTube: (videoId) => ipcRenderer.invoke('player:load-yt', videoId),
  playerControl: (action, value) => ipcRenderer.invoke('player:control', action, value),
  setEqualizer: (eqState) => ipcRenderer.invoke('player:set-eq', eqState),
  syncPlayerMeta: (meta) => ipcRenderer.invoke('player:sync-meta', meta),
  openYoutubeMusicWeb: () => ipcRenderer.invoke('ytm:open-web-window'),
  pickLocalFiles: () => ipcRenderer.invoke('local:pick-files'),
  parseDroppedPaths: (filePaths) => ipcRenderer.invoke('local:parse-paths', filePaths),
  getFilePath: (file) => {
    try {
      if (webUtils && typeof webUtils.getPathForFile === 'function') {
        return webUtils.getPathForFile(file) || '';
      }
      return (file && file.path) || '';
    } catch (_) {
      return (file && file.path) || '';
    }
  },
  encodePlaylistCode: (playlist) => ipcRenderer.invoke('playlist:encode-code', playlist),
  decodePlaylistCode: (rawText) => ipcRenderer.invoke('playlist:decode-code', rawText),
  exportPlaylistFile: (playlist) => ipcRenderer.invoke('playlist:export-file', playlist),
  importPlaylistFile: (filePath) => ipcRenderer.invoke('playlist:import-file', filePath),
  checkUpdate: (force) => ipcRenderer.invoke('ota:check', force),
  downloadAndInstallUpdate: (releaseInfo) => ipcRenderer.invoke('ota:install', releaseInfo),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
  setAppIcon: (iconFileName) => ipcRenderer.invoke('app:set-icon', iconFileName),
  windowControl: (cmd) => ipcRenderer.invoke('window:control', cmd),
  getWindowPrefs: () => ipcRenderer.invoke('window:get-prefs'),
  setWindowPrefs: (prefs) => ipcRenderer.invoke('window:set-prefs', prefs),
  onPlayerState: (cb) => safeOn('player:state', cb),
  onOtaProgress: (cb) => safeOn('ota:progress', cb),
  onMediaKey: (cb) => safeOn('media:key', cb),
  onWindowState: (cb) => safeOn('window:state', cb),
  onWindowVisibility: (cb) => safeOn('window:visibility', cb),
  onAppCommand: (cb) => safeOn('app:command', cb),
  onOpenedLocalFiles: (cb) => safeOn('local:opened-files', cb)
});
