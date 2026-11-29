const { app, BrowserWindow, ipcMain, session, shell, dialog, Tray, Menu, globalShortcut, nativeImage, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const { spawn } = require('child_process');

const pkg = require('./package.json');
const {
  AUDIO_EXTENSIONS,
  selectDesktopReleaseUpdate,
  clampWindowBounds,
  computeMaximizedInsets,
  shouldHideToTrayOnClose,
  durationTextToSeconds,
  encodePlaylistCode,
  decodePlaylistCode,
  encodeMochyPlFileBuffer,
  decodeMochyPlFileBuffer,
  buildLocalTrackFromPath,
  classifyDroppedPaths,
  parseSmartTrackQueries,
  isTitleAndArtistMatch,
  filterAndPickSimpMusicItem,
  parseYouLyPlusResponse,
  pickBestLrcLibItem,
  computeMvIntroOffsetSec,
  shiftSyncedLyrics
} = require('./lib/mochy-desktop-utils');

const OTA_OWNER = 'buiduchuy2010qn-prog';
const OTA_REPO = 'Mochy-Music';
const RELEASES_API = `https://api.github.com/repos/${OTA_OWNER}/${OTA_REPO}/releases?per_page=15`;
const RELEASES_ATOM = `https://github.com/${OTA_OWNER}/${OTA_REPO}/releases.atom`;

let mainWindow = null;
let audioWindow = null;
let ytmWebWindow = null;
let tray = null;
let isQuitting = false;
let isMainWindowVisible = true;
let audioTelemetryTimer = null;
let lastSentPlayerTelemetry = null;
let saveBoundsTimer = null;
let didShowTrayBalloon = false;
let activeYouTubeVideoId = null;
let currentEqState = { enabled: true, gains: [0, 0, 0, 0, 0], bassBoost: 0 };
let lastPlayerMeta = { title: '', artist: '', isPlaying: false, thumbnail: '' };
let pendingStartupArgs = null;

let windowPrefs = {
  width: 1280,
  height: 840,
  isMaximized: false,
  closeToTray: true,
  globalMediaKeys: false
};

if (process.platform === 'win32') {
  app.setAppUserModelId('com.mochyy.mochymusic.desktop');
}

// Allow autoplay and OS SMTC while letting Chromium naturally throttle backgrounded UI
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('enable-features', 'HardwareMediaKeyHandling,MediaSessionService');

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function loadWindowPrefs() {
  try {
    const p = getWindowStatePath();
    if (!fs.existsSync(p)) return;
    const raw = fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      windowPrefs = {
        ...windowPrefs,
        ...parsed,
        closeToTray: parsed.closeToTray !== false,
        globalMediaKeys: !!parsed.globalMediaKeys,
        isMaximized: !!parsed.isMaximized
      };
    }
  } catch (_) {}
}

function saveWindowPrefs() {
  try {
    const p = getWindowStatePath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(windowPrefs, null, 2), 'utf8');
  } catch (_) {}
}

function scheduleSaveWindowBounds() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  clearTimeout(saveBoundsTimer);
  saveBoundsTimer = setTimeout(() => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    windowPrefs.isMaximized = mainWindow.isMaximized();
    if (!mainWindow.isMaximized() && !mainWindow.isMinimized() && !mainWindow.isFullScreen()) {
      const b = mainWindow.getBounds();
      windowPrefs.x = b.x;
      windowPrefs.y = b.y;
      windowPrefs.width = b.width;
      windowPrefs.height = b.height;
    }
    saveWindowPrefs();
  }, 350);
}

function httpsRequestJson(url, options = {}, postBody = null, hops = 0) {
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 12000;
  return new Promise((resolve, reject) => {
    const req = https.request(url, {
      method: options.method || (postBody ? 'POST' : 'GET'),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': 'application/json, text/plain, */*',
        'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
        ...(options.headers || {})
      },
      timeout: timeoutMs
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops < 5) {
        res.resume();
        return httpsRequestJson(new URL(res.headers.location, url).toString(), options, postBody, hops + 1).then(resolve).catch(reject);
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        if (res.statusCode < 200 || res.statusCode >= 300) {
          return reject(new Error(`HTTP ${res.statusCode}: ${text.slice(0, 140)}`));
        }
        try {
          resolve(JSON.parse(text));
        } catch (_err) {
          reject(new Error(`Invalid JSON (${res.statusCode}): ${text.slice(0, 180)}`));
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(new Error('Request timeout')); });
    if (postBody) req.write(typeof postBody === 'string' ? postBody : JSON.stringify(postBody));
    req.end();
  });
}

function setupAdBlocker() {
  const adPatterns = [
    '*://*.doubleclick.net/*',
    '*://*.googlesyndication.com/*',
    '*://*.googleadservices.com/*',
    '*://*.adservice.google.com/*',
    '*://*.youtube.com/api/stats/ads*',
    '*://*.youtube.com/pagead/*',
    '*://*.youtube.com/ptracking*',
    '*://music.youtube.com/api/stats/ads*',
    '*://music.youtube.com/pagead/*'
  ];
  session.defaultSession.webRequest.onBeforeRequest({ urls: adPatterns }, (_details, callback) => {
    callback({ cancel: true });
  });
}

function getIconPath() {
  const packagedIcon = path.join(__dirname, 'build', 'icon.png');
  if (fs.existsSync(packagedIcon)) return packagedIcon;
  const fallbackIcon = path.join(__dirname, 'renderer', 'assets', 'icons', 'mochy_play_dark.png');
  return fs.existsSync(fallbackIcon) ? fallbackIcon : undefined;
}

function quitApplicationCleanly() {
  if (isQuitting && (!mainWindow || mainWindow.isDestroyed()) && (!audioWindow || audioWindow.isDestroyed())) {
    app.exit(0);
    return;
  }
  isQuitting = true;
  activeYouTubeVideoId = null;
  lastSentPlayerTelemetry = null;
  clearTimeout(saveBoundsTimer);
  clearTimeout(audioTelemetryTimer);
  audioTelemetryTimer = null;
  try { globalShortcut.unregisterAll(); } catch (_) {}
  if (tray && !tray.isDestroyed()) {
    try { tray.destroy(); } catch (_) {}
    tray = null;
  }
  for (const win of [audioWindow, ytmWebWindow, mainWindow]) {
    if (win && !win.isDestroyed()) {
      try { win.destroy(); } catch (_) {}
    }
  }
  audioWindow = null;
  ytmWebWindow = null;
  mainWindow = null;
  app.quit();
  setTimeout(() => app.exit(0), 500).unref();
}

function createAudioWindow() {
  audioWindow = new BrowserWindow({
    width: 480,
    height: 320,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required'
    }
  });
  audioWindow.webContents.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  );
  // Throttle hidden audio renderer paint rate to 4fps and never let beforeunload block quitting
  try { audioWindow.webContents.setFrameRate(4); } catch (_) {}
  audioWindow.webContents.on('will-prevent-unload', (e) => e.preventDefault());
  audioWindow.on('closed', () => { audioWindow = null; });
}

function injectAudioBridge() {
  if (!audioWindow || audioWindow.isDestroyed()) return;
  const eqJson = JSON.stringify(currentEqState);
  const metaJson = JSON.stringify(lastPlayerMeta);
  const script = `
    (function() {
      if (window.__mochyAudioInit) return;
      window.__mochyAudioInit = true;
      window.__mochyEqState = ${eqJson};
      window.__mochyPendingCmds = [];

      if (!document.getElementById('__mochy-lite-style')) {
        const st = document.createElement('style');
        st.id = '__mochy-lite-style';
        st.textContent = 'ytmusic-nav-bar, ytmusic-player-bar, #side-panel, ytmusic-tab-renderer, ytmusic-browse-response { display: none !important; }';
        (document.head || document.documentElement).appendChild(st);
      }

      if ('mediaSession' in navigator) {
        const pushCmd = (action, details) => {
          window.__mochyPendingCmds.push({
            action,
            seekTime: details && typeof details.seekTime === 'number' ? details.seekTime : null
          });
        };
        ['play', 'pause', 'previoustrack', 'nexttrack', 'seekto', 'seekbackward', 'seekforward'].forEach((act) => {
          try {
            navigator.mediaSession.setActionHandler(act, (details) => pushCmd(act, details));
          } catch (_) {}
        });
      }

      window.__mochySetMediaMeta = function(meta) {
        if (!('mediaSession' in navigator) || !meta || !meta.title) return;
        try {
          if (typeof MediaMetadata === 'function') {
            const art = meta.thumbnail ? [
              { src: meta.thumbnail, sizes: '256x256', type: 'image/jpeg' },
              { src: meta.thumbnail, sizes: '512x512', type: 'image/jpeg' }
            ] : [];
            navigator.mediaSession.metadata = new MediaMetadata({
              title: String(meta.title || 'Mochy Music'),
              artist: String(meta.artist || 'Nghệ sĩ'),
              album: 'Mochy Music',
              artwork: art
            });
          }
          navigator.mediaSession.playbackState = meta.isPlaying ? 'playing' : 'paused';
        } catch (_) {}
      };
      window.__mochySetMediaMeta(${metaJson});

      window.__mochyPollState = function() {
        const cmds = Array.isArray(window.__mochyPendingCmds) ? window.__mochyPendingCmds.splice(0) : [];
        const v = document.querySelector('video');
        const adShowing = !!document.querySelector('.ad-showing, .ad-interrupting');
        if (!v || adShowing) return cmds.length ? { cmdsOnly: true, cmds } : null;
        return {
          currentTime: v.currentTime || 0,
          duration: isFinite(v.duration) ? v.duration : 0,
          paused: v.paused,
          ended: v.ended,
          cmds
        };
      };

      function skipAds() {
        const adShowing = document.querySelector('.ad-showing, .ad-interrupting');
        const v = document.querySelector('video');
        if (adShowing && v) {
          v.muted = true;
          if (isFinite(v.duration) && v.duration > 0) {
            v.currentTime = v.duration;
          }
        }
        const skipBtns = document.querySelectorAll('.ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button');
        skipBtns.forEach(b => { try { b.click(); } catch(_){} });
        const confirmBtn = document.querySelector('ytmusic-you-there-renderer button, tp-yt-paper-dialog yt-button-renderer button');
        if (confirmBtn) { try { confirmBtn.click(); } catch(_){} }
      }

      function attachEq(v) {
        if (!v || v.__mochyEqAttached) return;
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          const ctx = new AudioCtx();
          const source = ctx.createMediaElementSource(v);
          const bassFilter = ctx.createBiquadFilter();
          bassFilter.type = 'lowshelf';
          bassFilter.frequency.value = 110;

          const freqs = [60, 230, 910, 3600, 14000];
          const filters = freqs.map((f) => {
            const flt = ctx.createBiquadFilter();
            flt.type = 'peaking';
            flt.frequency.value = f;
            flt.Q.value = 1.1;
            return flt;
          });

          source.connect(bassFilter);
          let prev = bassFilter;
          filters.forEach(flt => { prev.connect(flt); prev = flt; });
          prev.connect(ctx.destination);

          v.__mochyEqAttached = true;
          window.__mochyApplyEq = function(st) {
            window.__mochyEqState = st;
            if (ctx.state === 'suspended') ctx.resume();
            const on = st && st.enabled;
            bassFilter.gain.value = on ? (Number(st.bassBoost) || 0) : 0;
            filters.forEach((flt, i) => {
              flt.gain.value = on && st.gains ? (Number(st.gains[i]) || 0) : 0;
            });
          };
          window.__mochyApplyEq(window.__mochyEqState);
        } catch(e) {}
      }

      setInterval(() => {
        skipAds();
        const v = document.querySelector('video');
        if (v) {
          attachEq(v);
          if (!v.__mochyQualityApplied) {
            v.__mochyQualityApplied = true;
            try { document.getElementById('movie_player')?.setPlaybackQualityRange?.('tiny', 'tiny'); } catch (_) {}
          }
          if (!document.querySelector('.ad-showing') && v.muted && !window.__mochyUserMuted) {
            v.muted = false;
          }
        }
      }, 1000);
    })();
  `;
  audioWindow.webContents.executeJavaScript(script).catch(() => {});
}

function startAudioTelemetryLoop() {
  if (audioTelemetryTimer) return;
  const scheduleNext = (delayMs) => {
    if (isQuitting) return;
    clearTimeout(audioTelemetryTimer);
    audioTelemetryTimer = setTimeout(tick, delayMs);
  };
  const tick = async () => {
    audioTelemetryTimer = null;
    if (isQuitting) return;
    if (!activeYouTubeVideoId || !audioWindow || audioWindow.isDestroyed() || !mainWindow || mainWindow.isDestroyed()) {
      lastSentPlayerTelemetry = null;
      scheduleNext(1000);
      return;
    }
    let nextDelay = isMainWindowVisible ? 400 : 1400;
    try {
      const state = await audioWindow.webContents.executeJavaScript(
        'window.__mochyPollState ? window.__mochyPollState() : null'
      );
      if (state) {
        if (Array.isArray(state.cmds) && state.cmds.length > 0 && mainWindow && !mainWindow.isDestroyed()) {
          for (const cmd of state.cmds) {
            if (cmd.action === 'play' || cmd.action === 'pause') {
              mainWindow.webContents.send('media:key', cmd.action);
            } else if (cmd.action === 'nexttrack') {
              mainWindow.webContents.send('media:key', 'next');
            } else if (cmd.action === 'previoustrack') {
              mainWindow.webContents.send('media:key', 'prev');
            } else if (cmd.action === 'seekto' && typeof cmd.seekTime === 'number') {
              mainWindow.webContents.send('media:key', { type: 'seekTo', time: cmd.seekTime });
            } else if (cmd.action === 'seekforward') {
              mainWindow.webContents.send('media:key', { type: 'seekDelta', delta: 10 });
            } else if (cmd.action === 'seekbackward') {
              mainWindow.webContents.send('media:key', { type: 'seekDelta', delta: -10 });
            }
          }
        }
        if (!state.cmdsOnly && mainWindow && !mainWindow.isDestroyed()) {
          if (state.paused) nextDelay = isMainWindowVisible ? 950 : 1400;
          const shouldSend = isMainWindowVisible
            ? (!lastSentPlayerTelemetry ||
                lastSentPlayerTelemetry.paused !== state.paused ||
                lastSentPlayerTelemetry.ended !== state.ended ||
                (!lastSentPlayerTelemetry.duration && state.duration > 0) ||
                Math.abs((state.currentTime || 0) - (lastSentPlayerTelemetry.currentTime || 0)) >= 0.08)
            : !!state.ended;

          if (shouldSend) {
            lastSentPlayerTelemetry = {
              currentTime: state.currentTime || 0,
              duration: state.duration || 0,
              paused: !!state.paused,
              ended: !!state.ended
            };
            mainWindow.webContents.send('player:state', lastSentPlayerTelemetry);
          }
        }
      }
    } catch (_) {}
    scheduleNext(nextDelay);
  };
  scheduleNext(400);
}

function pushWindowVisibility() {
  const visible = !!(mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized());
  isMainWindowVisible = visible;
  if (mainWindow && !mainWindow.isDestroyed()) {
    try { mainWindow.webContents.send('window:visibility', { visible }); } catch (_) {}
  }
}

function showAndFocusMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  pushWindowVisibility();
}

function pushWindowState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const isMaximized = mainWindow.isMaximized();
  const isFullScreen = mainWindow.isFullScreen();
  let maxInsets = { top: 0, right: 0, bottom: 0, left: 0 };
  if (isMaximized && !isFullScreen) {
    try {
      const bounds = mainWindow.getBounds();
      const display = screen.getDisplayMatching(bounds);
      maxInsets = computeMaximizedInsets(bounds, display?.workArea);
    } catch (_) {}
  }
  mainWindow.webContents.send('window:state', {
    isMaximized,
    isFullScreen,
    maxInsets
  });
}

function createMainWindow() {
  loadWindowPrefs();
  const workAreas = screen.getAllDisplays().map(d => d.workArea);
  const clamped = clampWindowBounds(windowPrefs, workAreas, {
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640
  });

  mainWindow = new BrowserWindow({
    x: clamped.x,
    y: clamped.y,
    width: clamped.width,
    height: clamped.height,
    minWidth: 960,
    minHeight: 640,
    show: false,
    frame: false,
    backgroundColor: '#000000',
    icon: getIconPath(),
    title: 'Mochy Music',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (windowPrefs.isMaximized) {
      mainWindow.maximize();
    }
    mainWindow.show();
    pushWindowState();
    pushWindowVisibility();
  });

  mainWindow.webContents.on('did-finish-load', () => {
    pushWindowState();
    pushWindowVisibility();
    if (pendingStartupArgs) {
      dispatchParsedCliArgs(pendingStartupArgs);
      pendingStartupArgs = null;
    }
  });

  mainWindow.on('show', pushWindowVisibility);
  mainWindow.on('hide', pushWindowVisibility);
  mainWindow.on('minimize', pushWindowVisibility);
  mainWindow.on('restore', pushWindowVisibility);

  mainWindow.on('resize', () => {
    scheduleSaveWindowBounds();
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isMaximized()) {
      pushWindowState();
    }
  });
  mainWindow.on('move', () => {
    scheduleSaveWindowBounds();
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isMaximized()) {
      pushWindowState();
    }
  });
  mainWindow.on('maximize', () => {
    scheduleSaveWindowBounds();
    pushWindowState();
  });
  mainWindow.on('unmaximize', () => {
    scheduleSaveWindowBounds();
    pushWindowState();
  });
  mainWindow.on('enter-full-screen', pushWindowState);
  mainWindow.on('leave-full-screen', pushWindowState);

  mainWindow.on('close', (e) => {
    const shouldHide = shouldHideToTrayOnClose({
      closeToTray: windowPrefs.closeToTray,
      isQuitting,
      hasTray: !!(tray && !tray.isDestroyed()),
      isPlaying: !!lastPlayerMeta.isPlaying,
      forceClose: false
    });
    if (shouldHide) {
      e.preventDefault();
      mainWindow.hide();
      pushWindowVisibility();
      if (process.platform === 'win32' && !didShowTrayBalloon && tray && typeof tray.displayBalloon === 'function') {
        didShowTrayBalloon = true;
        try {
          tray.displayBalloon({
            iconType: 'info',
            title: 'Mochy Music đang phát nhạc ở khay hệ thống',
            content: 'Nhấp biểu tượng Mochy ở khay hệ thống để mở lại, hoặc chuột phải chọn "Thoát hẳn ứng dụng".'
          });
        } catch (_) {}
      }
    } else if (!isQuitting) {
      e.preventDefault();
      quitApplicationCleanly();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (!isQuitting) quitApplicationCleanly();
  });
}

function buildTrayContextMenu() {
  const statusItems = [];
  if (lastPlayerMeta.title) {
    const prefix = lastPlayerMeta.isPlaying ? 'Đang phát' : 'Tạm dừng';
    const rawLine = `${prefix}: ${lastPlayerMeta.title}${lastPlayerMeta.artist ? ' — ' + lastPlayerMeta.artist : ''}`;
    statusItems.push({ label: rawLine.slice(0, 64), enabled: false });
    statusItems.push({ type: 'separator' });
  }
  return Menu.buildFromTemplate([
    ...statusItems,
    { label: 'Mở Mochy Music', click: showAndFocusMainWindow },
    { label: 'Ẩn xuống khay hệ thống', click: () => { if (mainWindow && !mainWindow.isDestroyed()) { mainWindow.hide(); pushWindowVisibility(); } } },
    { type: 'separator' },
    { label: lastPlayerMeta.isPlaying ? 'Tạm dừng phát' : 'Phát tiếp', click: () => mainWindow?.webContents.send('media:key', 'toggle') },
    { label: 'Bài tiếp theo', click: () => mainWindow?.webContents.send('media:key', 'next') },
    { label: 'Bài trước đó', click: () => mainWindow?.webContents.send('media:key', 'prev') },
    { label: 'Tìm kiếm bài hát', click: () => { showAndFocusMainWindow(); mainWindow?.webContents.send('app:command', 'search'); } },
    { type: 'separator' },
    { label: 'Thoát hẳn ứng dụng', click: quitApplicationCleanly }
  ]);
}

function refreshTrayVisuals() {
  if (!tray || tray.isDestroyed()) return;
  try {
    if (lastPlayerMeta.title) {
      const stateLabel = lastPlayerMeta.isPlaying ? 'Đang phát' : 'Tạm dừng';
      const tip = `Mochy Music (${stateLabel}): ${lastPlayerMeta.title}${lastPlayerMeta.artist ? ' — ' + lastPlayerMeta.artist : ''}`;
      tray.setToolTip(tip.slice(0, 120));
    } else {
      tray.setToolTip(`Mochy Music v${pkg.version}`);
    }
    tray.setContextMenu(buildTrayContextMenu());
  } catch (_) {}
}

function createSystemTray() {
  const iconPath = getIconPath();
  if (!iconPath) return;
  try {
    const img = nativeImage.createFromPath(iconPath).resize({ width: 32, height: 32 });
    tray = new Tray(img);
    refreshTrayVisuals();
    tray.on('click', () => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        createMainWindow();
        return;
      }
      if (!mainWindow.isVisible() || mainWindow.isMinimized()) {
        showAndFocusMainWindow();
      } else {
        mainWindow.focus();
      }
    });
    tray.on('double-click', showAndFocusMainWindow);
  } catch (_) {}
}

function setupWindowsJumpList() {
  if (process.platform !== 'win32') return;
  try {
    const baseArgs = process.defaultApp ? [app.getAppPath()] : [];
    const buildArgs = (cmd) => [...baseArgs, `--mochy-cmd=${cmd}`].map(a => `"${a}"`).join(' ');
    // Windows IShellLink JumpList requires .exe/.dll/.ico for iconPath; process.execPath embeds Mochy's .ico at index 0.
    const tasks = [
      {
        program: process.execPath,
        arguments: buildArgs('toggle'),
        iconPath: process.execPath,
        iconIndex: 0,
        title: 'Phát / Tạm dừng',
        description: 'Điều khiển phát nhạc Mochy Music'
      },
      {
        program: process.execPath,
        arguments: buildArgs('next'),
        iconPath: process.execPath,
        iconIndex: 0,
        title: 'Bài tiếp theo',
        description: 'Chuyển sang bài kế tiếp'
      },
      {
        program: process.execPath,
        arguments: buildArgs('prev'),
        iconPath: process.execPath,
        iconIndex: 0,
        title: 'Bài trước đó',
        description: 'Quay lại bài trước'
      },
      {
        program: process.execPath,
        arguments: buildArgs('search'),
        iconPath: process.execPath,
        iconIndex: 0,
        title: 'Tìm kiếm bài hát',
        description: 'Mở nhanh thanh tìm kiếm'
      },
      {
        program: process.execPath,
        arguments: buildArgs('quit'),
        iconPath: process.execPath,
        iconIndex: 0,
        title: 'Thoát hẳn Mochy Music',
        description: 'Đóng hoàn toàn ứng dụng và tắt phát nền'
      }
    ];
    app.setUserTasks(tasks);
  } catch (_) {}
}

function applyGlobalMediaKeys(enabled) {
  try {
    globalShortcut.unregister('MediaPlayPause');
    globalShortcut.unregister('MediaNextTrack');
    globalShortcut.unregister('MediaPreviousTrack');
  } catch (_) {}
  if (!enabled) return;
  try {
    globalShortcut.register('MediaPlayPause', () => mainWindow?.webContents.send('media:key', 'toggle'));
    globalShortcut.register('MediaNextTrack', () => mainWindow?.webContents.send('media:key', 'next'));
    globalShortcut.register('MediaPreviousTrack', () => mainWindow?.webContents.send('media:key', 'prev'));
  } catch (_) {}
}

function parseCliArgs(argv) {
  let command = null;
  const candidatePaths = [];
  for (const arg of (Array.isArray(argv) ? argv : [])) {
    if (typeof arg !== 'string') continue;
    if (arg.startsWith('--mochy-cmd=')) {
      command = arg.slice('--mochy-cmd='.length).trim();
      continue;
    }
    if (arg.startsWith('-')) continue;
    const ext = path.extname(arg).toLowerCase();
    if (AUDIO_EXTENSIONS.has(ext) || ext === '.mochypl') {
      try {
        if (fs.existsSync(arg) && fs.statSync(arg).isFile()) {
          candidatePaths.push(arg);
        }
      } catch (_) {}
    }
  }
  return { command, filePaths: candidatePaths };
}

function dispatchParsedCliArgs(parsed) {
  if (!mainWindow || mainWindow.isDestroyed() || !parsed) return;
  if (parsed.command) {
    if (parsed.command === 'search') showAndFocusMainWindow();
    if (['toggle', 'next', 'prev'].includes(parsed.command)) {
      mainWindow.webContents.send('media:key', parsed.command);
    } else {
      mainWindow.webContents.send('app:command', parsed.command);
    }
  }
  if (Array.isArray(parsed.filePaths) && parsed.filePaths.length > 0) {
    const classified = classifyDroppedPaths(parsed.filePaths);
    const loadedPlaylists = [];
    for (const plPath of classified.playlistFiles) {
      try {
        const stat = fs.statSync(plPath);
        if (stat.size <= 8 * 1024 * 1024) {
          loadedPlaylists.push(decodeMochyPlFileBuffer(fs.readFileSync(plPath)));
        }
      } catch (_) {}
    }
    if (classified.audioTracks.length > 0 || loadedPlaylists.length > 0) {
      showAndFocusMainWindow();
      mainWindow.webContents.send('local:opened-files', {
        audioTracks: classified.audioTracks,
        playlists: loadedPlaylists
      });
    }
  }
}

// Extract YouTube standard video search results via InnerTube WEB API
async function searchYouTubeInnerTube(query) {
  const body = {
    context: {
      client: {
        clientName: 'WEB',
        clientVersion: '2.20250101.00.00',
        hl: 'vi',
        gl: 'VN'
      }
    },
    query: query
  };
  const data = await httpsRequestJson(
    'https://www.youtube.com/youtubei/v1/search?prettyPrint=false',
    { headers: { 'Content-Type': 'application/json' }, timeoutMs: 10000 },
    body
  );

  const results = [];
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node.videoRenderer) {
      const vr = node.videoRenderer;
      const videoId = vr.videoId;
      const title = vr.title?.runs?.map(r => r.text).join('') || vr.title?.simpleText || '';
      const author = vr.ownerText?.runs?.[0]?.text || vr.longBylineText?.runs?.[0]?.text || 'Nghệ sĩ';
      const durationText = vr.lengthText?.simpleText || '';
      if (videoId && title && durationText) {
        results.push({
          id: videoId,
          videoId: videoId,
          title: title,
          artist: author,
          durationText: durationText,
          durationSec: durationTextToSeconds(durationText),
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          isVideo: true,
          source: 'youtube'
        });
      }
    }
    for (const k of Object.keys(node)) {
      if (results.length < 30) walk(node[k]);
    }
  }
  walk(data);
  return results;
}

function upscaleYtmArtworkUrl(rawUrl, videoId) {
  const url = String(rawUrl || '').trim();
  if (url && /^https?:\/\//i.test(url)) {
    if (url.includes('googleusercontent.com')) {
      return url.replace(/=w\d+-h\d+[^?]*$/, '=w544-h544-l90-rj');
    }
    return url;
  }
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
}

// Extract clean Studio Audio tracks from YouTube Music InnerTube WEB_REMIX API
async function searchYouTubeMusicInnerTube(query, onlySongs = true) {
  const body = {
    context: {
      client: {
        clientName: 'WEB_REMIX',
        clientVersion: '1.20250101.01.00',
        hl: 'vi',
        gl: 'VN'
      }
    },
    query: query
  };
  if (onlySongs) {
    body.params = 'EgWKAQIIAWoKEAkQBRAKEAMQBA==';
  }
  const data = await httpsRequestJson(
    'https://music.youtube.com/youtubei/v1/search?prettyPrint=false',
    { headers: { 'Content-Type': 'application/json', 'Origin': 'https://music.youtube.com' }, timeoutMs: 10000 },
    body
  );

  const results = [];
  function walk(node) {
    if (!node || typeof node !== 'object' || results.length >= 25) return;
    if (node.musicResponsiveListItemRenderer) {
      const r = node.musicResponsiveListItemRenderer;
      const videoId = r.playlistItemData?.videoId ||
        r.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
      const cols = Array.isArray(r.flexColumns) ? r.flexColumns : [];
      const title = cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.map(x => x.text).join('').trim() || '';
      const metaRuns = cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
      const fullMeta = metaRuns.map(x => x.text || '').join('');
      const parts = fullMeta.split(' • ').map(s => s.trim()).filter(Boolean);
      if (parts.length && /^(?:bài hát|song|video|đĩa đơn|single|ep)$/i.test(parts[0])) {
        parts.shift();
      }
      let durationText = '';
      if (parts.length && /^\d+(?::\d+){1,2}$/.test(parts[parts.length - 1])) {
        durationText = parts.pop();
      }
      const artist = parts[0] || 'Nghệ sĩ';
      const albumName = parts.length >= 2 ? parts.slice(1).join(' • ') : '';
      const thumbs = r.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
      const bestThumb = thumbs.length ? thumbs[thumbs.length - 1].url : '';
      if (videoId && title && durationText) {
        results.push({
          id: videoId,
          videoId: videoId,
          title: title,
          artist: artist,
          albumName: albumName,
          durationText: durationText,
          durationSec: durationTextToSeconds(durationText),
          thumbnail: upscaleYtmArtworkUrl(bestThumb, videoId),
          isVideo: false,
          source: 'youtube'
        });
      }
    }
    for (const k of Object.keys(node)) {
      if (results.length < 25) walk(node[k]);
    }
  }
  walk(data);
  return results;
}

function mergeDedupTracks(primaryList, secondaryList, limit = 30) {
  const seen = new Set();
  const out = [];
  for (const list of [primaryList, secondaryList]) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const id = String(item?.videoId || item?.id || '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push(item);
      if (out.length >= limit) return out;
    }
  }
  return out;
}

if (gotSingleInstanceLock) {
  app.on('second-instance', (_event, commandLine) => {
    const parsed = parseCliArgs(commandLine);
    if (parsed.command === 'quit' || parsed.command === 'force-close') {
      quitApplicationCleanly();
      return;
    }
    showAndFocusMainWindow();
    if (parsed.command || parsed.filePaths.length > 0) {
      dispatchParsedCliArgs(parsed);
    }
  });

  app.whenReady().then(() => {
    const startupParsed = parseCliArgs(process.argv);
    if (startupParsed.command === 'quit' || startupParsed.command === 'force-close') {
      quitApplicationCleanly();
      return;
    }
    Menu.setApplicationMenu(null);
    setupAdBlocker();
    createAudioWindow();
    createMainWindow();
    createSystemTray();
    setupWindowsJumpList();
    startAudioTelemetryLoop();
    applyGlobalMediaKeys(!!windowPrefs.globalMediaKeys);

    if (startupParsed.command || startupParsed.filePaths.length > 0) {
      pendingStartupArgs = startupParsed;
    }
  });
}

app.on('before-quit', () => {
  isQuitting = true;
  activeYouTubeVideoId = null;
  clearTimeout(saveBoundsTimer);
  clearTimeout(audioTelemetryTimer);
  audioTelemetryTimer = null;
  try { globalShortcut.unregisterAll(); } catch (_) {}
  for (const win of [audioWindow, ytmWebWindow]) {
    if (win && !win.isDestroyed()) {
      try { win.destroy(); } catch (_) {}
    }
  }
  audioWindow = null;
  ytmWebWindow = null;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') quitApplicationCleanly();
});

// ==================== IPC HANDLERS ====================
ipcMain.handle('app:info', () => ({
  version: pkg.version,
  buildNumber: pkg.buildNumber || '1305',
  fullVersionText: `${pkg.version} build#${pkg.buildNumber || '1305'}`,
  platform: process.platform,
  arch: process.arch,
  otaRepoUrl: `https://github.com/${OTA_OWNER}/${OTA_REPO}`,
  originalRepoUrl: 'https://github.com/realidkroo/Mochy-Music'
}));

ipcMain.handle('window:control', (_e, cmd) => {
  if (cmd === 'quit' || cmd === 'force-close') {
    quitApplicationCleanly();
    return;
  }
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (cmd === 'minimize') mainWindow.minimize();
  else if (cmd === 'maximize') {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  } else if (cmd === 'fullscreen') {
    mainWindow.setFullScreen(!mainWindow.isFullScreen());
  } else if (cmd === 'close') {
    mainWindow.close();
  }
});

ipcMain.handle('window:get-prefs', () => ({
  closeToTray: windowPrefs.closeToTray !== false,
  globalMediaKeys: !!windowPrefs.globalMediaKeys,
  isMaximized: mainWindow && !mainWindow.isDestroyed() ? mainWindow.isMaximized() : !!windowPrefs.isMaximized
}));

ipcMain.handle('window:set-prefs', (_e, prefs) => {
  if (prefs && typeof prefs === 'object') {
    if (typeof prefs.closeToTray === 'boolean') {
      windowPrefs.closeToTray = prefs.closeToTray;
    }
    if (typeof prefs.globalMediaKeys === 'boolean') {
      windowPrefs.globalMediaKeys = prefs.globalMediaKeys;
      applyGlobalMediaKeys(windowPrefs.globalMediaKeys);
    }
    saveWindowPrefs();
  }
  return {
    closeToTray: windowPrefs.closeToTray !== false,
    globalMediaKeys: !!windowPrefs.globalMediaKeys
  };
});

ipcMain.handle('app:open-external', (_e, url) => {
  if (url && /^https?:\/\//i.test(url)) shell.openExternal(url);
});

ipcMain.handle('ytm:search', async (_e, query) => {
  if (!query || !query.trim()) return [];
  const q = query.trim();
  const [ytmRes, ytRes] = await Promise.allSettled([
    searchYouTubeMusicInnerTube(q, true),
    searchYouTubeInnerTube(q)
  ]);
  const studioSongs = ytmRes.status === 'fulfilled' ? ytmRes.value : [];
  const videoResults = ytRes.status === 'fulfilled' ? ytRes.value : [];
  return mergeDedupTracks(studioSongs, videoResults, 30);
});

ipcMain.handle('ytm:trending', async (_e, category) => {
  const queries = {
    vpop: 'Nhạc Trẻ Việt Nam Thịnh Hành',
    lofi: 'Lofi Chill Tiếng Việt',
    remix: 'Nhạc Remix Việt Nam Thịnh Hành',
    usuk: 'Top Pop Hits',
    bolero: 'Nhạc Trữ Tình Bolero Hay Nhất'
  };
  const q = queries[category] || queries.vpop;
  let studioSongs = [];
  try {
    const rawStudio = await searchYouTubeMusicInnerTube(q, true);
    // Filter out long compilations / medleys (> 11 min) on Home trending shelves
    studioSongs = rawStudio.filter(item => !item.durationSec || item.durationSec <= 660);
  } catch (_) {}

  if (studioSongs.length >= 8) {
    return studioSongs;
  }

  let fallback = [];
  try {
    const rawWeb = await searchYouTubeInnerTube(`${q} Official`);
    fallback = rawWeb.filter(item => !item.durationSec || item.durationSec <= 660);
  } catch (_) {}
  return mergeDedupTracks(studioSongs, fallback, 24);
});

ipcMain.handle('player:load-yt', async (_e, videoId) => {
  if (!videoId) return { ok: false };
  activeYouTubeVideoId = String(videoId);
  lastSentPlayerTelemetry = null;
  if (!audioWindow || audioWindow.isDestroyed()) createAudioWindow();
  const targetUrl = `https://music.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  await audioWindow.loadURL(targetUrl);
  injectAudioBridge();
  setTimeout(() => injectAudioBridge(), 1200);
  return { ok: true };
});

ipcMain.handle('player:control', async (_e, action, value) => {
  if (!audioWindow || audioWindow.isDestroyed()) return;
  if (action === 'play') {
    await audioWindow.webContents.executeJavaScript(`document.querySelector('video')?.play()`).catch(() => {});
  } else if (action === 'pause') {
    await audioWindow.webContents.executeJavaScript(`document.querySelector('video')?.pause()`).catch(() => {});
  } else if (action === 'stop') {
    activeYouTubeVideoId = null;
    await audioWindow.loadURL('about:blank').catch(() => {});
  } else if (action === 'seek') {
    const sec = Number(value) || 0;
    await audioWindow.webContents.executeJavaScript(`
      (function(){ const v = document.querySelector('video'); if (v) v.currentTime = ${sec}; })();
    `).catch(() => {});
  } else if (action === 'volume') {
    const vol = Math.max(0, Math.min(1, Number(value)));
    await audioWindow.webContents.executeJavaScript(`
      (function(){ const v = document.querySelector('video'); if (v) v.volume = ${vol}; })();
    `).catch(() => {});
  } else if (action === 'mute') {
    const muted = !!value;
    await audioWindow.webContents.executeJavaScript(`
      (function(){ window.__mochyUserMuted = ${muted}; const v = document.querySelector('video'); if (v) v.muted = ${muted}; })();
    `).catch(() => {});
  } else if (action === 'speed') {
    const rate = Math.max(0.25, Math.min(2.5, Number(value) || 1));
    await audioWindow.webContents.executeJavaScript(`
      (function(){ const v = document.querySelector('video'); if (v) v.playbackRate = ${rate}; })();
    `).catch(() => {});
  }
});

ipcMain.handle('player:sync-meta', async (_e, meta) => {
  const next = {
    title: String(meta?.title || ''),
    artist: String(meta?.artist || ''),
    isPlaying: !!meta?.isPlaying,
    thumbnail: String(meta?.thumbnail || '')
  };
  const changed = next.title !== lastPlayerMeta.title ||
    next.artist !== lastPlayerMeta.artist ||
    next.isPlaying !== lastPlayerMeta.isPlaying;
  lastPlayerMeta = next;
  if (changed) {
    refreshTrayVisuals();
  }
  if (activeYouTubeVideoId && audioWindow && !audioWindow.isDestroyed()) {
    const payload = JSON.stringify(lastPlayerMeta);
    audioWindow.webContents.executeJavaScript(`
      if (window.__mochySetMediaMeta) window.__mochySetMediaMeta(${payload});
    `).catch(() => {});
  }
});

ipcMain.handle('app:set-icon', (_e, iconFileName) => {
  if (!iconFileName) return { ok: false };
  const safeName = path.basename(String(iconFileName));
  const candidate = path.join(__dirname, 'renderer', 'assets', 'icons', safeName);
  if (!fs.existsSync(candidate)) return { ok: false };
  try {
    const img = nativeImage.createFromPath(candidate);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setIcon(img);
    }
    if (tray && !tray.isDestroyed()) {
      tray.setImage(img.resize({ width: 32, height: 32 }));
    }
    return { ok: true };
  } catch (_) {
    return { ok: false };
  }
});

ipcMain.handle('player:set-eq', async (_e, eqState) => {
  currentEqState = eqState || currentEqState;
  if (!audioWindow || audioWindow.isDestroyed()) return;
  const payload = JSON.stringify(currentEqState);
  await audioWindow.webContents.executeJavaScript(`
    if (window.__mochyApplyEq) window.__mochyApplyEq(${payload});
  `).catch(() => {});
});

async function fetchYouLyPlusLyrics(track, parsed, trackDurationSec) {
  if (!parsed?.songClean) return null;
  const bases = [
    'https://lyricsplus.prjktla.my.id/v2/lyrics/get',
    'https://lyricsplus.binimum.org/v2/lyrics/get'
  ];
  const aliases = parsed.artistAliases?.length ? parsed.artistAliases.slice(0, 3) : [parsed.primaryArtist].filter(Boolean);
  if (aliases.length === 0) aliases.push('');

  const queryOnce = async (alias, includeDuration) => {
    const qs = new URLSearchParams({ title: parsed.songClean });
    if (alias) qs.set('artist', alias);
    if (track?.albumName && String(track.albumName).trim()) {
      qs.set('album', String(track.albumName).trim());
    }
    if (includeDuration && trackDurationSec > 0) {
      qs.set('duration', String(Math.round(trackDurationSec)));
    }
    for (const base of bases) {
      try {
        const json = await httpsRequestJson(`${base}?${qs.toString()}`, {
          headers: { 'User-Agent': 'Mochy (+https://github.com/realidkroo/Mochy-Music)' },
          timeoutMs: 6000
        });
        const parsedRes = parseYouLyPlusResponse(json, parsed);
        if (!parsedRes || parsedRes.synced.length === 0) continue;

        const match = isTitleAndArtistMatch(
          parsedRes.trackName || parsed.songClean,
          parsedRes.artistName || alias,
          parsed
        );
        if (!match.titleOk) continue;
        if (aliases[0] && parsedRes.artistName && !match.artistOk) continue;

        // Reject studio lyrics that are significantly LONGER than the playing track;
        // shorter studio lyrics on a longer MV are kept so SponsorBlock/captions can align the intro.
        if (trackDurationSec > 0 && parsedRes.durationSec > 0) {
          if (parsedRes.durationSec - trackDurationSec > 25) continue;
          if (!parsed.isMusicVideo && trackDurationSec - parsedRes.durationSec > 130) continue;
        }
        return parsedRes;
      } catch (_) {}
    }
    return null;
  };

  for (const alias of aliases) {
    const tryWithDur = trackDurationSec > 0 && !parsed.isMusicVideo;
    const hit = await queryOnce(alias, tryWithDur);
    if (hit) return hit;
    if (tryWithDur) {
      const hitNoDur = await queryOnce(alias, false);
      if (hitNoDur) return hitNoDur;
    }
  }
  return null;
}

async function fetchSimpMusicLyrics(videoId, parsed, trackDurationSec) {
  if (!videoId || String(videoId).startsWith('local:')) return null;
  try {
    const simp = await httpsRequestJson(`https://api-lyrics.simpmusic.org/v1/${encodeURIComponent(videoId)}`, {
      headers: { 'User-Agent': 'SimpMusicLyrics/1.0' },
      timeoutMs: 5500
    });
    const items = simp && simp.success && Array.isArray(simp.data) ? simp.data : [];
    return filterAndPickSimpMusicItem(items, trackDurationSec, parsed);
  } catch (_) {
    return null;
  }
}

async function fetchLrcLibLyrics(parsed, trackDurationSec) {
  const queries = Array.isArray(parsed?.candidates) ? parsed.candidates.slice(0, 4) : [];
  if (queries.length === 0) return null;
  const collected = [];
  for (const query of queries) {
    try {
      const list = await httpsRequestJson(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`, {
        timeoutMs: 6000
      });
      if (Array.isArray(list) && list.length > 0) {
        collected.push(...list);
        const earlyPick = pickBestLrcLibItem(collected, trackDurationSec, parsed);
        if (earlyPick && earlyPick.synced.length >= 3) {
          return earlyPick;
        }
      }
    } catch (_) {}
  }
  return pickBestLrcLibItem(collected, trackDurationSec, parsed);
}

async function fetchYouTubeCaptionLyrics(videoId, parsed, trackDurationSec) {
  if (!videoId || String(videoId).startsWith('local:') || !audioWindow || audioWindow.isDestroyed() || activeYouTubeVideoId !== videoId) {
    return null;
  }
  try {
    const trackMeta = await audioWindow.webContents.executeJavaScript(`
      (function() {
        try {
          const tracks = window.ytInitialPlayerResponse?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
          if (!Array.isArray(tracks) || !tracks.length) return null;
          const manual = tracks.filter(t => t.kind !== 'asr');
          const pool = manual.length ? manual : tracks;
          const picked = pool.find(t => t.languageCode === 'vi') || pool.find(t => t.languageCode === 'en') || pool[0];
          return picked && picked.baseUrl ? { url: picked.baseUrl + '&fmt=json3', isAsr: picked.kind === 'asr' } : null;
        } catch (_) { return null; }
      })();
    `);
    if (!trackMeta || !trackMeta.url) return null;
    const capJson = await httpsRequestJson(trackMeta.url, { timeoutMs: 5000 });
    if (!capJson || !Array.isArray(capJson.events)) return null;
    const synced = [];
    for (const ev of capJson.events) {
      if (!Array.isArray(ev.segs)) continue;
      const text = ev.segs.map(s => s.utf8 || '').join('').replace(/\s+/g, ' ').trim();
      if (!text || /^\[.*\]$/.test(text)) continue;
      if (typeof ev.tStartMs === 'number') {
        synced.push({ time: +(ev.tStartMs / 1000).toFixed(3), text });
      }
    }
    if (synced.length < 3) return null;
    return {
      synced,
      plain: synced.map(s => s.text).join('\n'),
      provider: 'YouTube CC',
      hasWordSync: false,
      isAutoGenerated: !!trackMeta.isAsr,
      durationSec: trackDurationSec > 0 ? Math.round(trackDurationSec) : Math.round(synced[synced.length - 1].time),
      trackName: parsed?.songClean || '',
      artistName: parsed?.primaryArtist || ''
    };
  } catch (_) {
    return null;
  }
}

ipcMain.handle('lyrics:get', async (_e, track) => {
  if (!track || !track.title) return { synced: [], plain: '', provider: '', alternatives: [] };
  const videoId = String(track.videoId || (track.source === 'youtube' ? track.id : '') || '').trim();
  const trackDurationSec = Number(track.durationSec) > 0
    ? Number(track.durationSec)
    : Math.max(0, durationTextToSeconds(track.durationText));
  const parsed = parseSmartTrackQueries(track);

  const [youlRes, simpRes, lrcRes, capRes] = await Promise.allSettled([
    fetchYouLyPlusLyrics(track, parsed, trackDurationSec),
    fetchSimpMusicLyrics(videoId, parsed, trackDurationSec),
    fetchLrcLibLyrics(parsed, trackDurationSec),
    fetchYouTubeCaptionLyrics(videoId, parsed, trackDurationSec)
  ]);

  const ytCap = capRes.status === 'fulfilled' ? capRes.value : null;
  let candidates = [
    youlRes.status === 'fulfilled' ? youlRes.value : null,
    simpRes.status === 'fulfilled' ? simpRes.value : null,
    lrcRes.status === 'fulfilled' ? lrcRes.value : null,
    ytCap
  ].filter(c => c && ((Array.isArray(c.synced) && c.synced.length > 0) || (c.plain && c.plain.trim())));

  // Deduplicate by provider name
  const seenProv = new Set();
  candidates = candidates.filter((c) => {
    if (seenProv.has(c.provider)) return false;
    seenProv.add(c.provider);
    return true;
  });

  if (candidates.length === 0) {
    return { synced: [], plain: '', provider: '', alternatives: [] };
  }

  // Align studio-timed lyrics onto Official Music Videos using CaptionAnchors + SponsorBlock music_offtopic
  const needsMvAlignment = videoId &&
    !videoId.startsWith('local:') &&
    candidates.some((c) => c.provider !== 'YouTube CC' && c.synced.length >= 3 &&
      ((trackDurationSec > 0 && c.durationSec > 0 && trackDurationSec - c.durationSec >= 10) || (c.durationSec <= 0 && parsed.isMusicVideo)));

  let sponsorSegments = [];
  if (needsMvAlignment) {
    try {
      const sbUrl = `https://sponsor.ajay.app/api/skipSegments?videoID=${encodeURIComponent(videoId)}&categories=${encodeURIComponent('["music_offtopic","intro","outro"]')}`;
      const sbData = await httpsRequestJson(sbUrl, { timeoutMs: 3500 });
      if (Array.isArray(sbData)) sponsorSegments = sbData;
    } catch (_) {}
  }

  candidates = candidates.map((cand) => {
    if (cand.provider === 'YouTube CC' || cand.synced.length < 3) return cand;
    const offsetSec = computeMvIntroOffsetSec({
      trackDurationSec,
      lyricsDurationSec: cand.durationSec,
      isMusicVideo: parsed.isMusicVideo,
      sponsorSegments,
      captionCues: ytCap?.synced || [],
      syncedLines: cand.synced
    });
    return Math.abs(offsetSec) >= 0.5 ? shiftSyncedLyrics(cand, offsetSec) : cand;
  });

  const providerRank = (cand) => {
    if (!cand.synced || cand.synced.length === 0) return 100;
    if (cand.provider === 'YouLyPlus') return cand.hasWordSync ? 0 : 1;
    if (cand.provider === 'SimpMusic') return 2;
    if (cand.provider === 'LRCLIB') return 3;
    if (cand.provider === 'YouTube CC') return cand.isAutoGenerated ? 9 : 5;
    return 6;
  };
  candidates.sort((a, b) => providerRank(a) - providerRank(b));

  const alternatives = candidates.slice(0, 4).map(({ ...c }) => c);
  const best = alternatives[0];
  return {
    ...best,
    alternatives
  };
});

ipcMain.handle('lyrics:translate', async (_e, lines) => {
  if (!Array.isArray(lines) || !lines.length) return [];
  try {
    const joined = lines.slice(0, 120).join('\n');
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=vi&dt=t&q=${encodeURIComponent(joined)}`;
    const data = await httpsRequestJson(url);
    if (!Array.isArray(data) || !Array.isArray(data[0])) return [];
    const fullTranslated = data[0].map(seg => (Array.isArray(seg) ? seg[0] : '')).join('');
    return fullTranslated.split('\n').map(s => s.trim());
  } catch (_) {
    return [];
  }
});

ipcMain.handle('canvas:get', async (_e, track) => {
  if (!track || !track.title) return { videoUrl: null };
  const parsed = parseSmartTrackQueries(track);
  const q = encodeURIComponent(`${parsed.primaryArtist} - ${parsed.songClean}`.trim());
  const instances = [
    'https://api.monochrome.tf/',
    'https://eu-central.monochrome.tf/',
    'https://us-west.monochrome.tf/'
  ];
  for (const base of instances) {
    try {
      const root = await httpsRequestJson(`${base}search/?s=${q}`);
      const items = root?.tracks?.items || root?.data?.tracks?.items || root?.items || [];
      if (!Array.isArray(items)) continue;
      for (const item of items) {
        const vc = item?.album?.videoCover;
        if (vc && typeof vc === 'string') {
          const parts = vc.split('-');
          if (parts.length === 5) {
            return {
              videoUrl: `https://resources.tidal.com/videos/${parts[0]}/${parts[1]}/${parts[2]}/${parts[3]}/${parts[4]}/1280x1280.mp4`
            };
          }
        }
      }
    } catch (_) {}
  }
  return { videoUrl: null };
});

ipcMain.handle('ytm:open-web-window', () => {
  if (ytmWebWindow && !ytmWebWindow.isDestroyed()) {
    ytmWebWindow.show();
    ytmWebWindow.focus();
    return;
  }
  ytmWebWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    title: 'Mochy Music — YouTube Music Web (Đã chặn quảng cáo)',
    icon: getIconPath(),
    backgroundColor: '#090d0c',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  ytmWebWindow.loadURL('https://music.youtube.com/?hl=vi');
  ytmWebWindow.webContents.on('will-prevent-unload', (e) => e.preventDefault());
  ytmWebWindow.on('closed', () => { ytmWebWindow = null; });
});

ipcMain.handle('local:pick-files', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Chọn tệp nhạc trong máy tính',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Tệp Âm Thanh (MP3, FLAC, WAV, M4A, OGG)', extensions: ['mp3', 'flac', 'wav', 'm4a', 'ogg', 'opus', 'aac'] }
    ]
  });
  if (res.canceled || !res.filePaths.length) return [];
  return res.filePaths.map(buildLocalTrackFromPath);
});

ipcMain.handle('local:parse-paths', async (_e, filePaths) => {
  const validFiles = (Array.isArray(filePaths) ? filePaths : []).filter((fp) => {
    try {
      return typeof fp === 'string' && fs.existsSync(fp) && fs.statSync(fp).isFile();
    } catch (_) {
      return false;
    }
  });
  const classified = classifyDroppedPaths(validFiles);
  const playlists = [];
  const errors = [];
  for (const plPath of classified.playlistFiles) {
    try {
      const stat = fs.statSync(plPath);
      if (stat.size > 8 * 1024 * 1024) {
        errors.push(`Tệp "${path.basename(plPath)}" vượt quá 8 MB.`);
        continue;
      }
      playlists.push(decodeMochyPlFileBuffer(fs.readFileSync(plPath)));
    } catch (err) {
      errors.push(err.message);
    }
  }
  return { audioTracks: classified.audioTracks, playlists, errors };
});

// ==================== PLAYLIST SHARE (mochypl1: & .mochypl) ====================
ipcMain.handle('playlist:encode-code', async (_e, playlist) => {
  try {
    return { ok: true, code: encodePlaylistCode(playlist) };
  } catch (err) {
    return { ok: false, message: err.message };
  }
});

ipcMain.handle('playlist:decode-code', async (_e, rawText) => {
  try {
    return { ok: true, playlist: decodePlaylistCode(rawText) };
  } catch (err) {
    return { ok: false, message: err.message };
  }
});

ipcMain.handle('playlist:export-file', async (_e, playlist) => {
  try {
    const buffer = encodeMochyPlFileBuffer(playlist);
    const safeName = String(playlist?.name || 'mochy-playlist')
      .replace(/[<>:"/\\|?*]+/g, '_')
      .trim()
      .slice(0, 60) || 'mochy-playlist';
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Xuất danh sách phát Mochy (.mochypl)',
      defaultPath: path.join(app.getPath('downloads'), `${safeName}.mochypl`),
      filters: [{ name: 'Mochy Playlist (.mochypl)', extensions: ['mochypl'] }]
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    fs.writeFileSync(res.filePath, buffer);
    return { ok: true, filePath: res.filePath };
  } catch (err) {
    return { ok: false, message: err.message };
  }
});

ipcMain.handle('playlist:import-file', async (_e, directPath) => {
  try {
    let targetPath = directPath;
    if (!targetPath) {
      const res = await dialog.showOpenDialog(mainWindow, {
        title: 'Nhập danh sách phát Mochy (.mochypl)',
        properties: ['openFile'],
        filters: [{ name: 'Mochy Playlist (.mochypl)', extensions: ['mochypl'] }]
      });
      if (res.canceled || !res.filePaths.length) return { ok: false, canceled: true };
      targetPath = res.filePaths[0];
    }
    if (path.extname(String(targetPath)).toLowerCase() !== '.mochypl') {
      return { ok: false, message: 'Vui lòng chọn đúng tệp có đuôi .mochypl.' };
    }
    const stat = fs.statSync(targetPath);
    if (!stat.isFile() || stat.size > 8 * 1024 * 1024) {
      return { ok: false, message: 'Tệp .mochypl không hợp lệ hoặc vượt quá 8 MB.' };
    }
    const parsed = decodeMochyPlFileBuffer(fs.readFileSync(targetPath));
    return { ok: true, playlist: parsed };
  } catch (err) {
    return { ok: false, message: err.message };
  }
});

// ==================== GITHUB OTA CHECK & INSTALL ====================
function httpsGetText(url, timeoutMs = 15000, hops = 0) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: { 'User-Agent': 'MochyMusic-Desktop-OTA', 'Accept': '*/*' },
      timeout: timeoutMs
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops < 6) {
        res.resume();
        return httpsGetText(new URL(res.headers.location, url).toString(), timeoutMs, hops + 1).then(resolve, reject);
      }
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode}`));
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      res.on('error', reject);
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(new Error('Request timeout')); });
  });
}

function unescapeXmlHtml(input) {
  let out = input || '';
  for (let i = 0; i < 2; i++) {
    out = out
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&amp;/g, '&');
  }
  return out;
}

function atomHtmlToMarkdown(raw) {
  return unescapeXmlHtml(raw)
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/g, '### $1')
    .replace(/<h4[^>]*>([\s\S]*?)<\/h4>/g, '#### $1')
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/g, '**$1**')
    .replace(/<b[^>]*>([\s\S]*?)<\/b>/g, '**$1**')
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/g, '`$1`')
    .replace(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, '[$2]($1)')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/g, '- $1')
    .replace(/<hr\s*\/?>/g, '---')
    .replace(/<\/?(ul|ol|p|div|span|br)[^>]*>/g, '')
    .replace(/<[^>]+>/g, '')
    .trim();
}

async function fetchReleasesViaAtom() {
  const xml = await httpsGetText(RELEASES_ATOM);
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => m[1]);
  const releases = [];
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const tag = (e.match(/releases\/tag\/([^"&<>\s]+)/) || [])[1];
    if (!tag) continue;
    const title = unescapeXmlHtml((e.match(/<title[^>]*>([\s\S]*?)<\/title>/) || [])[1] || tag);
    const body = atomHtmlToMarkdown((e.match(/<content[^>]*>([\s\S]*?)<\/content>/) || [])[1] || '');
    const publishedAt = ((e.match(/<updated[^>]*>([\s\S]*?)<\/updated>/) || [])[1] || '').trim();
    let names = [...new Set([...body.matchAll(/Mochy-Music-[^\s*`"<>()]+?\.(?:exe|AppImage|deb|apk)/gi)].map((m) => m[0]))];
    if (!names.some((n) => /\.(exe|AppImage|deb)$/i.test(n)) && i < 3) {
      try {
        const html = await httpsGetText(`https://github.com/${OTA_OWNER}/${OTA_REPO}/releases/expanded_assets/${tag}`, 8000);
        names = [...new Set([...html.matchAll(/releases\/download\/[^/"]+\/([^"<>\s/]+?\.(?:exe|AppImage|deb|apk))"/gi)]
          .map((m) => decodeURIComponent(m[1])))];
      } catch (_) {}
    }
    releases.push({
      draft: false,
      prerelease: false,
      name: title,
      tag_name: tag,
      body,
      html_url: `https://github.com/${OTA_OWNER}/${OTA_REPO}/releases/tag/${tag}`,
      published_at: publishedAt,
      assets: names.map((n) => ({
        name: n,
        size: 0,
        browser_download_url: `https://github.com/${OTA_OWNER}/${OTA_REPO}/releases/download/${tag}/${n}`
      }))
    });
  }
  return releases;
}

ipcMain.handle('ota:check', async () => {
  try {
    let releases = null;
    try {
      releases = await httpsRequestJson(RELEASES_API);
    } catch (_) {
      releases = null;
    }
    if (!Array.isArray(releases) || releases.length === 0) {
      releases = await fetchReleasesViaAtom();
    }
    if (!Array.isArray(releases) || releases.length === 0) {
      return { status: 'error', message: 'Không đọc được danh sách bản phát hành trên GitHub' };
    }

    const picked = selectDesktopReleaseUpdate(releases, process.platform, pkg.version || '12.3.5');
    if (!picked) {
      return {
        status: 'upToDate',
        currentVersion: `${pkg.version} (build#${pkg.buildNumber || '1305'})`
      };
    }

    return {
      status: 'available',
      currentVersion: `${pkg.version} (build#${pkg.buildNumber || '1305'})`,
      latestVersion: picked.latestVersion,
      title: picked.newest.name || picked.newest.tag_name,
      tag: picked.newest.tag_name,
      body: picked.newest.body || '',
      htmlUrl: picked.newest.html_url,
      publishedAt: picked.newest.published_at,
      downloadUrl: picked.matchedAsset.browser_download_url,
      assetName: picked.matchedAsset.name,
      assetSize: picked.matchedAsset.size || 0
    };
  } catch (err) {
    return { status: 'error', message: err.message };
  }
});

ipcMain.handle('ota:install', async (_e, releaseInfo) => {
  if (!releaseInfo || !releaseInfo.downloadUrl) {
    if (releaseInfo?.htmlUrl) shell.openExternal(releaseInfo.htmlUrl);
    return { ok: false, message: 'Không tìm thấy tệp cài đặt cho hệ điều hành này, đã mở trang Releases.' };
  }
  const destDir = app.getPath('temp');
  const destFile = path.join(destDir, releaseInfo.assetName || (process.platform === 'win32' ? 'Mochy-Update-Setup.exe' : 'Mochy-Update.AppImage'));
  const partFile = destFile + '.part';

  return new Promise((resolve) => {
    let settled = false;
    function clearProgress() {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setProgressBar(-1);
      }
    }
    function fail(message) {
      if (settled) return;
      settled = true;
      clearProgress();
      try { fs.rmSync(partFile, { force: true }); } catch (_) {}
      resolve({ ok: false, message });
    }
    function download(url, hops = 0) {
      https.get(url, { headers: { 'User-Agent': 'MochyMusic-Desktop-OTA' } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          if (hops >= 6) return fail('Quá nhiều lần chuyển hướng khi tải bản cập nhật');
          return download(new URL(res.headers.location, url).toString(), hops + 1);
        }
        if (res.statusCode !== 200) {
          res.resume();
          return fail(`Máy chủ trả về mã lỗi HTTP ${res.statusCode}`);
        }
        const total = parseInt(res.headers['content-length'] || '0', 10) || releaseInfo.assetSize || 0;
        let downloaded = 0;
        const fileStream = fs.createWriteStream(partFile);

        res.on('data', (chunk) => {
          downloaded += chunk.length;
          if (total > 0 && mainWindow && !mainWindow.isDestroyed()) {
            const ratio = Math.min(1, downloaded / total);
            mainWindow.setProgressBar(ratio);
            mainWindow.webContents.send('ota:progress', {
              percent: Math.min(100, Math.round(ratio * 100)),
              downloaded,
              total
            });
          }
        });
        res.on('error', (err) => { fileStream.destroy(); fail(err.message); });
        fileStream.on('error', (err) => fail(err.message));

        res.pipe(fileStream);
        fileStream.on('finish', () => {
          fileStream.close(() => {
            if (total > 0 && downloaded !== total) {
              return fail(`Tệp tải về bị thiếu (${downloaded}/${total} bytes), hãy thử lại`);
            }
            try {
              fs.rmSync(destFile, { force: true });
              fs.renameSync(partFile, destFile);
            } catch (err) {
              return fail(err.message);
            }
            settled = true;
            clearProgress();
            if (process.platform === 'win32') {
              spawn(destFile, [], { detached: true, stdio: 'ignore' }).unref();
              setTimeout(() => quitApplicationCleanly(), 500);
              resolve({ ok: true });
            } else {
              try { fs.chmodSync(destFile, 0o755); } catch (_) {}
              shell.showItemInFolder(destFile);
              resolve({ ok: true, filePath: destFile });
            }
          });
        });
      }).on('error', (err) => fail(err.message));
    }
    download(releaseInfo.downloadUrl);
  });
});
