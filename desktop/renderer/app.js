(function () {
  const api = window.mochyAPI;
  const localAudio = document.getElementById('local-audio-player');

  // ==================== PERSISTENT STATE ====================
  const storage = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (_) {
        return fallback;
      }
    },
    set(key, val) {
      try {
        localStorage.setItem(key, JSON.stringify(val));
      } catch (_) {}
    }
  };

  const LOGO_MOI_ICONS = [
    { id: 'default', name: 'Mochy Mặc định', file: 'mochy_avatar_default.png' },
    { id: 'happy', name: 'Mochy Vui vẻ', file: 'mochy_avatar_happy.png' },
    { id: 'music', name: 'Mochy Nghe nhạc', file: 'mochy_avatar_music.png' },
    { id: 'sleep', name: 'Mochy Ngủ gật', file: 'mochy_avatar_sleep.png' },
    { id: 'play_dark', name: 'Nút Play Tối', file: 'mochy_play_dark.png' },
    { id: 'play_gradient', name: 'Nút Play Chuyển sắc', file: 'mochy_play_gradient.png' },
    { id: 'play_glass', name: 'Nút Play Kính mờ', file: 'mochy_play_glass.png' },
    { id: 'play_galaxy', name: 'Nút Play Ngân hà', file: 'mochy_play_galaxy.png' }
  ];

  const PROFILE_AVATARS = [
    'assets/icons/ic_launcher_anime.webp',
    'assets/icons/mochy_avatar_default.png',
    'assets/icons/mochy_avatar_happy.png',
    'assets/icons/mochy_avatar_music.png',
    'assets/icons/mochy_avatar_sleep.png',
    'assets/icons/dev_keycii.jpg',
    'assets/icons/mochy_discord.png'
  ];

  // Subdued OLED-blended gradients matching Android SearchDesign.kt MoodTile tone
  const MOOD_CATEGORIES = [
    { title: 'Nhạc Trẻ Thịnh Hành', query: 'Nhạc Trẻ Việt Nam Thịnh Hành Official MV', bg: 'linear-gradient(135deg, #5A1E2E 0%, #1D1216 100%)', c1: 'https://i.ytimg.com/vi/abPmZCZZrFA/hqdefault.jpg', c2: 'https://i.ytimg.com/vi/FN7ALfpGxiI/hqdefault.jpg' },
    { title: 'Lofi Chill Tiếng Việt', query: 'Nhạc Lofi Chill Tiếng Việt Nghe Nhẹ Nhàng', bg: 'linear-gradient(135deg, #2A2946 0%, #151520 100%)', c1: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg', c2: 'https://i.ytimg.com/vi/5qap5aO4i9A/hqdefault.jpg' },
    { title: 'Hip-Hop & Rap Việt', query: 'Rap Việt Mới Nhất Thịnh Hành Official', bg: 'linear-gradient(135deg, #52351A 0%, #1C1612 100%)', c1: 'https://i.ytimg.com/vi/ddaEtFOsFeM/hqdefault.jpg', c2: 'https://i.ytimg.com/vi/2Vv-BfVoq4g/hqdefault.jpg' },
    { title: 'Remix Hot TikTok', query: 'Nhạc Remix Việt Nam Hot TikTok', bg: 'linear-gradient(135deg, #422254 0%, #19131F 100%)', c1: 'https://i.ytimg.com/vi/kJQP7kiw5Fk/hqdefault.jpg', c2: 'https://i.ytimg.com/vi/RgKAFK5djSk/hqdefault.jpg' },
    { title: 'Trữ Tình & Bolero', query: 'Nhạc Trữ Tình Bolero Tuyển Chọn Hay Nhất', bg: 'linear-gradient(135deg, #174540 0%, #121B1A 100%)', c1: 'https://i.ytimg.com/vi/JGwWNGJdvx8/hqdefault.jpg', c2: 'https://i.ytimg.com/vi/09R8_2nJtjg/hqdefault.jpg' },
    { title: 'Indie Việt Tâm Trạng', query: 'Nhạc Indie Việt Nam Hay Nhất Chill', bg: 'linear-gradient(135deg, #1E3554 0%, #131820 100%)', c1: 'https://i.ytimg.com/vi/abPmZCZZrFA/hqdefault.jpg', c2: 'https://i.ytimg.com/vi/ddaEtFOsFeM/hqdefault.jpg' },
    { title: 'US-UK Top Hits', query: 'Top Hits Pop Songs Official Audio', bg: 'linear-gradient(135deg, #4D204A 0%, #1B131B 100%)', c1: 'https://i.ytimg.com/vi/kJQP7kiw5Fk/hqdefault.jpg', c2: 'https://i.ytimg.com/vi/JGwWNGJdvx8/hqdefault.jpg' },
    { title: 'K-Pop Thịnh Hành', query: 'Kpop Top Hits Official MV', bg: 'linear-gradient(135deg, #183D50 0%, #12191E 100%)', c1: 'https://i.ytimg.com/vi/FN7ALfpGxiI/hqdefault.jpg', c2: 'https://i.ytimg.com/vi/09R8_2nJtjg/hqdefault.jpg' }
  ];

  const desktopSaved = storage.get('mochy_desktop_v1', {});
  const lastPlayback = storage.get('mochy_last_playback_v1', null);

  const state = {
    appInfo: { version: '12.3.5', buildNumber: '1305', otaRepoUrl: 'https://github.com/buiduchuy2010qn-prog/Mochy-Music' },
    activeTab: 'home',
    settingsOpen: false,
    settingsSubtab: 'customisation',
    queue: Array.isArray(lastPlayback?.queue) ? lastPlayback.queue : [],
    currentIndex: typeof lastPlayback?.currentIndex === 'number' ? lastPlayback.currentIndex : -1,
    currentTrack: (Array.isArray(lastPlayback?.queue) && typeof lastPlayback?.currentIndex === 'number' && lastPlayback.queue[lastPlayback.currentIndex])
      ? lastPlayback.queue[lastPlayback.currentIndex]
      : null,
    ytLoadedVideoId: null,
    menuTargetTrack: null,
    contextTargetTrack: null,
    pickPlaylistTargetTrack: null,
    isPlaying: false,
    windowVisible: true,
    shuffle: !!desktopSaved.shuffle,
    repeatMode: ['off', 'all', 'one'].includes(desktopSaved.repeatMode) ? desktopSaved.repeatMode : 'off',
    volume: typeof desktopSaved.volume === 'number' ? Math.max(0, Math.min(1, desktopSaved.volume)) : 0.9,
    muted: !!desktopSaved.muted,
    layoutMode: desktopSaved.layoutMode === 'floating' ? 'floating' : 'desktop',
    sidebarCollapsed: !!desktopSaved.sidebarCollapsed,
    sidePanelMode: ['lyrics', 'queue'].includes(desktopSaved.sidePanelMode) ? desktopSaved.sidePanelMode : null,
    winPrefs: { closeToTray: true, globalMediaKeys: false },
    playbackSpeed: 1.0,
    sleepTimerMinutes: 0,
    sleepTimerTimeout: null,
    currentTime: 0,
    duration: 0,
    searchResultsRaw: [],
    searchFilter: 'all',
    lyrics: { synced: [], plain: '', provider: 'YouLyPlus', hasWordSync: false, autoOffsetSec: 0 },
    lyricsAlternatives: [],
    lyricsAltIndex: 0,
    lyricsCheckedWithDuration: false,
    likedTracks: storage.get('mochy_liked_v2', []),
    libraryTracks: storage.get('mochy_library_v2', []),
    localTracks: storage.get('mochy_local_v2', []),
    recentTracks: storage.get('mochy_recent_v2', []),
    playlists: storage.get('mochy_playlists_v2', []),
    activePlaylistId: null,
    listeningSeconds: storage.get('mochy_listen_sec_v2', 3960),
    profile: storage.get('mochy_profile_v2', {
      username: 'duchuy2010',
      userId: '20928256479',
      joined: 'tham gia ngày 8 Th11, 2026',
      avatar: 'assets/icons/ic_launcher_anime.webp',
      appIconId: 'default'
    }),
    blur: storage.get('mochy_blur_v2', {
      enabled: true,
      progressive: true,
      quality: 'high',
      strength: 25,
      componentBlur: true
    }),
    playerCover: storage.get('mochy_player_cover_v2', {
      animatedCanvas: false,
      coverStyle: 'squared'
    }),
    lyricsOffsetSec: 0,
    lyricsTranslated: false,
    translatedLines: [],
    eq: storage.get('mochy_eq_v2', {
      enabled: true,
      gains: [0, 0, 0, 0, 0],
      bassBoost: 0
    }),
    libraryFilter: 'all',
    libraryBentoMode: 'songs',
    latestOtaRelease: null
  };

  let lastSyncedTrayMetaKey = '';
  let localEqNodes = null;
  let dialogResolve = null;
  let lyricsRequestSeq = 0;
  let lastPlayerStateAtMs = 0;
  let lyricsDomCache = { main: [], side: [], lastActiveIdx: -2 };

  // ==================== HELPERS ====================
  function showToast(msg) {
    const t = document.getElementById('mochy-toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t.__timer);
    t.__timer = setTimeout(() => t.classList.remove('show'), 2500);
  }

  function formatTime(sec) {
    if (!isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatBadgeText(track) {
    if (!track) return 'YOUTUBE • HQ';
    if (track.source === 'local') {
      const ext = String(track.ext || 'LOCAL').toUpperCase();
      return ['FLAC', 'WAV'].includes(ext) ? `LOSSLESS • ${ext}` : `LOCAL • ${ext}`;
    }
    return 'YOUTUBE • OPUS HQ';
  }

  function saveDesktopPrefs() {
    storage.set('mochy_desktop_v1', {
      volume: state.volume,
      muted: state.muted,
      shuffle: state.shuffle,
      repeatMode: state.repeatMode,
      layoutMode: state.layoutMode,
      sidebarCollapsed: state.sidebarCollapsed,
      sidePanelMode: state.sidePanelMode
    });
  }

  function savePlaybackSession() {
    const trimmedQueue = state.queue.slice(0, 40);
    const idx = trimmedQueue.findIndex(x => x && state.currentTrack && x.id === state.currentTrack.id);
    storage.set('mochy_last_playback_v1', {
      queue: trimmedQueue,
      currentIndex: idx
    });
  }

  function isLiked(trackId) {
    return state.likedTracks.some(t => t.id === trackId);
  }

  function addTrackToLibrary(track) {
    if (!track || !track.id) return;
    if (!state.libraryTracks.some(t => t.id === track.id)) {
      state.libraryTracks.unshift(track);
      storage.set('mochy_library_v2', state.libraryTracks.slice(0, 200));
      renderLibraryAll();
      renderSidebarQuickCounts();
    }
  }

  function addTrackToRecent(track) {
    if (!track || !track.id) return;
    state.recentTracks = [track, ...state.recentTracks.filter(t => t.id !== track.id)].slice(0, 30);
    storage.set('mochy_recent_v2', state.recentTracks);
    if (!state.libraryTracks.some(t => t.id === track.id)) {
      state.libraryTracks.unshift(track);
      storage.set('mochy_library_v2', state.libraryTracks.slice(0, 200));
    }
    renderRecentSection();
    if (state.activeTab === 'library') renderLibraryAll();
    renderSidebarQuickCounts();
  }

  // ==================== NATIVE MOCHY INPUT DIALOG ====================
  function closeMochyDialog(result = null) {
    const sheet = document.getElementById('sheet-mochy-dialog');
    if (sheet) sheet.style.display = 'none';
    if (dialogResolve) {
      const fn = dialogResolve;
      dialogResolve = null;
      fn(result);
    }
  }

  function openMochyInputDialog({
    eyebrow = 'MOCHY MUSIC',
    title = 'Nhập thông tin',
    desc = '',
    defaultValue = '',
    placeholder = '',
    confirmText = 'Xác nhận',
    showPickFileBtn = false
  }) {
    if (dialogResolve) closeMochyDialog(null);
    return new Promise((resolve) => {
      dialogResolve = resolve;
      document.getElementById('mochy-dialog-eyebrow').textContent = eyebrow;
      document.getElementById('mochy-dialog-title').textContent = title;
      document.getElementById('mochy-dialog-desc').textContent = desc;
      const input = document.getElementById('mochy-dialog-input');
      input.value = defaultValue || '';
      input.placeholder = placeholder || '';
      document.getElementById('btn-mochy-dialog-confirm').textContent = confirmText;
      document.getElementById('btn-mochy-dialog-pickfile').style.display = showPickFileBtn ? 'inline-block' : 'none';
      document.getElementById('sheet-mochy-dialog').style.display = 'flex';
      setTimeout(() => {
        input.focus();
        input.select();
      }, 30);
    });
  }

  document.getElementById('btn-mochy-dialog-cancel')?.addEventListener('click', () => closeMochyDialog(null));
  document.getElementById('btn-mochy-dialog-confirm')?.addEventListener('click', () => {
    const val = document.getElementById('mochy-dialog-input')?.value || '';
    closeMochyDialog({ action: 'confirm', value: val });
  });
  document.getElementById('btn-mochy-dialog-pickfile')?.addEventListener('click', () => {
    closeMochyDialog({ action: 'pickfile', value: '' });
  });
  document.getElementById('mochy-dialog-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const val = document.getElementById('mochy-dialog-input')?.value || '';
      closeMochyDialog({ action: 'confirm', value: val });
    }
  });

  // ==================== WINDOW CONTROLS & TITLEBAR ====================
  document.getElementById('btn-win-min')?.addEventListener('click', () => api.windowControl('minimize'));
  document.getElementById('btn-win-max')?.addEventListener('click', () => api.windowControl('maximize'));
  document.getElementById('btn-win-close')?.addEventListener('click', (e) => {
    api.windowControl(e.shiftKey ? 'quit' : 'close');
  });
  document.getElementById('btn-settings-quit-app')?.addEventListener('click', () => api.windowControl('quit'));

  function setAppVisibility(visible) {
    const next = !!visible && !document.hidden;
    if (state.windowVisible === next) return;
    state.windowVisible = next;
    document.body.classList.toggle('app-hidden', !next);
    const canvasVideo = document.getElementById('player-canvas-video');
    if (!next) {
      if (canvasVideo) canvasVideo.pause();
    } else {
      applyPlayerCoverSettings();
      updateProgressBars();
      syncActiveLyric(state.currentTime, true);
    }
  }

  api.onWindowVisibility?.((st) => setAppVisibility(st?.visible !== false));
  document.addEventListener('visibilitychange', () => setAppVisibility(!document.hidden));

  api.onWindowState((st) => {
    const isMax = !!st?.isMaximized;
    const isFull = !!st?.isFullScreen;
    document.body.classList.toggle('window-maximized', isMax && !isFull);
    const ins = (isMax && !isFull && st?.maxInsets) ? st.maxInsets : { top: 0, right: 0, bottom: 0, left: 0 };
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--win-inset-top', `${ins.top || 0}px`);
    rootStyle.setProperty('--win-inset-right', `${ins.right || 0}px`);
    rootStyle.setProperty('--win-inset-bottom', `${ins.bottom || 0}px`);
    rootStyle.setProperty('--win-inset-left', `${ins.left || 0}px`);
    const useEl = document.getElementById('svg-win-max-use');
    if (useEl) useEl.setAttribute('href', isMax ? '#svg-win-restore' : '#svg-win-max');
    const maxBtn = document.getElementById('btn-win-max');
    if (maxBtn) maxBtn.title = isMax ? 'Thu vừa cửa sổ' : 'Phóng to';
  });

  // ==================== NAVIGATION HISTORY & 4-TAB NAVIGATION ====================
  const tabTitles = {
    home: 'Trang chủ',
    search: 'Tìm kiếm',
    library: 'Thư viện',
    profile: 'Hồ sơ'
  };

  const navHistory = [];
  let navCursor = -1;

  function captureNavSnapshot() {
    return {
      tab: state.activeTab,
      settingsOpen: state.settingsOpen,
      settingsSubtab: state.settingsSubtab,
      libraryBentoMode: state.libraryBentoMode,
      libraryFilter: state.libraryFilter,
      activePlaylistId: state.activePlaylistId
    };
  }

  function updateNavHistoryButtons() {
    const backBtn = document.getElementById('btn-nav-back');
    const fwdBtn = document.getElementById('btn-nav-forward');
    if (backBtn) backBtn.disabled = navCursor <= 0;
    if (fwdBtn) fwdBtn.disabled = navCursor >= navHistory.length - 1;
  }

  function pushNavHistory(snapshot) {
    const cur = navHistory[navCursor];
    if (cur &&
      cur.tab === snapshot.tab &&
      cur.settingsOpen === snapshot.settingsOpen &&
      cur.settingsSubtab === snapshot.settingsSubtab &&
      cur.libraryBentoMode === snapshot.libraryBentoMode &&
      cur.libraryFilter === snapshot.libraryFilter &&
      cur.activePlaylistId === snapshot.activePlaylistId) {
      return;
    }
    navHistory.splice(navCursor + 1);
    navHistory.push(snapshot);
    if (navHistory.length > 40) navHistory.shift();
    navCursor = navHistory.length - 1;
    updateNavHistoryButtons();
  }

  function applyNavigationState(snap, recordHistory = true) {
    state.activeTab = snap.tab || 'home';
    state.settingsOpen = !!snap.settingsOpen;
    if (snap.settingsSubtab) state.settingsSubtab = snap.settingsSubtab;
    if (snap.libraryBentoMode) state.libraryBentoMode = snap.libraryBentoMode;
    if (snap.libraryFilter) state.libraryFilter = snap.libraryFilter;
    state.activePlaylistId = snap.activePlaylistId || null;

    document.querySelectorAll('.tab-screen').forEach(el => {
      el.classList.toggle('active', el.id === `screen-${state.activeTab}`);
    });
    document.querySelectorAll('.nav-pill-item, .sidebar-nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
    });

    const headerRow = document.getElementById('apk-header-row');
    const headerMark = document.getElementById('apk-header-mark');
    const pageTitle = document.getElementById('apk-page-title');
    const viewport = document.getElementById('mochy-viewport');

    if (state.activeTab === 'profile') {
      headerRow.style.display = 'none';
      viewport.classList.add('profile-mode');
      document.getElementById('profile-main-view').style.display = state.settingsOpen ? 'none' : 'block';
      document.getElementById('profile-settings-view').style.display = state.settingsOpen ? 'block' : 'none';
      if (state.settingsOpen) activateSettingsSubtab(state.settingsSubtab);
    } else {
      headerRow.style.display = 'flex';
      viewport.classList.remove('profile-mode');
      pageTitle.textContent = tabTitles[state.activeTab] || 'Trang chủ';
      headerMark.style.display = state.activeTab === 'home' ? 'block' : 'none';
    }

    if (state.activeTab === 'library') {
      syncLibraryFilterPills();
      renderLibraryAll();
    }

    renderSidebarPlaylists();
    if (viewport) viewport.scrollTop = 0;
    if (recordHistory) pushNavHistory(captureNavSnapshot());
  }

  function switchTab(tabId, opts = {}) {
    applyNavigationState({
      tab: tabId,
      settingsOpen: opts.settingsOpen || false,
      settingsSubtab: opts.settingsSubtab || state.settingsSubtab,
      libraryBentoMode: opts.libraryBentoMode || state.libraryBentoMode,
      libraryFilter: opts.libraryFilter || state.libraryFilter,
      activePlaylistId: opts.activePlaylistId !== undefined ? opts.activePlaylistId : state.activePlaylistId
    }, true);
  }

  function navigateBack() {
    if (navCursor <= 0) return;
    navCursor -= 1;
    applyNavigationState(navHistory[navCursor], false);
    updateNavHistoryButtons();
  }

  function navigateForward() {
    if (navCursor >= navHistory.length - 1) return;
    navCursor += 1;
    applyNavigationState(navHistory[navCursor], false);
    updateNavHistoryButtons();
  }

  document.getElementById('btn-nav-back')?.addEventListener('click', navigateBack);
  document.getElementById('btn-nav-forward')?.addEventListener('click', navigateForward);

  document.querySelectorAll('.nav-pill-item, .sidebar-nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.tab, { settingsOpen: false });
    });
  });

  function jumpToSearchAndFocus() {
    document.getElementById('mochy-player-sheet').style.display = 'none';
    switchTab('search');
    const inp = document.getElementById('search-input');
    setTimeout(() => {
      inp?.focus();
      inp?.select();
    }, 30);
  }

  document.getElementById('btn-titlebar-search')?.addEventListener('click', jumpToSearchAndFocus);
  document.getElementById('btn-header-avatar')?.addEventListener('click', () => switchTab('profile', { settingsOpen: false }));
  document.getElementById('btn-sidebar-profile')?.addEventListener('click', () => switchTab('profile', { settingsOpen: false }));

  // ==================== DESKTOP LAYOUT, SIDEBAR & DOCKED PANEL ====================
  function applyDesktopLayout() {
    document.body.classList.toggle('desktop-layout', state.layoutMode === 'desktop');
    document.body.classList.toggle('floating-layout', state.layoutMode === 'floating');
    document.body.classList.toggle('sidebar-collapsed', !!state.sidebarCollapsed);

    document.querySelectorAll('#layout-mode-segmented .apk-seg-pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.layout === state.layoutMode);
    });
  }

  function setSidePanelMode(mode) {
    state.sidePanelMode = mode;
    saveDesktopPrefs();

    const panel = document.getElementById('desktop-side-panel');
    const btnLyrics = document.getElementById('btn-bar-lyrics');
    const btnQueue = document.getElementById('btn-bar-queue');
    const tabLyrics = document.getElementById('side-tab-lyrics');
    const tabQueue = document.getElementById('side-tab-queue');
    const lyrTools = document.getElementById('side-lyrics-tools');
    const qTools = document.getElementById('side-queue-tools');
    const lyrBox = document.getElementById('side-lyrics-box');
    const qBox = document.getElementById('side-queue-box');

    if (!mode) {
      if (panel) panel.style.display = 'none';
      btnLyrics?.classList.remove('active');
      btnQueue?.classList.remove('active');
      return;
    }

    if (panel) panel.style.display = 'flex';
    const isLyrics = mode === 'lyrics';
    btnLyrics?.classList.toggle('active', isLyrics);
    btnQueue?.classList.toggle('active', !isLyrics);
    tabLyrics?.classList.toggle('active', isLyrics);
    tabQueue?.classList.toggle('active', !isLyrics);
    if (lyrTools) lyrTools.style.display = isLyrics ? 'flex' : 'none';
    if (qTools) qTools.style.display = isLyrics ? 'none' : 'flex';
    if (lyrBox) lyrBox.style.display = isLyrics ? 'flex' : 'none';
    if (qBox) qBox.style.display = isLyrics ? 'none' : 'flex';

    if (isLyrics) {
      renderLyricsLines();
      syncActiveLyric(state.currentTime);
    } else {
      renderQueueList();
    }
  }

  document.getElementById('btn-toggle-sidebar')?.addEventListener('click', () => {
    state.sidebarCollapsed = !state.sidebarCollapsed;
    saveDesktopPrefs();
    applyDesktopLayout();
  });

  document.getElementById('btn-bar-lyrics')?.addEventListener('click', () => {
    setSidePanelMode(state.sidePanelMode === 'lyrics' ? null : 'lyrics');
  });
  document.getElementById('btn-bar-queue')?.addEventListener('click', () => {
    setSidePanelMode(state.sidePanelMode === 'queue' ? null : 'queue');
  });
  document.getElementById('side-tab-lyrics')?.addEventListener('click', () => setSidePanelMode('lyrics'));
  document.getElementById('side-tab-queue')?.addEventListener('click', () => setSidePanelMode('queue'));
  document.getElementById('btn-close-side-panel')?.addEventListener('click', () => setSidePanelMode(null));

  document.getElementById('btn-side-queue-clear')?.addEventListener('click', () => {
    if (!state.queue.length) return;
    if (state.currentTrack) {
      state.queue = [state.currentTrack];
      state.currentIndex = 0;
    } else {
      state.queue = [];
      state.currentIndex = -1;
    }
    savePlaybackSession();
    renderQueueList();
    showToast('Đã xóa các bài chờ tiếp theo');
  });

  // Sidebar quick items
  document.getElementById('btn-sidebar-liked')?.addEventListener('click', () => {
    switchTab('library', { libraryBentoMode: 'liked', libraryFilter: 'all', activePlaylistId: null });
  });
  document.getElementById('btn-sidebar-recent')?.addEventListener('click', () => {
    switchTab('library', { libraryBentoMode: 'recent', libraryFilter: 'all', activePlaylistId: null });
  });
  document.getElementById('btn-sidebar-local')?.addEventListener('click', () => {
    switchTab('library', { libraryBentoMode: 'songs', libraryFilter: 'local', activePlaylistId: null });
  });

  function renderSidebarQuickCounts() {
    const l = document.getElementById('sidebar-count-liked');
    const r = document.getElementById('sidebar-count-recent');
    const lc = document.getElementById('sidebar-count-local');
    if (l) l.textContent = state.likedTracks.length;
    if (r) r.textContent = state.recentTracks.length;
    if (lc) lc.textContent = state.localTracks.length;
  }

  function renderSidebarPlaylists() {
    const listEl = document.getElementById('sidebar-playlists-list');
    if (!listEl) return;
    listEl.innerHTML = '';
    if (!state.playlists.length) {
      listEl.innerHTML = '<div class="sidebar-empty-note">Chưa có danh sách phát nào</div>';
      return;
    }
    state.playlists.forEach(pl => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isAct = state.activeTab === 'library' && state.activePlaylistId === pl.id;
      btn.className = `sidebar-playlist-row ${isAct ? 'active' : ''}`;
      btn.title = `${pl.name} (${(pl.tracks || []).length} bài)`;
      const thumb = pl.thumbnailUrl || (pl.tracks?.[0]?.thumbnail) || 'assets/icons/mochy_play_dark.png';
      btn.innerHTML = `
        <img class="sidebar-pl-thumb" src="${escapeHtml(thumb)}" alt="" />
        <span class="sidebar-nav-label">${escapeHtml(pl.name)}</span>
        <span class="sidebar-count-pill">${(pl.tracks || []).length}</span>
      `;
      btn.addEventListener('click', () => {
        switchTab('library', { libraryBentoMode: 'playlists', libraryFilter: 'all', activePlaylistId: pl.id });
      });
      listEl.appendChild(btn);
    });
  }

  // ==================== RIGHT-CLICK CONTEXT MENU & QUEUE OPS ====================
  function hideContextMenu() {
    const m = document.getElementById('mochy-context-menu');
    if (m) m.style.display = 'none';
  }

  function openTrackContextMenu(track, clientX, clientY) {
    if (!track) return;
    state.contextTargetTrack = track;
    const menu = document.getElementById('mochy-context-menu');
    if (!menu) return;
    const likeLbl = document.getElementById('ctx-like-label');
    if (likeLbl) likeLbl.textContent = isLiked(track.id) ? 'Xóa khỏi yêu thích' : 'Thêm vào yêu thích';
    menu.style.display = 'block';
    const rect = menu.getBoundingClientRect();
    const x = Math.max(8, Math.min(clientX, window.innerWidth - rect.width - 8));
    const y = Math.max(44, Math.min(clientY, window.innerHeight - rect.height - 8));
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;
  }

  function playTrackNextInQueue(track) {
    if (!track) return;
    if (!state.queue.length || !state.currentTrack) {
      playTrackFromList(track, [track]);
      return;
    }
    const existingAfter = state.queue.findIndex((t, i) => i > state.currentIndex && t.id === track.id);
    if (existingAfter !== -1) state.queue.splice(existingAfter, 1);
    const insertIdx = Math.max(0, state.currentIndex + 1);
    state.queue.splice(insertIdx, 0, track);
    savePlaybackSession();
    renderQueueList();
    showToast(`Sẽ phát tiếp theo: ${track.title}`);
  }

  function addTrackToQueueEnd(track) {
    if (!track) return;
    if (!state.queue.length) {
      playTrackFromList(track, [track]);
      return;
    }
    state.queue.push(track);
    savePlaybackSession();
    renderQueueList();
    showToast(`Đã thêm "${track.title}" vào hàng đợi`);
  }

  document.addEventListener('click', (e) => {
    const menu = document.getElementById('mochy-context-menu');
    if (menu && menu.style.display !== 'none' && !e.target.closest('#mochy-context-menu')) {
      hideContextMenu();
    }
  });

  document.getElementById('ctx-play')?.addEventListener('click', () => {
    const t = state.contextTargetTrack;
    hideContextMenu();
    if (t) playTrackFromList(t, state.queue.some(x => x.id === t.id) ? state.queue : [t]);
  });
  document.getElementById('ctx-play-next')?.addEventListener('click', () => {
    const t = state.contextTargetTrack;
    hideContextMenu();
    playTrackNextInQueue(t);
  });
  document.getElementById('ctx-add-queue')?.addEventListener('click', () => {
    const t = state.contextTargetTrack;
    hideContextMenu();
    addTrackToQueueEnd(t);
  });
  document.getElementById('ctx-like')?.addEventListener('click', () => {
    const t = state.contextTargetTrack;
    hideContextMenu();
    if (t) toggleLikeTrack(t);
  });
  document.getElementById('ctx-add-playlist')?.addEventListener('click', () => {
    const t = state.contextTargetTrack;
    hideContextMenu();
    if (t) openPickPlaylistSheet(t);
  });
  document.getElementById('ctx-copy-link')?.addEventListener('click', () => {
    const t = state.contextTargetTrack;
    hideContextMenu();
    if (t) {
      navigator.clipboard.writeText(getTrackUrl(t));
      showToast('Đã sao chép liên kết bài hát');
    }
  });
  document.getElementById('ctx-share')?.addEventListener('click', () => {
    const t = state.contextTargetTrack;
    hideContextMenu();
    if (t) openPlayerMenuSheet(t);
  });

  // ==================== RENDER SONG ROWS & CARDS ====================
  function createQuickPickRow(track, listContext) {
    const row = document.createElement('div');
    row.className = 'quick-pick-row';
    const thumb = track.thumbnail || 'assets/icons/mochy_play_dark.png';
    row.innerHTML = `
      <div class="quick-pick-left">
        <img class="quick-pick-thumb" src="${escapeHtml(thumb)}" alt="" loading="lazy" />
        <div class="quick-pick-meta">
          <div class="quick-pick-title">${escapeHtml(track.title)}</div>
          <div class="quick-pick-artist">${escapeHtml(track.artist || 'Nghệ sĩ')}</div>
        </div>
      </div>
      <button type="button" class="row-more-btn" title="Tùy chọn &amp; Chia sẻ bài hát (⋯)">
        <svg viewBox="0 0 24 24"><use href="#svg-more-horiz"></use></svg>
      </button>
    `;
    row.addEventListener('click', (e) => {
      if (e.target.closest('.row-more-btn')) {
        e.stopPropagation();
        openPlayerMenuSheet(track);
        return;
      }
      playTrackFromList(track, listContext);
    });
    row.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openTrackContextMenu(track, e.clientX, e.clientY);
    });
    return row;
  }

  function createMediaCard(track, listContext) {
    const card = document.createElement('div');
    card.className = 'mochy-media-card';
    const thumb = track.thumbnail || 'assets/icons/mochy_play_dark.png';
    card.innerHTML = `
      <div class="media-card-art-wrap">
        <img src="${escapeHtml(thumb)}" alt="" loading="lazy" />
        <div class="media-card-play-badge">
          <svg viewBox="0 0 24 24"><use href="#svg-play"></use></svg>
        </div>
      </div>
      <div class="media-card-bottom">
        <div style="min-width:0;flex:1;">
          <div class="media-card-title">${escapeHtml(track.title)}</div>
          <div class="media-card-sub">${escapeHtml(track.artist || 'Nghệ sĩ')}</div>
        </div>
        <button type="button" class="row-more-btn" title="Tùy chọn &amp; Chia sẻ bài hát (⋯)">
          <svg viewBox="0 0 24 24"><use href="#svg-more-horiz"></use></svg>
        </button>
      </div>
    `;
    card.addEventListener('click', (e) => {
      if (e.target.closest('.row-more-btn')) {
        e.stopPropagation();
        openPlayerMenuSheet(track);
        return;
      }
      playTrackFromList(track, listContext);
    });
    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openTrackContextMenu(track, e.clientX, e.clientY);
    });
    return card;
  }

  function createTrackListRow(track, listContext, opts = {}) {
    const row = document.createElement('div');
    row.className = 'apk-track-row';
    const thumb = track.thumbnail || 'assets/icons/mochy_play_dark.png';
    const liked = isLiked(track.id);
    const removeBtnHtml = opts.onRemoveFromPlaylist
      ? `<button type="button" class="row-more-btn btn-row-remove" title="Xóa khỏi danh sách phát">✕</button>`
      : '';
    row.innerHTML = `
      <div class="track-row-left">
        <img class="track-row-thumb" src="${escapeHtml(thumb)}" alt="" loading="lazy" />
        <div class="track-row-meta">
          <div class="track-row-title">${escapeHtml(track.title)}</div>
          <div class="track-row-artist">${escapeHtml(track.artist || 'Nghệ sĩ')}</div>
        </div>
      </div>
      <div class="track-row-right">
        <span class="track-row-dur">${escapeHtml(track.durationText || '')}</span>
        <button type="button" class="row-more-btn btn-row-like" title="Yêu thích">
          <svg viewBox="0 0 24 24"><use href="${liked ? '#svg-heart-filled' : '#svg-heart-outline'}"></use></svg>
        </button>
        ${removeBtnHtml}
        <button type="button" class="row-more-btn btn-row-more" title="Menu &amp; Chia sẻ bài hát (⋯)">
          <svg viewBox="0 0 24 24"><use href="#svg-more-horiz"></use></svg>
        </button>
      </div>
    `;
    row.addEventListener('click', (e) => {
      if (e.target.closest('.btn-row-like')) {
        e.stopPropagation();
        toggleLikeTrack(track);
        renderLibraryAll();
        const useEl = row.querySelector('.btn-row-like use');
        if (useEl) useEl.setAttribute('href', isLiked(track.id) ? '#svg-heart-filled' : '#svg-heart-outline');
        return;
      }
      if (e.target.closest('.btn-row-remove') && opts.onRemoveFromPlaylist) {
        e.stopPropagation();
        opts.onRemoveFromPlaylist();
        return;
      }
      if (e.target.closest('.btn-row-more')) {
        e.stopPropagation();
        openPlayerMenuSheet(track);
        return;
      }
      playTrackFromList(track, listContext);
    });
    row.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openTrackContextMenu(track, e.clientX, e.clientY);
    });
    return row;
  }

  // ==================== HOME TAB DATA ====================
  async function loadHomeGenre(genre) {
    const quickBox = document.getElementById('home-quick-picks');
    const trendBox = document.getElementById('home-trending-grid');
    quickBox.innerHTML = '<div class="version-card-sub" style="padding:12px 4px;">Đang tải bài hát...</div>';
    trendBox.innerHTML = '';

    const list = await api.getTrendingMusic(genre);
    if (!Array.isArray(list) || !list.length) {
      quickBox.innerHTML = '<div class="version-card-sub">Không thể tải danh sách nhạc. Kiểm tra mạng rồi thử lại.</div>';
      return;
    }

    if (state.libraryTracks.length === 0) {
      state.libraryTracks = list.slice(0, 4);
      storage.set('mochy_library_v2', state.libraryTracks);
      renderLibraryAll();
    }

    quickBox.innerHTML = '';
    list.slice(0, 6).forEach(track => {
      quickBox.appendChild(createQuickPickRow(track, list));
    });

    trendBox.innerHTML = '';
    list.slice(6, 18).forEach(track => {
      trendBox.appendChild(createMediaCard(track, list));
    });

    document.getElementById('btn-play-all-home').onclick = () => {
      if (list.length) playTrackFromList(list[0], list);
    };
  }

  function renderRecentSection() {
    const head = document.getElementById('home-recent-head');
    const grid = document.getElementById('home-recent-grid');
    if (!state.recentTracks.length) {
      head.style.display = 'none';
      grid.innerHTML = '';
      return;
    }
    head.style.display = 'flex';
    grid.innerHTML = '';
    state.recentTracks.slice(0, 6).forEach(t => {
      grid.appendChild(createQuickPickRow(t, state.recentTracks));
    });
  }

  document.querySelectorAll('#home-genre-bar .apk-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#home-genre-bar .apk-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      loadHomeGenre(btn.dataset.genre);
    });
  });

  // ==================== SEARCH TAB ====================
  function renderMoodGrid() {
    const grid = document.getElementById('mood-bento-grid');
    if (!grid) return;
    grid.innerHTML = '';
    MOOD_CATEGORIES.forEach(m => {
      const tile = document.createElement('div');
      tile.className = 'mood-tile';
      tile.style.background = m.bg;
      tile.innerHTML = `
        <div class="mood-tile-title">${escapeHtml(m.title)}</div>
        <div class="mood-tile-covers">
          <img class="back" src="${escapeHtml(m.c1)}" alt="" loading="lazy" />
          <img class="front" src="${escapeHtml(m.c2)}" alt="" loading="lazy" />
        </div>
      `;
      tile.addEventListener('click', () => {
        const input = document.getElementById('search-input');
        input.value = m.title;
        runSearch(m.query, m.title);
      });
      grid.appendChild(tile);
    });
  }

  function applySearchFilterAndRender(displayQuery) {
    const resList = document.getElementById('search-results-list');
    const resTitle = document.getElementById('search-results-title');
    let items = [...state.searchResultsRaw];

    if (state.searchFilter === 'videos') {
      const vids = items.filter(t => t.isVideo === true || /mv|official\s*(?:music\s*)?video|visualizer|live/i.test(t.title || ''));
      if (vids.length) items = vids;
    } else if (state.searchFilter === 'artists' && displayQuery) {
      const qLower = displayQuery.toLowerCase();
      const matched = items.filter(t => (t.artist || '').toLowerCase().includes(qLower));
      if (matched.length) items = matched;
    } else if (state.searchFilter === 'songs') {
      const songsOnly = items.filter(t => {
        if (t.isVideo === false) return true;
        const len = String(t.durationText || '');
        return len.split(':').length <= 2 && !/mv|official\s*(?:music\s*)?video/i.test(t.title || '');
      });
      if (songsOnly.length) items = songsOnly;
    }

    resTitle.textContent = `Kết quả cho "${displayQuery}" (${items.length})`;
    resList.innerHTML = '';
    if (!items.length) {
      resList.innerHTML = '<div class="version-card-sub" style="padding:14px 4px;">Không tìm thấy bài hát phù hợp.</div>';
      return;
    }
    items.forEach(t => resList.appendChild(createTrackListRow(t, items)));
  }

  async function runSearch(query, displayLabel) {
    const q = (query || '').trim();
    const resSec = document.getElementById('search-results-section');
    const resList = document.getElementById('search-results-list');
    const resTitle = document.getElementById('search-results-title');
    const clearBtn = document.getElementById('btn-search-clear');

    if (!q) {
      resSec.style.display = 'none';
      clearBtn.style.display = 'none';
      state.searchResultsRaw = [];
      return;
    }
    clearBtn.style.display = 'inline-block';
    resSec.style.display = 'block';
    resTitle.textContent = `Đang tìm "${displayLabel || q}"...`;
    resList.innerHTML = '';

    const items = await api.searchMusic(q);
    state.searchResultsRaw = Array.isArray(items) ? items : [];
    applySearchFilterAndRender(displayLabel || q);
  }

  document.querySelectorAll('#search-filter-bar .apk-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#search-filter-bar .apk-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.searchFilter = btn.dataset.filter || 'all';
      const val = document.getElementById('search-input')?.value?.trim();
      if (val && state.searchResultsRaw.length) {
        applySearchFilterAndRender(val);
      }
    });
  });

  const searchInput = document.getElementById('search-input');
  let searchDebounce = null;
  searchInput?.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    const val = searchInput.value;
    if (!val.trim()) {
      document.getElementById('search-results-section').style.display = 'none';
      document.getElementById('btn-search-clear').style.display = 'none';
      return;
    }
    searchDebounce = setTimeout(() => runSearch(val), 420);
  });
  searchInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      clearTimeout(searchDebounce);
      runSearch(searchInput.value);
    }
  });
  document.getElementById('btn-search-clear')?.addEventListener('click', () => {
    searchInput.value = '';
    state.searchResultsRaw = [];
    document.getElementById('search-results-section').style.display = 'none';
    document.getElementById('btn-search-clear').style.display = 'none';
  });

  // ==================== PLAYLISTS & LIBRARY TAB ====================
  function persistPlaylists() {
    storage.set('mochy_playlists_v2', state.playlists);
    renderSidebarPlaylists();
    renderLibraryAll();
  }

  function addTrackToPlaylist(playlistId, track) {
    const pl = state.playlists.find(p => p.id === playlistId);
    if (!pl || !track) return;
    pl.tracks = Array.isArray(pl.tracks) ? pl.tracks : [];
    if (pl.tracks.some(t => t.id === track.id)) {
      showToast(`"${track.title}" đã có trong "${pl.name}"`);
      return;
    }
    pl.tracks.push(track);
    if (!pl.thumbnailUrl && track.thumbnail) pl.thumbnailUrl = track.thumbnail;
    persistPlaylists();
    showToast(`Đã thêm vào danh sách phát "${pl.name}"`);
  }

  async function promptCreatePlaylist(initialTrack = null) {
    const res = await openMochyInputDialog({
      eyebrow: 'DANH SÁCH PHÁT MỚI',
      title: 'Tạo danh sách phát',
      desc: 'Đặt tên cho danh sách phát mới của bạn trên Mochy Music.',
      defaultValue: `Danh sách phát #${state.playlists.length + 1}`,
      placeholder: 'Nhập tên danh sách phát...',
      confirmText: 'Tạo danh sách'
    });
    if (!res || res.action !== 'confirm') return null;
    const name = res.value.trim();
    if (!name) return null;
    const newPl = {
      id: `pl_${Date.now()}`,
      name: name.slice(0, 120),
      tracks: initialTrack ? [initialTrack] : [],
      thumbnailUrl: initialTrack?.thumbnail || '',
      imported: false
    };
    state.playlists.push(newPl);
    persistPlaylists();
    showToast(`Đã tạo danh sách phát "${newPl.name}"`);
    return newPl;
  }

  function importParsedPlaylistObject(parsedPl) {
    if (!parsedPl || !Array.isArray(parsedPl.tracks) || !parsedPl.tracks.length) return;
    const tracks = parsedPl.tracks.map(t => ({ ...t, imported: true }));
    const newPl = {
      id: `pl_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      name: parsedPl.name || `Playlist nhập #${state.playlists.length + 1}`,
      description: parsedPl.description || '',
      thumbnailUrl: parsedPl.thumbnailUrl || tracks[0]?.thumbnail || '',
      tracks,
      imported: true
    };
    state.playlists.push(newPl);
    tracks.forEach(t => {
      if (!state.libraryTracks.some(x => x.id === t.id)) state.libraryTracks.unshift(t);
    });
    storage.set('mochy_library_v2', state.libraryTracks.slice(0, 200));
    state.activePlaylistId = newPl.id;
    state.libraryBentoMode = 'playlists';
    persistPlaylists();
    renderSidebarQuickCounts();
    showToast(`Đã nhập "${newPl.name}" (${tracks.length} bài hát)`);
  }

  async function handleImportPlaylistCodeFlow() {
    const res = await openMochyInputDialog({
      eyebrow: 'NHẬP PLAYLIST TỪ ĐIỆN THOẠI / BẠN BÈ',
      title: 'Dán mã chia sẻ mochypl1:',
      desc: 'Tương thích 100% với mã mochypl1: hoặc tệp .mochypl tạo từ Mochy Music trên Android.',
      placeholder: 'Dán chuỗi mochypl1:... tại đây',
      confirmText: 'Nhập Playlist',
      showPickFileBtn: true
    });
    if (!res) return;
    if (res.action === 'pickfile') {
      await handleImportPlaylistFileFlow();
      return;
    }
    const raw = (res.value || '').trim();
    if (!raw) return;
    const decoded = await api.decodePlaylistCode(raw);
    if (!decoded || !decoded.ok) {
      showToast(decoded?.message || 'Mã chia sẻ không hợp lệ');
      return;
    }
    importParsedPlaylistObject(decoded.playlist);
    switchTab('library', { libraryBentoMode: 'playlists', activePlaylistId: state.activePlaylistId });
  }

  async function handleImportPlaylistFileFlow(directPath) {
    const res = await api.importPlaylistFile(directPath || null);
    if (!res || res.canceled) return;
    if (!res.ok) {
      showToast(res.message || 'Không thể đọc tệp .mochypl');
      return;
    }
    importParsedPlaylistObject(res.playlist);
    switchTab('library', { libraryBentoMode: 'playlists', activePlaylistId: state.activePlaylistId });
  }

  function openPickPlaylistSheet(track) {
    if (!track) return;
    state.pickPlaylistTargetTrack = track;
    document.getElementById('pick-playlist-track-name').textContent = `${track.title} — ${track.artist || 'Nghệ sĩ'}`;
    const list = document.getElementById('pick-playlist-list');
    list.innerHTML = '';
    if (!state.playlists.length) {
      list.innerHTML = '<div class="lyrics-placeholder" style="padding:18px 0;">Bạn chưa có danh sách phát nào. Nhấn "+ Tạo danh sách phát mới" bên dưới.</div>';
    } else {
      state.playlists.forEach(pl => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'menu-row-card';
        btn.style.justifyContent = 'space-between';
        btn.innerHTML = `
          <span>${escapeHtml(pl.name)}</span>
          <span class="version-card-sub">${(pl.tracks || []).length} bài</span>
        `;
        btn.addEventListener('click', () => {
          document.getElementById('sheet-pick-playlist').style.display = 'none';
          addTrackToPlaylist(pl.id, track);
        });
        list.appendChild(btn);
      });
    }
    document.getElementById('sheet-pick-playlist').style.display = 'flex';
  }

  document.getElementById('btn-close-pick-playlist')?.addEventListener('click', () => {
    document.getElementById('sheet-pick-playlist').style.display = 'none';
  });
  document.getElementById('btn-pick-playlist-new')?.addEventListener('click', async () => {
    const track = state.pickPlaylistTargetTrack;
    document.getElementById('sheet-pick-playlist').style.display = 'none';
    await promptCreatePlaylist(track);
  });

  function renderFanCovers(containerId, tracks) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const covers = tracks.map(t => t.thumbnail).filter(Boolean).slice(0, 2);
    el.innerHTML = covers.map(src => `<img src="${escapeHtml(src)}" alt="" />`).join('');
  }

  function syncLibraryFilterPills() {
    document.querySelectorAll('#library-filter-bar .apk-seg-pill').forEach(b => {
      b.classList.toggle('active', b.dataset.libfilter === state.libraryFilter);
    });
    document.querySelectorAll('[data-bento]').forEach(c => {
      c.classList.toggle('selected', c.dataset.bento === state.libraryBentoMode);
    });
  }

  function renderLibraryAll() {
    const allSongs = [...state.localTracks, ...state.libraryTracks];
    const uniqueMap = new Map();
    allSongs.forEach(t => { if (t && t.id && !uniqueMap.has(t.id)) uniqueMap.set(t.id, t); });
    const mergedSongs = Array.from(uniqueMap.values());

    const uniqueArtists = [];
    const seenArtist = new Set();
    mergedSongs.forEach(t => {
      const a = (t.artist || 'Nghệ sĩ').trim();
      if (!seenArtist.has(a)) {
        seenArtist.add(a);
        uniqueArtists.push({ name: a, thumb: t.thumbnail || 'assets/icons/ic_launcher_anime.webp' });
      }
    });

    document.getElementById('bento-count-songs').textContent = mergedSongs.length;
    document.getElementById('bento-count-playlists').textContent = state.playlists.length;
    document.getElementById('bento-count-albums').textContent = Math.max(0, Math.floor(mergedSongs.length / 3));
    document.getElementById('bento-count-artists').textContent = uniqueArtists.length;
    document.getElementById('bento-count-recent').textContent = state.recentTracks.length || mergedSongs.length;
    document.getElementById('bento-count-liked').textContent = state.likedTracks.length;

    const firstPlTracks = state.playlists.flatMap(p => p.tracks || []);
    renderFanCovers('bento-fan-songs', mergedSongs);
    renderFanCovers('bento-fan-playlists', firstPlTracks);
    renderFanCovers('bento-fan-recent', state.recentTracks.length ? state.recentTracks : mergedSongs);
    renderFanCovers('bento-fan-liked', state.likedTracks);

    const artistAvatarsEl = document.getElementById('bento-avatars-artists');
    if (artistAvatarsEl) {
      artistAvatarsEl.innerHTML = uniqueArtists
        .slice(0, 2)
        .map(a => `<img src="${escapeHtml(a.thumb)}" alt="${escapeHtml(a.name)}" />`)
        .join('');
    }

    renderSidebarQuickCounts();
    renderPlaylistsShelf();
    renderLibraryTracksList(mergedSongs);
  }

  function renderPlaylistsShelf() {
    const sec = document.getElementById('library-playlists-section');
    const grid = document.getElementById('library-playlists-grid');
    if (!sec || !grid) return;

    if (!state.playlists.length || state.activePlaylistId) {
      sec.style.display = 'none';
      grid.innerHTML = '';
      return;
    }

    const showShelf = state.libraryBentoMode === 'playlists' || state.libraryFilter === 'imported' || state.playlists.length > 0;
    sec.style.display = showShelf ? 'block' : 'none';
    grid.innerHTML = '';

    state.playlists.forEach(pl => {
      const card = document.createElement('div');
      card.className = 'mochy-media-card';
      const thumb = pl.thumbnailUrl || pl.tracks?.[0]?.thumbnail || 'assets/icons/mochy_play_dark.png';
      const cnt = (pl.tracks || []).length;
      card.innerHTML = `
        <div class="media-card-art-wrap" style="aspect-ratio:1/1;">
          <img src="${escapeHtml(thumb)}" alt="" loading="lazy" />
          <div class="media-card-play-badge">
            <svg viewBox="0 0 24 24"><use href="#svg-play"></use></svg>
          </div>
        </div>
        <div class="media-card-bottom">
          <div style="min-width:0;flex:1;">
            <div class="media-card-title">${escapeHtml(pl.name)}</div>
            <div class="media-card-sub">${cnt} bài hát${pl.imported ? ' • Đã nhập' : ''}</div>
          </div>
        </div>
      `;
      card.addEventListener('click', (e) => {
        if (e.target.closest('.media-card-play-badge') && pl.tracks?.length) {
          e.stopPropagation();
          playTrackFromList(pl.tracks[0], pl.tracks);
          return;
        }
        state.activePlaylistId = pl.id;
        state.libraryBentoMode = 'playlists';
        pushNavHistory(captureNavSnapshot());
        renderLibraryAll();
        renderSidebarPlaylists();
      });
      grid.appendChild(card);
    });
  }

  function renderLibraryTracksList(mergedSongs) {
    const listEl = document.getElementById('library-tracks-list');
    const headingEl = document.getElementById('library-tracks-heading');
    const activeBar = document.getElementById('active-playlist-bar');
    const query = (document.getElementById('library-search-input')?.value || '').trim().toLowerCase();

    const selectedPl = state.activePlaylistId ? state.playlists.find(p => p.id === state.activePlaylistId) : null;
    if (state.activePlaylistId && !selectedPl) state.activePlaylistId = null;

    let sourceList = mergedSongs;
    let currentPlaylistForRemove = null;

    if (selectedPl) {
      activeBar.style.display = 'flex';
      document.getElementById('active-playlist-title').textContent = `${selectedPl.name} (${(selectedPl.tracks || []).length})`;
      sourceList = Array.isArray(selectedPl.tracks) ? selectedPl.tracks : [];
      headingEl.textContent = `Bài hát trong "${selectedPl.name}" (${sourceList.length})`;
      currentPlaylistForRemove = selectedPl;
    } else {
      activeBar.style.display = 'none';
      if (state.libraryFilter === 'local') {
        sourceList = state.localTracks;
        headingEl.textContent = `Nhạc trên máy (${sourceList.length})`;
      } else if (state.libraryFilter === 'cached') {
        sourceList = state.libraryTracks.filter(t => t && t.source !== 'local');
        headingEl.textContent = `Đã lưu đệm từ nguồn trực tuyến (${sourceList.length})`;
      } else if (state.libraryFilter === 'imported') {
        const importedMap = new Map();
        state.playlists.filter(p => p.imported).forEach(p => {
          (p.tracks || []).forEach(t => { if (t?.id && !importedMap.has(t.id)) importedMap.set(t.id, t); });
        });
        state.libraryTracks.filter(t => t?.imported).forEach(t => {
          if (t?.id && !importedMap.has(t.id)) importedMap.set(t.id, t);
        });
        sourceList = Array.from(importedMap.values());
        headingEl.textContent = `Bài hát đã nhập từ mã / tệp (${sourceList.length})`;
      } else if (state.libraryBentoMode === 'liked') {
        sourceList = state.likedTracks;
        headingEl.textContent = `Bài hát yêu thích (${sourceList.length})`;
      } else if (state.libraryBentoMode === 'recent') {
        sourceList = state.recentTracks.length ? state.recentTracks : mergedSongs;
        headingEl.textContent = `Mới thêm gần đây (${sourceList.length})`;
      } else {
        headingEl.textContent = `Bài hát trong thư viện (${sourceList.length})`;
      }
    }

    if (query) {
      sourceList = sourceList.filter(t =>
        (t.title || '').toLowerCase().includes(query) ||
        (t.artist || '').toLowerCase().includes(query)
      );
    }

    listEl.innerHTML = '';
    if (!sourceList.length) {
      listEl.innerHTML = '<div class="version-card-sub" style="padding:16px 4px;">Chưa có bài hát nào trong mục này. Nhấn "+ Thêm nhạc trong máy", kéo thả tệp nhạc vào cửa sổ hoặc nhập mã mochypl1:.</div>';
      return;
    }

    sourceList.forEach(t => {
      const row = createTrackListRow(t, sourceList, currentPlaylistForRemove ? {
        onRemoveFromPlaylist: () => {
          currentPlaylistForRemove.tracks = (currentPlaylistForRemove.tracks || []).filter(x => x.id !== t.id);
          persistPlaylists();
          showToast(`Đã xóa "${t.title}" khỏi "${currentPlaylistForRemove.name}"`);
        }
      } : {});
      listEl.appendChild(row);
    });
  }

  // Selected Playlist Action Buttons
  document.getElementById('btn-pl-play-all')?.addEventListener('click', () => {
    const pl = state.playlists.find(p => p.id === state.activePlaylistId);
    if (pl && pl.tracks?.length) {
      playTrackFromList(pl.tracks[0], pl.tracks);
    } else {
      showToast('Danh sách phát này đang trống');
    }
  });
  document.getElementById('btn-pl-share-code')?.addEventListener('click', async () => {
    const pl = state.playlists.find(p => p.id === state.activePlaylistId);
    if (!pl) return;
    const res = await api.encodePlaylistCode(pl);
    if (!res || !res.ok) {
      showToast(res?.message || 'Không thể tạo mã chia sẻ');
      return;
    }
    navigator.clipboard.writeText(res.code);
    showToast(`Đã sao chép mã chia sẻ ${res.code.slice(0, 18)}... (tương thích Android)`);
  });
  document.getElementById('btn-pl-export-file')?.addEventListener('click', async () => {
    const pl = state.playlists.find(p => p.id === state.activePlaylistId);
    if (!pl) return;
    const res = await api.exportPlaylistFile(pl);
    if (res?.canceled) return;
    if (!res || !res.ok) {
      showToast(res?.message || 'Xuất tệp .mochypl thất bại');
      return;
    }
    showToast('Đã xuất tệp .mochypl thành công!');
  });
  document.getElementById('btn-pl-rename')?.addEventListener('click', async () => {
    const pl = state.playlists.find(p => p.id === state.activePlaylistId);
    if (!pl) return;
    const res = await openMochyInputDialog({
      eyebrow: 'ĐỔI TÊN DANH SÁCH PHÁT',
      title: 'Đổi tên danh sách phát',
      defaultValue: pl.name,
      confirmText: 'Lưu tên mới'
    });
    if (res?.action === 'confirm' && res.value.trim()) {
      pl.name = res.value.trim().slice(0, 120);
      persistPlaylists();
      showToast(`Đã đổi tên thành "${pl.name}"`);
    }
  });
  document.getElementById('btn-pl-delete')?.addEventListener('click', () => {
    const pl = state.playlists.find(p => p.id === state.activePlaylistId);
    if (!pl) return;
    state.playlists = state.playlists.filter(p => p.id !== pl.id);
    state.activePlaylistId = null;
    persistPlaylists();
    showToast(`Đã xóa danh sách phát "${pl.name}"`);
  });
  document.getElementById('btn-pl-back')?.addEventListener('click', () => {
    state.activePlaylistId = null;
    renderSidebarPlaylists();
    renderLibraryAll();
  });

  document.querySelectorAll('#library-filter-bar .apk-seg-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      state.libraryFilter = btn.dataset.libfilter || 'all';
      state.libraryBentoMode = 'songs';
      state.activePlaylistId = null;
      syncLibraryFilterPills();
      renderLibraryAll();
    });
  });

  document.querySelectorAll('[data-bento]').forEach(card => {
    card.addEventListener('click', () => {
      state.libraryBentoMode = card.dataset.bento;
      state.libraryFilter = 'all';
      if (card.dataset.bento !== 'playlists') state.activePlaylistId = null;
      syncLibraryFilterPills();
      renderLibraryAll();
      const targetEl = card.dataset.bento === 'playlists' && state.playlists.length && !state.activePlaylistId
        ? document.getElementById('library-playlists-section')
        : document.getElementById('library-tracks-panel');
      targetEl?.scrollIntoView({ behavior: 'smooth' });
    });
  });

  document.getElementById('library-search-input')?.addEventListener('input', () => renderLibraryAll());

  async function importLocalMusicFiles() {
    const picked = await api.pickLocalFiles();
    if (Array.isArray(picked) && picked.length) {
      picked.forEach(f => {
        if (!state.localTracks.some(x => x.id === f.id)) state.localTracks.unshift(f);
      });
      storage.set('mochy_local_v2', state.localTracks);
      state.libraryFilter = 'local';
      state.activePlaylistId = null;
      syncLibraryFilterPills();
      renderLibraryAll();
      showToast(`Đã nhập ${picked.length} bài hát từ máy tính`);
    }
  }

  document.getElementById('btn-library-import-card')?.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    importLocalMusicFiles();
  });
  document.getElementById('btn-pick-local-files')?.addEventListener('click', importLocalMusicFiles);
  document.getElementById('btn-library-import-code')?.addEventListener('click', (e) => {
    e.stopPropagation();
    handleImportPlaylistCodeFlow();
  });
  document.getElementById('btn-library-import-file')?.addEventListener('click', (e) => {
    e.stopPropagation();
    handleImportPlaylistFileFlow();
  });
  document.getElementById('btn-create-playlist')?.addEventListener('click', () => promptCreatePlaylist());
  document.getElementById('btn-sidebar-create-playlist')?.addEventListener('click', () => promptCreatePlaylist());
  document.getElementById('btn-sidebar-import-playlist')?.addEventListener('click', () => handleImportPlaylistCodeFlow());

  // ==================== PROFILE & 3D ID CARD ====================
  function renderProfileUI() {
    const p = state.profile;
    document.getElementById('profile-greeting-text').textContent = `Xin chào, ${p.username}!`;
    document.getElementById('profile-usr-tag').textContent = `PROFILE USR#${p.userId}`;
    document.getElementById('profile-card-username').textContent = p.username;
    document.getElementById('profile-card-joined').textContent = p.joined;
    document.getElementById('profile-strip-text').textContent = `${p.username}'s CARD  •  ${p.username}`;
    document.getElementById('profile-card-avatar').src = p.avatar;
    document.getElementById('header-avatar-img').src = p.avatar;
    document.getElementById('sidebar-avatar-img').src = p.avatar;
    document.getElementById('sidebar-profile-name').textContent = p.username;

    const hrs = Math.floor(state.listeningSeconds / 3600);
    const mins = Math.floor((state.listeningSeconds % 3600) / 60);
    document.getElementById('listen-hours').textContent = hrs;
    document.getElementById('listen-mins').textContent = mins;
  }

  const idCard = document.getElementById('profile-id-card');
  let cachedIdCardRect = null;
  let idCardRaf = 0;
  idCard?.addEventListener('mouseenter', () => {
    cachedIdCardRect = idCard.getBoundingClientRect();
  });
  idCard?.addEventListener('mousemove', (e) => {
    const cx = e.clientX;
    const cy = e.clientY;
    if (idCardRaf) return;
    idCardRaf = requestAnimationFrame(() => {
      idCardRaf = 0;
      const rect = cachedIdCardRect || idCard.getBoundingClientRect();
      cachedIdCardRect = rect;
      if (!rect || !rect.width || !rect.height) return;
      const x = (cx - rect.left) / rect.width - 0.5;
      const y = (cy - rect.top) / rect.height - 0.5;
      idCard.style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 14}deg)`;
    });
  });
  idCard?.addEventListener('mouseleave', () => {
    if (idCardRaf) {
      cancelAnimationFrame(idCardRaf);
      idCardRaf = 0;
    }
    cachedIdCardRect = null;
    idCard.style.transform = 'rotateY(0deg) rotateX(0deg)';
  });

  document.getElementById('btn-toggle-id-card')?.addEventListener('click', () => {
    const wrap = document.getElementById('profile-id-card-wrap');
    const chev = document.getElementById('profile-pull-chevron');
    const lbl = document.getElementById('profile-pull-label');
    const collapsed = wrap.classList.toggle('collapsed');
    chev.classList.toggle('rotated', !collapsed);
    if (lbl) lbl.textContent = collapsed ? 'mở thẻ ID!!' : 'thu gọn thẻ ID';
  });

  document.getElementById('btn-edit-username')?.addEventListener('click', async () => {
    const res = await openMochyInputDialog({
      eyebrow: 'THẺ ID MOCHY',
      title: 'Đổi tên hiển thị',
      desc: 'Tên sẽ xuất hiện trên Thẻ ID cá nhân và thanh bên của ứng dụng.',
      defaultValue: state.profile.username,
      confirmText: 'Lưu tên'
    });
    if (res?.action === 'confirm' && res.value.trim()) {
      state.profile.username = res.value.trim().slice(0, 40);
      storage.set('mochy_profile_v2', state.profile);
      renderProfileUI();
      showToast('Đã cập nhật tên hồ sơ');
    }
  });

  document.getElementById('btn-edit-tag')?.addEventListener('click', async () => {
    const res = await openMochyInputDialog({
      eyebrow: 'THẺ ID MOCHY',
      title: 'Đổi mã số USR',
      desc: 'Tùy chỉnh mã số hiển thị trên thẻ ID Mochy của bạn.',
      defaultValue: state.profile.userId,
      confirmText: 'Cập nhật mã'
    });
    if (res?.action === 'confirm' && res.value.trim()) {
      state.profile.userId = res.value.trim().slice(0, 24);
      storage.set('mochy_profile_v2', state.profile);
      renderProfileUI();
      showToast('Đã cập nhật mã thẻ ID');
    }
  });

  document.getElementById('btn-change-avatar')?.addEventListener('click', () => {
    const idx = PROFILE_AVATARS.indexOf(state.profile.avatar);
    const nextAvatar = PROFILE_AVATARS[(idx + 1) % PROFILE_AVATARS.length];
    state.profile.avatar = nextAvatar;
    storage.set('mochy_profile_v2', state.profile);
    renderProfileUI();
    showToast('Đã đổi ảnh đại diện Mochy');
  });

  document.getElementById('btn-view-stats')?.addEventListener('click', () => {
    const hrs = Math.floor(state.listeningSeconds / 3600);
    const mins = Math.floor((state.listeningSeconds % 3600) / 60);
    document.getElementById('stats-total-time').textContent = `${hrs}h ${mins}m`;
    document.getElementById('stats-liked-count').textContent = state.likedTracks.length;
    document.getElementById('stats-songs-count').textContent = state.libraryTracks.length + state.localTracks.length;
    document.getElementById('stats-playlists-count').textContent = state.playlists.length;

    const topBox = document.getElementById('stats-recent-top');
    topBox.innerHTML = '';
    if (!state.recentTracks.length) {
      topBox.innerHTML = '<div class="version-card-sub" style="padding:10px 4px;">Chưa có lịch sử phát bài hát nào.</div>';
    } else {
      state.recentTracks.slice(0, 5).forEach((t, idx) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'menu-row-card';
        item.innerHTML = `
          <span style="width:22px;color:var(--text-muted);font-weight:800;">#${idx + 1}</span>
          <div style="min-width:0;flex:1;">
            <div style="font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(t.title)}</div>
            <div style="font-size:12px;color:var(--text-sub);font-weight:500;">${escapeHtml(t.artist || 'Nghệ sĩ')}</div>
          </div>
        `;
        item.addEventListener('click', () => {
          document.getElementById('sheet-listening-stats').style.display = 'none';
          playTrackFromList(t, state.recentTracks);
        });
        topBox.appendChild(item);
      });
    }
    document.getElementById('sheet-listening-stats').style.display = 'flex';
  });
  document.getElementById('btn-close-stats-sheet')?.addEventListener('click', () => {
    document.getElementById('sheet-listening-stats').style.display = 'none';
  });

  document.getElementById('btn-open-about-sheet')?.addEventListener('click', () => {
    document.getElementById('sheet-about-app').style.display = 'flex';
  });
  document.getElementById('btn-open-modder-repo')?.addEventListener('click', () => {
    api.openExternal('https://github.com/buiduchuy2010qn-prog/Mochy-Music');
  });
  document.getElementById('btn-open-contributors')?.addEventListener('click', () => {
    document.getElementById('sheet-about-app').style.display = 'flex';
  });

  function activateSettingsSubtab(target) {
    state.settingsSubtab = target || 'customisation';
    document.querySelectorAll('#settings-subtab-bar .apk-seg-pill').forEach(b => {
      b.classList.toggle('active', b.dataset.subtab === state.settingsSubtab);
    });
    ['customisation', 'audiolab', 'windows', 'ota'].forEach(id => {
      const el = document.getElementById(`subpane-${id}`);
      if (el) el.style.display = id === state.settingsSubtab ? 'block' : 'none';
    });
  }

  document.getElementById('btn-open-settings-view')?.addEventListener('click', () => {
    switchTab('profile', { settingsOpen: true });
  });
  document.getElementById('btn-back-to-profile')?.addEventListener('click', () => {
    switchTab('profile', { settingsOpen: false });
  });

  document.querySelectorAll('#settings-subtab-bar .apk-seg-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      activateSettingsSubtab(btn.dataset.subtab);
      pushNavHistory(captureNavSnapshot());
    });
  });

  // ==================== WINDOWS PREFS UI ====================
  function syncWindowsPrefsUI() {
    const traySw = document.getElementById('switch-win-close-to-tray');
    const globalSw = document.getElementById('switch-win-global-keys');
    if (traySw) {
      traySw.classList.toggle('active', !!state.winPrefs.closeToTray);
      traySw.setAttribute('aria-checked', String(!!state.winPrefs.closeToTray));
    }
    if (globalSw) {
      globalSw.classList.toggle('active', !!state.winPrefs.globalMediaKeys);
      globalSw.setAttribute('aria-checked', String(!!state.winPrefs.globalMediaKeys));
    }
  }

  document.getElementById('switch-win-close-to-tray')?.addEventListener('click', async () => {
    const next = !state.winPrefs.closeToTray;
    const updated = await api.setWindowPrefs({ closeToTray: next });
    state.winPrefs = { ...state.winPrefs, ...updated };
    syncWindowsPrefsUI();
    showToast(state.winPrefs.closeToTray
      ? 'Bấm Đóng (✕) khi đang phát nhạc sẽ thu xuống khay hệ thống'
      : 'Bấm Đóng (✕) sẽ luôn thoát hẳn Mochy Music');
  });

  document.getElementById('switch-win-global-keys')?.addEventListener('click', async () => {
    const next = !state.winPrefs.globalMediaKeys;
    const updated = await api.setWindowPrefs({ globalMediaKeys: next });
    state.winPrefs = { ...state.winPrefs, ...updated };
    syncWindowsPrefsUI();
    showToast(state.winPrefs.globalMediaKeys
      ? 'Đã bật chiếm phím Media toàn cục cho Mochy Music'
      : 'Đã dùng điều khiển Media chuẩn Windows SMTC');
  });

  document.querySelectorAll('#layout-mode-segmented .apk-seg-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      state.layoutMode = btn.dataset.layout === 'floating' ? 'floating' : 'desktop';
      saveDesktopPrefs();
      applyDesktopLayout();
      showToast(state.layoutMode === 'desktop'
        ? 'Đã chuyển sang bố cục chuẩn Windows'
        : 'Đã chuyển sang bố cục nổi kiểu APK');
    });
  });

  // ==================== CUSTOMISATION: "LOGO MỚI" & LIVE BLUR ====================
  function renderLogoMoiGrid() {
    const grid = document.getElementById('logo-moi-grid');
    if (!grid) return;
    grid.innerHTML = '';
    LOGO_MOI_ICONS.forEach(item => {
      const div = document.createElement('div');
      div.className = `logo-moi-item ${state.profile.appIconId === item.id ? 'active' : ''}`;
      div.innerHTML = `
        <img src="assets/icons/${item.file}" alt="${escapeHtml(item.name)}" />
        <span>${escapeHtml(item.name)}</span>
      `;
      div.addEventListener('click', () => {
        state.profile.appIconId = item.id;
        storage.set('mochy_profile_v2', state.profile);
        document.getElementById('current-app-icon-preview').src = `assets/icons/${item.file}`;
        document.getElementById('current-app-icon-title').textContent = item.name;
        api.setAppIcon(item.file);
        renderLogoMoiGrid();
        showToast(`Đã đổi biểu tượng ứng dụng: ${item.name}`);
      });
      grid.appendChild(div);
    });

    const cur = LOGO_MOI_ICONS.find(x => x.id === state.profile.appIconId) || LOGO_MOI_ICONS[0];
    document.getElementById('current-app-icon-preview').src = `assets/icons/${cur.file}`;
    document.getElementById('current-app-icon-title').textContent = cur.name;
  }

  function applyBlurState() {
    const b = state.blur;
    document.body.classList.toggle('blur-enabled', !!b.enabled);
    document.body.classList.toggle('progressive-blur-enabled', !!(b.enabled && b.progressive));
    document.body.classList.toggle('component-blur-enabled', !!(b.enabled && b.componentBlur));

    const rawPx = b.enabled ? (b.quality === 'high' ? b.strength : Math.round(b.strength * 0.65)) : 0;
    const effectivePx = Math.min(20, rawPx);
    document.documentElement.style.setProperty('--mochy-blur-px', `${effectivePx}px`);

    const masterSw = document.getElementById('switch-blur-master');
    const progSw = document.getElementById('switch-progressive-blur');
    const compSw = document.getElementById('switch-component-blur');
    const slider = document.getElementById('slider-blur-strength');
    const label = document.getElementById('blur-strength-label');
    const orb = document.getElementById('component-blur-orb');

    masterSw?.classList.toggle('active', !!b.enabled);
    progSw?.classList.toggle('active', !!b.progressive);
    compSw?.classList.toggle('active', !!b.componentBlur);
    if (slider) slider.value = b.strength;
    if (label) label.textContent = `${b.strength}px`;
    if (orb) orb.style.filter = b.componentBlur ? `blur(${Math.max(3, Math.round(b.strength / 4))}px)` : 'none';

    document.querySelectorAll('#blur-quality-segmented .quality-seg-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.quality === b.quality);
    });
  }

  document.getElementById('switch-blur-master')?.addEventListener('click', () => {
    state.blur.enabled = !state.blur.enabled;
    storage.set('mochy_blur_v2', state.blur);
    applyBlurState();
  });
  document.getElementById('switch-progressive-blur')?.addEventListener('click', () => {
    state.blur.progressive = !state.blur.progressive;
    storage.set('mochy_blur_v2', state.blur);
    applyBlurState();
  });
  document.getElementById('switch-component-blur')?.addEventListener('click', () => {
    state.blur.componentBlur = !state.blur.componentBlur;
    storage.set('mochy_blur_v2', state.blur);
    applyBlurState();
  });
  document.querySelectorAll('#blur-quality-segmented .quality-seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.blur.quality = btn.dataset.quality;
      storage.set('mochy_blur_v2', state.blur);
      applyBlurState();
    });
  });
  document.getElementById('slider-blur-strength')?.addEventListener('input', (e) => {
    state.blur.strength = Number(e.target.value) || 25;
    storage.set('mochy_blur_v2', state.blur);
    applyBlurState();
  });
  document.getElementById('btn-reset-blur')?.addEventListener('click', () => {
    state.blur = { enabled: true, progressive: true, quality: 'high', strength: 25, componentBlur: true };
    storage.set('mochy_blur_v2', state.blur);
    applyBlurState();
    showToast('Đã khôi phục cài đặt Làm mờ mặc định');
  });

  // ==================== EQUALIZER (YOUTUBE + LOCAL AUDIO) ====================
  const EQ_PRESETS = {
    flat: { gains: [0, 0, 0, 0, 0], bass: 0 },
    bass: { gains: [6, 4, 0, 1, 2], bass: 8 },
    pop: { gains: [-1, 3, 5, 3, -1], bass: 3 },
    rock: { gains: [5, 3, -2, 3, 5], bass: 6 },
    vocal: { gains: [-2, 1, 5, 4, 1], bass: 1 },
    lofi: { gains: [4, 3, 1, -2, -4], bass: 5 }
  };

  function ensureLocalAudioEq() {
    if (localEqNodes) return localEqNodes;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(localAudio);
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
      localEqNodes = { ctx, bassFilter, filters };
      return localEqNodes;
    } catch (_) {
      return null;
    }
  }

  function applyLocalEqState(st) {
    if (!localEqNodes) return;
    if (localEqNodes.ctx.state === 'suspended') {
      localEqNodes.ctx.resume().catch(() => {});
    }
    const on = st && st.enabled;
    localEqNodes.bassFilter.gain.value = on ? (Number(st.bassBoost) || 0) : 0;
    localEqNodes.filters.forEach((flt, i) => {
      flt.gain.value = on && st.gains ? (Number(st.gains[i]) || 0) : 0;
    });
  }

  function syncEqUI() {
    document.getElementById('switch-eq-enabled')?.classList.toggle('active', !!state.eq.enabled);
    document.querySelectorAll('.eq-slider').forEach(sl => {
      const i = Number(sl.dataset.band);
      const val = state.eq.gains[i] || 0;
      sl.value = val;
      const lbl = document.getElementById(`eq-val-${i}`);
      if (lbl) lbl.textContent = `${val > 0 ? '+' : ''}${val} dB`;
    });
    const bassSl = document.getElementById('eq-bass-slider');
    const bassLbl = document.getElementById('eq-val-bass');
    if (bassSl) bassSl.value = state.eq.bassBoost || 0;
    if (bassLbl) bassLbl.textContent = `+${state.eq.bassBoost || 0} dB`;
    api.setEqualizer(state.eq);
    applyLocalEqState(state.eq);
  }

  document.getElementById('switch-eq-enabled')?.addEventListener('click', () => {
    state.eq.enabled = !state.eq.enabled;
    storage.set('mochy_eq_v2', state.eq);
    syncEqUI();
  });
  document.querySelectorAll('.eq-slider').forEach(sl => {
    sl.addEventListener('input', () => {
      const i = Number(sl.dataset.band);
      state.eq.gains[i] = Number(sl.value) || 0;
      storage.set('mochy_eq_v2', state.eq);
      syncEqUI();
    });
  });
  document.getElementById('eq-bass-slider')?.addEventListener('input', (e) => {
    state.eq.bassBoost = Number(e.target.value) || 0;
    storage.set('mochy_eq_v2', state.eq);
    syncEqUI();
  });
  document.querySelectorAll('#eq-presets-bar .apk-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#eq-presets-bar .apk-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const p = EQ_PRESETS[btn.dataset.preset] || EQ_PRESETS.flat;
      state.eq.gains = [...p.gains];
      state.eq.bassBoost = p.bass;
      storage.set('mochy_eq_v2', state.eq);
      syncEqUI();
    });
  });

  // ==================== PLAYER COVER STYLE & CANVAS TOGGLE ====================
  const COVER_STYLE_NAMES = {
    squared: 'Logo vuông (Squared)',
    disc: 'Đĩa nhạc xoay (Disc)',
    full: 'Tràn viền (Edge)'
  };

  function applyPlayerCoverSettings() {
    const pc = state.playerCover;
    const artBox = document.getElementById('player-artwork-box');
    const coverImg = document.getElementById('player-full-cover');
    const canvasVideo = document.getElementById('player-canvas-video');

    if (artBox) {
      artBox.classList.remove('cover-style-squared', 'cover-style-disc', 'cover-style-full', 'canvas-breathing', 'playing');
      artBox.classList.add(`cover-style-${pc.coverStyle || 'squared'}`);
      if (state.isPlaying) artBox.classList.add('playing');
      if (pc.animatedCanvas && state.isPlaying && (!canvasVideo || canvasVideo.style.display === 'none')) {
        artBox.classList.add('canvas-breathing');
      }
    }

    if (canvasVideo) {
      if (pc.animatedCanvas && canvasVideo.dataset.hasVideo === '1') {
        canvasVideo.style.display = 'block';
        if (coverImg) coverImg.style.display = 'none';
        if (state.isPlaying) canvasVideo.play().catch(() => {});
        else canvasVideo.pause();
      } else {
        canvasVideo.pause();
        canvasVideo.style.display = 'none';
        if (coverImg) coverImg.style.display = 'block';
      }
    }

    const menuSw = document.getElementById('switch-menu-canvas');
    const setSw = document.getElementById('switch-settings-canvas');
    const menuSub = document.getElementById('menu-canvas-sub');
    const setSub = document.getElementById('settings-canvas-desc');
    const quickBtn = document.getElementById('btn-player-quick-canvas');
    const sourceSub = document.getElementById('player-source-sub');
    const menuStyleLbl = document.getElementById('menu-cover-style-label');

    menuSw?.classList.toggle('active', !!pc.animatedCanvas);
    setSw?.classList.toggle('active', !!pc.animatedCanvas);

    const statusText = pc.animatedCanvas
      ? 'Đang bật • Chạy hiệu ứng ảnh bìa động (Canvas)'
      : 'Đang tắt • Chỉ hiện logo bài hát tĩnh (Không chạy video)';
    if (menuSub) menuSub.textContent = statusText;
    if (setSub) setSub.textContent = statusText;
    if (quickBtn) {
      quickBtn.textContent = pc.animatedCanvas ? 'Tắt video / ảnh động' : 'Bật video / ảnh động';
      quickBtn.style.background = pc.animatedCanvas ? '#FFFFFF' : '#4D4D4D';
      quickBtn.style.color = pc.animatedCanvas ? '#000000' : '#FFFFFF';
    }
    if (sourceSub) {
      sourceSub.textContent = pc.animatedCanvas
        ? 'Ảnh bìa động (Canvas) • Không quảng cáo'
        : 'Chỉ hiện logo bài hát tĩnh • Không quảng cáo';
    }
    if (menuStyleLbl) {
      menuStyleLbl.textContent = `Kiểu logo bài hát: ${COVER_STYLE_NAMES[pc.coverStyle] || COVER_STYLE_NAMES.squared}`;
    }

    document.querySelectorAll('#cover-style-segmented .apk-seg-pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.coverstyle === (pc.coverStyle || 'squared'));
    });
  }

  async function refreshCanvasForCurrentTrack(track) {
    const canvasVideo = document.getElementById('player-canvas-video');
    if (!canvasVideo) return;
    canvasVideo.pause();
    canvasVideo.removeAttribute('src');
    canvasVideo.dataset.hasVideo = '0';
    canvasVideo.style.display = 'none';
    document.getElementById('player-full-cover').style.display = 'block';

    if (!state.playerCover.animatedCanvas || !track) {
      applyPlayerCoverSettings();
      return;
    }

    try {
      const res = await api.getCanvasArtwork(track);
      if (res && res.videoUrl && state.currentTrack && state.currentTrack.id === track.id && state.playerCover.animatedCanvas) {
        canvasVideo.src = res.videoUrl;
        canvasVideo.dataset.hasVideo = '1';
      }
    } catch (_) {}
    applyPlayerCoverSettings();
  }

  function toggleAnimatedCanvas() {
    state.playerCover.animatedCanvas = !state.playerCover.animatedCanvas;
    storage.set('mochy_player_cover_v2', state.playerCover);
    if (state.playerCover.animatedCanvas && state.currentTrack) {
      refreshCanvasForCurrentTrack(state.currentTrack);
      showToast('Đã bật Ảnh bìa động (Canvas)');
    } else {
      applyPlayerCoverSettings();
      showToast('Đã tắt chạy video • Chỉ hiện logo bài hát tĩnh');
    }
  }

  document.getElementById('menu-act-toggle-canvas')?.addEventListener('click', toggleAnimatedCanvas);
  document.getElementById('switch-settings-canvas')?.addEventListener('click', toggleAnimatedCanvas);
  document.getElementById('btn-player-quick-canvas')?.addEventListener('click', toggleAnimatedCanvas);

  document.getElementById('menu-act-cover-style')?.addEventListener('click', () => {
    const styles = ['squared', 'disc', 'full'];
    const idx = styles.indexOf(state.playerCover.coverStyle || 'squared');
    state.playerCover.coverStyle = styles[(idx + 1) % styles.length];
    storage.set('mochy_player_cover_v2', state.playerCover);
    applyPlayerCoverSettings();
    showToast(`Kiểu logo bài hát: ${COVER_STYLE_NAMES[state.playerCover.coverStyle]}`);
  });

  document.querySelectorAll('#cover-style-segmented .apk-seg-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      state.playerCover.coverStyle = btn.dataset.coverstyle || 'squared';
      storage.set('mochy_player_cover_v2', state.playerCover);
      applyPlayerCoverSettings();
      showToast(`Kiểu logo bài hát: ${COVER_STYLE_NAMES[state.playerCover.coverStyle]}`);
    });
  });

  // ==================== VOLUME & WINDOWS SMTC METADATA SYNC ====================
  function syncVolumeUI() {
    const pct = Math.round((state.muted ? 0 : state.volume) * 100);
    const barSl = document.getElementById('bar-volume-slider');
    const menuSl = document.getElementById('menu-volume-slider');
    if (barSl) barSl.value = pct;
    if (menuSl) menuSl.value = pct;

    const volUse = document.querySelector('#svg-bar-vol-icon use');
    if (volUse) {
      if (state.muted || state.volume === 0) volUse.setAttribute('href', '#svg-volume-mute');
      else if (state.volume < 0.45) volUse.setAttribute('href', '#svg-volume-low');
      else volUse.setAttribute('href', '#svg-volume');
    }

    localAudio.volume = state.muted ? 0 : state.volume;
    localAudio.muted = state.muted;
    api.playerControl('volume', state.volume);
    api.playerControl('mute', state.muted);
  }

  function setVolumeLevel(newVol) {
    state.volume = Math.max(0, Math.min(1, Number(newVol)));
    if (state.volume > 0 && state.muted) state.muted = false;
    saveDesktopPrefs();
    syncVolumeUI();
  }

  document.getElementById('bar-volume-slider')?.addEventListener('input', (e) => {
    setVolumeLevel((Number(e.target.value) || 0) / 100);
  });
  document.getElementById('menu-volume-slider')?.addEventListener('input', (e) => {
    setVolumeLevel((Number(e.target.value) || 0) / 100);
  });
  document.getElementById('btn-bar-mute')?.addEventListener('click', () => {
    state.muted = !state.muted;
    saveDesktopPrefs();
    syncVolumeUI();
    showToast(state.muted ? 'Đã tắt tiếng' : `Âm lượng: ${Math.round(state.volume * 100)}%`);
  });

  document.getElementById('bar-volume-zone')?.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.05 : -0.05;
    setVolumeLevel(state.volume + delta);
  }, { passive: false });

  function syncOsMediaAndTray() {
    const t = state.currentTrack;
    const title = t?.title || '';
    const artist = t?.artist || '';
    const thumbnail = t?.thumbnail || '';

    const key = `${t?.id || ''}|${state.isPlaying}`;
    if (key !== lastSyncedTrayMetaKey) {
      lastSyncedTrayMetaKey = key;
      api.syncPlayerMeta({ title, artist, isPlaying: state.isPlaying, thumbnail });
    }

    if ('mediaSession' in navigator && t) {
      try {
        if (typeof MediaMetadata === 'function') {
          const art = thumbnail ? [
            { src: thumbnail, sizes: '256x256', type: 'image/jpeg' },
            { src: thumbnail, sizes: '512x512', type: 'image/jpeg' }
          ] : [];
          navigator.mediaSession.metadata = new MediaMetadata({
            title: title || 'Mochy Music',
            artist: artist || 'Nghệ sĩ',
            album: 'Mochy Music',
            artwork: art
          });
        }
        navigator.mediaSession.playbackState = state.isPlaying ? 'playing' : 'paused';
      } catch (_) {}
    }
  }

  if ('mediaSession' in navigator) {
    const bindMs = (act, fn) => {
      try { navigator.mediaSession.setActionHandler(act, fn); } catch (_) {}
    };
    bindMs('play', () => { if (!state.isPlaying) togglePlayPause(); });
    bindMs('pause', () => { if (state.isPlaying) togglePlayPause(); });
    bindMs('previoustrack', playPrev);
    bindMs('nexttrack', playNext);
    bindMs('seekto', (details) => {
      if (details && typeof details.seekTime === 'number') seekToSeconds(details.seekTime);
    });
    bindMs('seekbackward', () => seekToSeconds(Math.max(0, state.currentTime - 10)));
    bindMs('seekforward', () => seekToSeconds(Math.min(state.duration || state.currentTime + 10, state.currentTime + 10)));
  }

  // ==================== AUDIO PLAYBACK & MULTI-PROVIDER LYRICS ====================
  async function playTrackFromList(track, list) {
    if (!track) return;
    if (Array.isArray(list) && list.length) {
      state.queue = [...list];
      state.currentIndex = state.queue.findIndex(x => x.id === track.id);
      if (state.currentIndex < 0) {
        state.queue.unshift(track);
        state.currentIndex = 0;
      }
    } else {
      state.queue = [track];
      state.currentIndex = 0;
    }
    state.currentTrack = track;
    state.isPlaying = true;
    state.currentTime = 0;
    state.duration = 0;
    state.lyricsOffsetSec = 0;
    state.translatedLines = [];
    state.lyricsCheckedWithDuration = false;
    state.lyricsAlternatives = [];
    state.lyricsAltIndex = 0;

    savePlaybackSession();
    updatePlayerUI();
    renderQueueList();
    addTrackToRecent(track);
    loadLyricsForTrack(track);
    refreshCanvasForCurrentTrack(track);

    if (track.source === 'local' && track.fileUrl) {
      state.ytLoadedVideoId = null;
      await api.playerControl('stop');
      ensureLocalAudioEq();
      applyLocalEqState(state.eq);
      localAudio.src = track.fileUrl;
      localAudio.playbackRate = state.playbackSpeed;
      localAudio.volume = state.muted ? 0 : state.volume;
      localAudio.muted = state.muted;
      localAudio.play().catch(() => {});
    } else {
      localAudio.pause();
      localAudio.src = '';
      const vid = track.videoId || track.id;
      state.ytLoadedVideoId = vid;
      await api.playYouTube(vid);
      syncVolumeUI();
      if (state.playbackSpeed !== 1.0) {
        setTimeout(() => api.playerControl('speed', state.playbackSpeed), 1200);
      }
    }
  }

  function updateTransportToggleButtons() {
    ['btn-player-shuffle', 'btn-bar-shuffle'].forEach(id => {
      document.getElementById(id)?.classList.toggle('active', !!state.shuffle);
    });
    const repActive = state.repeatMode !== 'off';
    const repTitle = state.repeatMode === 'one'
      ? 'Lặp lại 1 bài (nhấn để tắt)'
      : (state.repeatMode === 'all' ? 'Lặp lại toàn bộ (nhấn để lặp 1 bài)' : 'Lặp lại (Đang tắt)');
    ['btn-player-repeat', 'btn-bar-repeat'].forEach(id => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.classList.toggle('active', repActive);
      btn.title = repTitle;
    });
  }

  function updatePlayerUI() {
    const t = state.currentTrack;
    const cover = t?.thumbnail || 'assets/icons/mochy_play_dark.png';
    const title = t?.title || 'Chưa phát bài hát';
    const artist = t?.artist || 'Chọn bài hát bất kỳ để thưởng thức';
    const badgeText = formatBadgeText(t);

    document.getElementById('mini-cover-img').src = cover;
    document.getElementById('mini-title').textContent = title;
    document.getElementById('mini-artist').textContent = artist;

    document.getElementById('bar-cover-img').src = cover;
    document.getElementById('bar-title').textContent = title;
    document.getElementById('bar-artist').textContent = artist;
    const barBadge = document.getElementById('bar-format-badge');
    if (barBadge) barBadge.textContent = badgeText;

    const fullCoverEl = document.getElementById('player-full-cover');
    if (fullCoverEl) {
      fullCoverEl.src = cover;
      fullCoverEl.classList.toggle('yt-thumb-crop', cover.includes('ytimg.com'));
    }
    document.getElementById('player-full-title').textContent = title;
    document.getElementById('player-full-artist').textContent = artist;
    document.getElementById('player-sheet-backdrop').style.backgroundImage = `url("${cover}")`;

    const badgeEl = document.getElementById('player-format-badge');
    if (badgeEl) badgeEl.textContent = badgeText;

    const playHref = state.isPlaying ? '#svg-pause' : '#svg-play';
    document.querySelector('#svg-mini-play-icon use')?.setAttribute('href', playHref);
    document.querySelector('#svg-player-play-icon use')?.setAttribute('href', playHref);
    document.querySelector('#svg-bar-play-icon use')?.setAttribute('href', playHref);

    const liked = t ? isLiked(t.id) : false;
    const likeHref = liked ? '#svg-heart-filled' : '#svg-heart-outline';
    document.querySelector('#svg-player-like-icon use')?.setAttribute('href', likeHref);
    document.querySelector('#svg-bar-like-icon use')?.setAttribute('href', likeHref);

    updateTransportToggleButtons();
    applyPlayerCoverSettings();
    syncOsMediaAndTray();
  }

  async function togglePlayPause() {
    if (!state.currentTrack) return;
    if (state.currentTrack.source === 'local') {
      if (!localAudio.src && state.currentTrack.fileUrl) {
        await playTrackFromList(state.currentTrack, state.queue);
        return;
      }
      if (localAudio.paused) {
        ensureLocalAudioEq();
        applyLocalEqState(state.eq);
        localAudio.play().catch(() => {});
        state.isPlaying = true;
      } else {
        localAudio.pause();
        state.isPlaying = false;
      }
    } else {
      const vid = state.currentTrack.videoId || state.currentTrack.id;
      if (state.ytLoadedVideoId !== vid) {
        await playTrackFromList(state.currentTrack, state.queue);
        return;
      }
      if (state.isPlaying) {
        await api.playerControl('pause');
        state.isPlaying = false;
      } else {
        await api.playerControl('play');
        state.isPlaying = true;
      }
    }
    updatePlayerUI();
  }

  function playNext(fromEnded = false) {
    if (!state.queue.length) return;
    let nextIdx = state.currentIndex + 1;
    if (state.shuffle && state.queue.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * state.queue.length);
      } while (nextIdx === state.currentIndex);
    } else if (nextIdx >= state.queue.length) {
      if (fromEnded && state.repeatMode === 'off') {
        state.isPlaying = false;
        updatePlayerUI();
        return;
      }
      nextIdx = 0;
    }
    playTrackFromList(state.queue[nextIdx], state.queue);
  }

  function playPrev() {
    if (!state.queue.length) return;
    if (state.currentTime > 3) {
      seekToSeconds(0);
      return;
    }
    const prevIdx = (state.currentIndex - 1 + state.queue.length) % state.queue.length;
    playTrackFromList(state.queue[prevIdx], state.queue);
  }

  function renderQueueList() {
    const qBox = document.getElementById('queue-scroll-box');
    const sideQBox = document.getElementById('side-queue-box');
    const qCount = document.getElementById('side-queue-count');

    if (qCount) qCount.textContent = `${state.queue.length} bài trong danh sách chờ`;

    if (qBox) {
      qBox.innerHTML = '';
      if (!state.queue.length) {
        qBox.innerHTML = '<div class="lyrics-placeholder">Danh sách chờ đang trống.</div>';
      } else {
        state.queue.forEach((t, idx) => {
          const row = createTrackListRow(t, state.queue);
          if (idx === state.currentIndex) {
            row.style.border = '1px solid rgba(255,255,255,0.28)';
            row.style.background = '#1C1C1E';
          }
          qBox.appendChild(row);
        });
      }
    }

    if (sideQBox) {
      sideQBox.innerHTML = '';
      if (!state.queue.length) {
        sideQBox.innerHTML = '<div class="lyrics-placeholder">Danh sách chờ đang trống.</div>';
      } else {
        state.queue.forEach((t, idx) => {
          const row = document.createElement('div');
          row.className = `queue-mini-row ${idx === state.currentIndex ? 'current' : ''}`;
          const thumb = t.thumbnail || 'assets/icons/mochy_play_dark.png';
          row.innerHTML = `
            <div class="queue-mini-left">
              <img src="${escapeHtml(thumb)}" alt="" loading="lazy" />
              <div style="min-width:0;flex:1;">
                <div class="quick-pick-title" style="font-size:13px;">${escapeHtml(t.title)}</div>
                <div class="quick-pick-artist" style="font-size:11.5px;">${escapeHtml(t.artist || 'Nghệ sĩ')}</div>
              </div>
            </div>
            <button type="button" class="queue-mini-remove" title="Xóa khỏi hàng đợi">✕</button>
          `;
          row.addEventListener('click', (e) => {
            if (e.target.closest('.queue-mini-remove')) {
              e.stopPropagation();
              state.queue.splice(idx, 1);
              if (idx < state.currentIndex) state.currentIndex -= 1;
              else if (idx === state.currentIndex) state.currentIndex = Math.min(state.currentIndex, state.queue.length - 1);
              savePlaybackSession();
              renderQueueList();
              return;
            }
            playTrackFromList(t, state.queue);
          });
          row.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            openTrackContextMenu(t, e.clientX, e.clientY);
          });
          sideQBox.appendChild(row);
        });
      }
    }
  }

  document.getElementById('tab-btn-lyrics')?.addEventListener('click', () => {
    document.getElementById('tab-btn-lyrics').classList.add('active');
    document.getElementById('tab-btn-queue').classList.remove('active');
    document.getElementById('lyrics-scroll-box').style.display = 'flex';
    document.getElementById('queue-scroll-box').style.display = 'none';
  });
  document.getElementById('tab-btn-queue')?.addEventListener('click', () => {
    document.getElementById('tab-btn-queue').classList.add('active');
    document.getElementById('tab-btn-lyrics').classList.remove('active');
    document.getElementById('lyrics-scroll-box').style.display = 'none';
    document.getElementById('queue-scroll-box').style.display = 'flex';
    renderQueueList();
  });

  function parseClientDurationSec(track, overrideDurationSec = 0) {
    if (Number(overrideDurationSec) > 0) return Math.round(Number(overrideDurationSec));
    if (Number(track?.durationSec) > 0) return Math.round(Number(track.durationSec));
    const s = String(track?.durationText || '').trim();
    if (!/^\d+(?::\d+){1,2}$/.test(s)) return 0;
    const p = s.split(':').map(n => parseInt(n, 10));
    return p.length === 2 ? (p[0] * 60 + p[1]) : (p[0] * 3600 + p[1] * 60 + p[2]);
  }

  function renderLyricsIntoContainer(box, showInterludeDots, cacheKey) {
    if (!box) {
      if (cacheKey) lyricsDomCache[cacheKey] = [];
      return;
    }
    const entries = [];
    if (state.lyrics.synced && state.lyrics.synced.length) {
      box.innerHTML = '';
      if (showInterludeDots && state.lyrics.synced[0].time > 4) {
        const dots = document.createElement('div');
        const beforeFirstLine = (state.currentTime + state.lyricsOffsetSec) < state.lyrics.synced[0].time;
        dots.className = `lyric-line interlude-line${beforeFirstLine ? ' active' : ''}`;
        dots.dataset.idx = '-1';
        dots.innerHTML = '<span class="lyric-interlude-dots"><i></i><i></i><i></i></span>';
        dots.addEventListener('click', () => seekToSeconds(0));
        box.appendChild(dots);
        entries.push({ idx: -1, el: dots, words: [] });
      }

      const frag = document.createDocumentFragment();
      state.lyrics.synced.forEach((line, idx) => {
        const div = document.createElement('div');
        div.className = 'lyric-line';
        div.dataset.idx = idx;
        const transText = state.lyricsTranslated && state.translatedLines[idx] ? state.translatedLines[idx] : '';
        if (Array.isArray(line.words) && line.words.length > 0) {
          const wordsHtml = line.words.map((w) =>
            `<span class="lyric-word" data-start="${w.time}" data-end="${w.endTime}">${escapeHtml(w.text)}</span>`
          ).join('');
          div.innerHTML = `
            <span class="lyric-words">${wordsHtml}</span>
            ${transText ? `<span class="lyric-translation">${escapeHtml(transText)}</span>` : ''}
          `;
        } else {
          div.innerHTML = `
            <span>${escapeHtml(line.text)}</span>
            ${transText ? `<span class="lyric-translation">${escapeHtml(transText)}</span>` : ''}
          `;
        }
        div.addEventListener('click', () => {
          seekToSeconds(Math.max(0, line.time - state.lyricsOffsetSec));
        });
        const cachedWords = Array.isArray(line.words) && line.words.length > 0
          ? Array.from(div.querySelectorAll('.lyric-word')).map((el) => ({
            el,
            start: Number(el.dataset.start),
            end: Number(el.dataset.end),
            state: 0
          }))
          : [];
        entries.push({ idx, el: div, words: cachedWords });
        frag.appendChild(div);
      });
      box.appendChild(frag);
    } else if (state.lyrics.plain) {
      box.innerHTML = '';
      const frag = document.createDocumentFragment();
      const plainLines = state.lyrics.plain.split(/\r?\n/).filter(x => x.trim());
      plainLines.forEach((text, idx) => {
        const div = document.createElement('div');
        div.className = 'lyric-line active';
        div.style.fontSize = showInterludeDots ? '17px' : '14.5px';
        const transText = state.lyricsTranslated && state.translatedLines[idx] ? state.translatedLines[idx] : '';
        div.innerHTML = `
          <span>${escapeHtml(text)}</span>
          ${transText ? `<span class="lyric-translation">${escapeHtml(transText)}</span>` : ''}
        `;
        frag.appendChild(div);
      });
      box.appendChild(frag);
    } else {
      box.innerHTML = '<div class="lyrics-placeholder">Chưa tìm thấy lời bài hát khớp với bài hát này.</div>';
    }
    if (cacheKey) lyricsDomCache[cacheKey] = entries;
  }

  function formatLyricsBadgeLabel(lyricsObj) {
    const prov = lyricsObj?.provider || 'YouLyPlus';
    const shift = Number(lyricsObj?.autoOffsetSec || 0);
    if (Math.abs(shift) >= 1) {
      return `${prov} • MV ${shift > 0 ? '+' : ''}${Math.round(shift)}s`;
    }
    return prov;
  }

  function renderLyricsLines() {
    const mainBox = document.getElementById('lyrics-scroll-box');
    const sideBox = document.getElementById('side-lyrics-box');
    const ticker = document.getElementById('mini-lyrics-ticker-text');
    const badge = document.getElementById('lyrics-status-badge');
    const sideBadge = document.getElementById('side-lyrics-badge');
    const badgeLabel = formatLyricsBadgeLabel(state.lyrics);
    const tip = state.lyricsAlternatives.length > 1
      ? `Nhấn để đổi nguồn lời (${state.lyricsAlternatives.map(x => x.provider).join(' / ')})`
      : 'Nhấn để tải lại lời bài hát';

    if (badge) {
      badge.textContent = badgeLabel;
      badge.title = tip;
    }
    if (sideBadge) {
      sideBadge.textContent = badgeLabel;
      sideBadge.title = tip;
    }

    lyricsDomCache.lastActiveIdx = -2;
    renderLyricsIntoContainer(mainBox, true, 'main');
    if (state.sidePanelMode === 'lyrics') {
      renderLyricsIntoContainer(sideBox, false, 'side');
    } else {
      lyricsDomCache.side = [];
    }

    if (ticker) {
      if (state.lyrics.synced && state.lyrics.synced.length) {
        ticker.textContent = state.lyrics.synced[0].text;
      } else if (state.lyrics.plain) {
        const firstLine = state.lyrics.plain.split(/\r?\n/).find(x => x.trim());
        ticker.textContent = firstLine || 'Đang hiển thị lời bài hát văn bản';
      } else {
        ticker.textContent = state.currentTrack ? `${state.currentTrack.title} — ${state.currentTrack.artist}` : 'Chưa phát bài hát';
      }
    }
  }

  async function loadLyricsForTrack(track, overrideDurationSec = 0) {
    if (!track) return;
    const seq = ++lyricsRequestSeq;
    const mainBox = document.getElementById('lyrics-scroll-box');
    const sideBox = document.getElementById('side-lyrics-box');
    const ticker = document.getElementById('mini-lyrics-ticker-text');
    const loadingHtml = '<div class="lyrics-placeholder">Đang tìm &amp; đồng bộ lời bài hát...</div>';
    if (!overrideDurationSec) {
      lyricsDomCache = { main: [], side: [], lastActiveIdx: -2 };
      if (mainBox) mainBox.innerHTML = loadingHtml;
      if (sideBox && state.sidePanelMode === 'lyrics') sideBox.innerHTML = loadingHtml;
      if (ticker) ticker.textContent = 'Đang đồng bộ lời bài hát...';
      state.lyrics = { synced: [], plain: '', provider: 'YouLyPlus', hasWordSync: false, autoOffsetSec: 0 };
      state.lyricsAlternatives = [];
      state.lyricsAltIndex = 0;
    }

    const knownDurSec = parseClientDurationSec(track, overrideDurationSec);
    state.lyricsCheckedWithDuration = knownDurSec > 0;
    const payloadTrack = knownDurSec > 0 ? { ...track, durationSec: knownDurSec } : track;

    const res = await api.getLyrics(payloadTrack);
    if (seq !== lyricsRequestSeq || (state.currentTrack && state.currentTrack.id !== track.id)) return;

    const alts = Array.isArray(res?.alternatives) && res.alternatives.length
      ? res.alternatives
      : (res && ((res.synced && res.synced.length) || res.plain) ? [res] : []);
    state.lyricsAlternatives = alts;
    state.lyricsAltIndex = 0;
    state.lyrics = alts[0] || { synced: [], plain: '', provider: 'YouLyPlus', hasWordSync: false, autoOffsetSec: 0 };

    if (state.lyricsTranslated) {
      await translateCurrentLyrics();
    } else {
      renderLyricsLines();
    }
    syncActiveLyric(state.currentTime, true);
  }

  async function cycleLyricsProvider() {
    if (!state.currentTrack) return;
    if (state.lyricsAlternatives.length > 1) {
      state.lyricsAltIndex = (state.lyricsAltIndex + 1) % state.lyricsAlternatives.length;
      const picked = state.lyricsAlternatives[state.lyricsAltIndex];
      state.lyrics = picked;
      state.translatedLines = [];
      if (state.lyricsTranslated) {
        await translateCurrentLyrics();
      } else {
        renderLyricsLines();
      }
      syncActiveLyric(state.currentTime, true);
      showToast(`Nguồn lời: ${picked.provider}${picked.hasWordSync ? ' (Karaoke từng chữ)' : ''}`);
    } else {
      showToast('Đang tìm lại lời bài hát...');
      await loadLyricsForTrack(state.currentTrack, state.duration);
    }
  }

  document.getElementById('lyrics-status-badge')?.addEventListener('click', cycleLyricsProvider);
  document.getElementById('side-lyrics-badge')?.addEventListener('click', cycleLyricsProvider);

  async function translateCurrentLyrics() {
    const rawLines = state.lyrics.synced?.length
      ? state.lyrics.synced.map(x => x.text)
      : (state.lyrics.plain ? state.lyrics.plain.split(/\r?\n/).filter(x => x.trim()) : []);
    if (!rawLines.length) return;
    state.translatedLines = await api.translateLyrics(rawLines);
    renderLyricsLines();
  }

  async function toggleTranslateLyrics() {
    state.lyricsTranslated = !state.lyricsTranslated;
    ['btn-lyrics-translate', 'btn-side-lyrics-translate'].forEach(id => {
      document.getElementById(id)?.classList.toggle('active', state.lyricsTranslated);
    });
    if (state.lyricsTranslated) {
      showToast('Đang dịch lời bài hát sang Tiếng Việt...');
      await translateCurrentLyrics();
    } else {
      renderLyricsLines();
      showToast('Đã tắt dịch lời bài hát');
    }
  }

  document.getElementById('btn-lyrics-translate')?.addEventListener('click', toggleTranslateLyrics);
  document.getElementById('btn-side-lyrics-translate')?.addEventListener('click', toggleTranslateLyrics);

  function adjustLyricsOffset(delta) {
    state.lyricsOffsetSec = Math.round((state.lyricsOffsetSec + delta) * 10) / 10;
    showToast(`Độ trễ lời bài hát: ${state.lyricsOffsetSec > 0 ? '+' : ''}${state.lyricsOffsetSec}s`);
    syncActiveLyric(state.currentTime, true);
  }
  document.getElementById('btn-lyrics-offset-minus')?.addEventListener('click', () => adjustLyricsOffset(-0.5));
  document.getElementById('btn-lyrics-offset-plus')?.addEventListener('click', () => adjustLyricsOffset(0.5));
  document.getElementById('btn-side-lyrics-minus')?.addEventListener('click', () => adjustLyricsOffset(-0.5));
  document.getElementById('btn-side-lyrics-plus')?.addEventListener('click', () => adjustLyricsOffset(0.5));

  function updateCachedWords(words, effectiveTime) {
    if (!words || !words.length) return;
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const nextState = effectiveTime >= w.end ? 2 : (effectiveTime >= w.start ? 1 : 0);
      if (w.state !== nextState) {
        w.el.classList.toggle('sung', nextState === 2);
        w.el.classList.toggle('singing', nextState === 1);
        w.state = nextState;
      }
    }
  }

  function clearCachedWords(words) {
    if (!words || !words.length) return;
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (w.state !== 0) {
        w.el.classList.remove('sung', 'singing');
        w.state = 0;
      }
    }
  }

  function syncActiveLyric(currentTime, forceScroll = false) {
    if (!state.windowVisible) return;
    const synced = state.lyrics.synced;
    if (!synced || !synced.length) return;

    const effectiveTime = currentTime + state.lyricsOffsetSec;
    let activeIdx = -1;
    for (let i = 0; i < synced.length; i++) {
      if (effectiveTime >= synced[i].time) activeIdx = i;
      else break;
    }

    const lineChanged = activeIdx !== lyricsDomCache.lastActiveIdx;
    if (lineChanged || forceScroll) {
      const ticker = document.getElementById('mini-lyrics-ticker-text');
      if (ticker) {
        if (activeIdx >= 0 && synced[activeIdx]) ticker.textContent = synced[activeIdx].text;
        else if (synced[0]) ticker.textContent = `♪ ${synced[0].text}`;
      }
    }

    const activeTargets = [['main', document.getElementById('lyrics-scroll-box')]];
    if (state.sidePanelMode === 'lyrics') {
      activeTargets.push(['side', document.getElementById('side-lyrics-box')]);
    }

    for (const [cacheKey, box] of activeTargets) {
      if (!box) continue;
      const isVisible = box.offsetParent !== null;
      const entries = lyricsDomCache[cacheKey];
      if (!entries || !entries.length) continue;

      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const isAct = entry.idx === activeIdx;
        if (isAct) {
          if (!entry.el.classList.contains('active')) {
            entry.el.classList.add('active');
          }
          if (isVisible && entry.idx >= 0 && (lineChanged || forceScroll)) {
            entry.el.scrollIntoView({ behavior: forceScroll ? 'auto' : 'smooth', block: 'center' });
          }
          if (entry.idx >= 0) {
            updateCachedWords(entry.words, effectiveTime);
          }
        } else if (entry.el.classList.contains('active')) {
          entry.el.classList.remove('active');
          clearCachedWords(entry.words);
        }
      }
    }

    lyricsDomCache.lastActiveIdx = activeIdx;
  }

  // Smooth ~8Hz word karaoke interpolation only when visible & player/lyrics pane is open
  setInterval(() => {
    if (!state.windowVisible || !state.isPlaying || !state.lyrics?.hasWordSync || !lastPlayerStateAtMs) return;
    const sheetOpen = document.getElementById('mochy-player-sheet')?.style.display !== 'none';
    const sideOpen = state.sidePanelMode === 'lyrics';
    if (!sheetOpen && !sideOpen) return;
    const dt = Math.min(0.45, Math.max(0, (performance.now() - lastPlayerStateAtMs) / 1000)) * state.playbackSpeed;
    syncActiveLyric(state.currentTime + dt);
  }, 120);

  function seekToSeconds(sec) {
    if (!state.currentTrack) return;
    const target = Math.max(0, Number(sec) || 0);
    state.currentTime = target;
    lastPlayerStateAtMs = performance.now();
    updateProgressBars();
    syncActiveLyric(target);
    if (state.currentTrack.source === 'local') {
      localAudio.currentTime = target;
    } else {
      api.playerControl('seek', target);
    }
  }

  // Telemetry from YouTube Hidden Audio Window
  api.onPlayerState((st) => {
    if (!state.currentTrack || state.currentTrack.source === 'local') return;
    const wasPlaying = state.isPlaying;
    state.currentTime = st.currentTime || 0;
    state.duration = st.duration || 0;
    state.isPlaying = !st.paused;
    lastPlayerStateAtMs = performance.now();

    if (!state.lyricsCheckedWithDuration && st.duration > 0) {
      state.currentTrack.durationSec = Math.round(st.duration);
      loadLyricsForTrack(state.currentTrack, st.duration);
    }

    if (wasPlaying !== state.isPlaying) {
      updatePlayerUI();
    }
    updateProgressBars();
    syncActiveLyric(state.currentTime);
    if (st.ended) {
      if (state.repeatMode === 'one') seekToSeconds(0);
      else playNext(true);
    }
  });

  // Telemetry from Local Audio Element
  localAudio.addEventListener('timeupdate', () => {
    if (!state.currentTrack || state.currentTrack.source !== 'local') return;
    state.currentTime = localAudio.currentTime || 0;
    state.duration = isFinite(localAudio.duration) ? localAudio.duration : 0;
    lastPlayerStateAtMs = performance.now();
    if (!state.lyricsCheckedWithDuration && state.duration > 0) {
      state.currentTrack.durationSec = Math.round(state.duration);
      loadLyricsForTrack(state.currentTrack, state.duration);
    }
    updateProgressBars();
    syncActiveLyric(state.currentTime);
  });
  localAudio.addEventListener('ended', () => {
    if (state.repeatMode === 'one') {
      localAudio.currentTime = 0;
      localAudio.play().catch(() => {});
    } else {
      playNext(true);
    }
  });

  function updateProgressBars() {
    const pct = state.duration > 0 ? Math.min(100, (state.currentTime / state.duration) * 100) : 0;
    document.getElementById('mini-progress-fill').style.width = `${pct}%`;

    const barFill = document.getElementById('bar-progress-fill');
    if (barFill) barFill.style.width = `${pct}%`;

    const apkFill = document.getElementById('apk-progress-pill-fill');
    if (apkFill) apkFill.style.width = `${pct}%`;

    const val = Math.round(pct * 10);
    const seekSlider = document.getElementById('player-seek-slider');
    if (seekSlider && !seekSlider.__dragging) seekSlider.value = val;

    const barSeek = document.getElementById('bar-seek-slider');
    if (barSeek && !barSeek.__dragging) barSeek.value = val;

    const curText = formatTime(state.currentTime);
    const durText = formatTime(state.duration);
    document.getElementById('player-time-cur').textContent = curText;
    document.getElementById('player-time-dur').textContent = durText;
    document.getElementById('bar-time-cur').textContent = curText;
    document.getElementById('bar-time-dur').textContent = durText;
  }

  setInterval(() => {
    if (state.isPlaying) {
      state.listeningSeconds += 15;
      storage.set('mochy_listen_sec_v2', state.listeningSeconds);
      renderProfileUI();
    }
  }, 15000);

  // ==================== PLAYER SHEET & DOCKED BAR CONTROLS ====================
  function openFullPlayerSheet() {
    document.getElementById('mochy-player-sheet').style.display = 'flex';
  }
  function closeFullPlayerSheet() {
    document.getElementById('mochy-player-sheet').style.display = 'none';
  }
  function toggleFullPlayerSheet() {
    const sheet = document.getElementById('mochy-player-sheet');
    if (!sheet) return;
    if (sheet.style.display === 'none' || !sheet.style.display) openFullPlayerSheet();
    else closeFullPlayerSheet();
  }

  document.getElementById('mini-player-expand')?.addEventListener('click', openFullPlayerSheet);
  document.getElementById('desktop-player-expand')?.addEventListener('click', openFullPlayerSheet);
  document.getElementById('btn-bar-expand')?.addEventListener('click', openFullPlayerSheet);
  document.getElementById('btn-collapse-player')?.addEventListener('click', closeFullPlayerSheet);

  document.getElementById('btn-mini-play')?.addEventListener('click', togglePlayPause);
  document.getElementById('btn-player-play')?.addEventListener('click', togglePlayPause);
  document.getElementById('btn-bar-play')?.addEventListener('click', togglePlayPause);

  document.getElementById('btn-mini-next')?.addEventListener('click', () => playNext(false));
  document.getElementById('btn-player-next')?.addEventListener('click', () => playNext(false));
  document.getElementById('btn-bar-next')?.addEventListener('click', () => playNext(false));

  document.getElementById('btn-player-prev')?.addEventListener('click', playPrev);
  document.getElementById('btn-bar-prev')?.addEventListener('click', playPrev);

  function toggleShuffleMode() {
    state.shuffle = !state.shuffle;
    saveDesktopPrefs();
    updateTransportToggleButtons();
    showToast(state.shuffle ? 'Đã bật phát ngẫu nhiên' : 'Đã tắt phát ngẫu nhiên');
  }
  function cycleRepeatMode() {
    const order = ['off', 'all', 'one'];
    state.repeatMode = order[(order.indexOf(state.repeatMode) + 1) % order.length];
    saveDesktopPrefs();
    updateTransportToggleButtons();
    const msgs = {
      off: 'Đã tắt lặp lại',
      all: 'Đang lặp lại toàn bộ danh sách',
      one: 'Đang lặp lại 1 bài hát'
    };
    showToast(msgs[state.repeatMode]);
  }

  document.getElementById('btn-player-shuffle')?.addEventListener('click', toggleShuffleMode);
  document.getElementById('btn-bar-shuffle')?.addEventListener('click', toggleShuffleMode);
  document.getElementById('btn-player-repeat')?.addEventListener('click', cycleRepeatMode);
  document.getElementById('btn-bar-repeat')?.addEventListener('click', cycleRepeatMode);

  function wireSeekSlider(sliderEl, fillElId) {
    if (!sliderEl) return;
    sliderEl.addEventListener('mousedown', () => { sliderEl.__dragging = true; });
    sliderEl.addEventListener('mouseup', () => { sliderEl.__dragging = false; });
    sliderEl.addEventListener('input', () => {
      const pct = Number(sliderEl.value) / 10;
      const fill = document.getElementById(fillElId);
      if (fill) fill.style.width = `${pct}%`;
    });
    sliderEl.addEventListener('change', () => {
      sliderEl.__dragging = false;
      if (state.duration > 0) {
        seekToSeconds((Number(sliderEl.value) / 1000) * state.duration);
      }
    });
  }
  wireSeekSlider(document.getElementById('player-seek-slider'), 'apk-progress-pill-fill');
  wireSeekSlider(document.getElementById('bar-seek-slider'), 'bar-progress-fill');

  function toggleLikeTrack(track) {
    const t = track || state.currentTrack;
    if (!t) return;
    const exists = isLiked(t.id);
    if (exists) {
      state.likedTracks = state.likedTracks.filter(x => x.id !== t.id);
      showToast('Đã xóa khỏi bài hát yêu thích');
    } else {
      state.likedTracks.unshift(t);
      showToast('Đã thêm vào bài hát yêu thích');
    }
    storage.set('mochy_liked_v2', state.likedTracks);
    updatePlayerUI();
    renderLibraryAll();
  }

  document.getElementById('btn-player-like')?.addEventListener('click', () => toggleLikeTrack(state.currentTrack));
  document.getElementById('btn-bar-like')?.addEventListener('click', () => toggleLikeTrack(state.currentTrack));
  document.getElementById('btn-bar-eq')?.addEventListener('click', () => {
    closeFullPlayerSheet();
    switchTab('profile', { settingsOpen: true, settingsSubtab: 'audiolab' });
  });

  // ==================== 3-DOT (⋯) PLAYER MENU SHEET & SHARE SHEET ====================
  function openPlayerMenuSheet(track) {
    const target = track || state.currentTrack;
    if (!target) {
      showToast('Hãy chọn một bài hát trước');
      return;
    }
    state.menuTargetTrack = target;
    document.getElementById('menu-like-label').textContent = isLiked(target.id)
      ? 'Xóa khỏi bài hát yêu thích'
      : 'Thêm vào bài hát yêu thích';
    applyPlayerCoverSettings();
    document.getElementById('sheet-player-menu').style.display = 'flex';
  }

  function openShareSongSheet(track) {
    const target = track || state.menuTargetTrack || state.currentTrack;
    if (!target) {
      showToast('Hãy chọn một bài hát để chia sẻ');
      return;
    }
    state.menuTargetTrack = target;
    document.getElementById('sheet-player-menu').style.display = 'none';
    document.getElementById('share-preview-cover').src = target.thumbnail || 'assets/icons/mochy_play_dark.png';
    document.getElementById('share-preview-title').textContent = target.title || 'Mochy Music';
    document.getElementById('share-preview-artist').textContent = target.artist || 'Nghệ sĩ';
    document.getElementById('share-lyrics-title').textContent = target.title || 'Lời bài hát';

    const snippet = state.lyrics.synced?.length
      ? state.lyrics.synced.slice(0, 4).map(l => l.text).join('\n')
      : (state.lyrics.plain ? state.lyrics.plain.slice(0, 140) : `🎵 ${target.title} — ${target.artist}`);
    document.getElementById('share-lyrics-snippet').textContent = snippet;

    document.getElementById('sheet-share-song').style.display = 'flex';
  }

  document.getElementById('btn-mini-more')?.addEventListener('click', () => openPlayerMenuSheet(state.currentTrack));
  document.getElementById('btn-bar-more')?.addEventListener('click', () => openPlayerMenuSheet(state.currentTrack));
  document.getElementById('btn-player-more')?.addEventListener('click', () => openPlayerMenuSheet(state.currentTrack));
  document.getElementById('btn-player-chevron-menu')?.addEventListener('click', () => openPlayerMenuSheet(state.currentTrack));

  ['sheet-player-menu', 'sheet-share-song', 'sheet-about-app', 'sheet-ota-update', 'sheet-mochy-dialog', 'sheet-pick-playlist', 'sheet-listening-stats'].forEach(id => {
    const el = document.getElementById(id);
    el?.addEventListener('click', (e) => {
      if (e.target === el) {
        if (id === 'sheet-mochy-dialog') closeMochyDialog(null);
        else el.style.display = 'none';
      }
    });
  });

  document.getElementById('menu-act-radio')?.addEventListener('click', () => {
    const t = state.menuTargetTrack || state.currentTrack;
    document.getElementById('sheet-player-menu').style.display = 'none';
    if (t) {
      playTrackFromList(t, state.queue);
      showToast(`Đang phát Radio theo "${t.title}"`);
    }
  });
  document.getElementById('menu-act-playlist')?.addEventListener('click', () => {
    const t = state.menuTargetTrack || state.currentTrack;
    document.getElementById('sheet-player-menu').style.display = 'none';
    if (t) openPickPlaylistSheet(t);
  });
  document.getElementById('menu-act-download')?.addEventListener('click', () => {
    const t = state.menuTargetTrack || state.currentTrack;
    document.getElementById('sheet-player-menu').style.display = 'none';
    if (t) {
      addTrackToLibrary(t);
      showToast(`Đã lưu "${t.title}" vào thư viện`);
    }
  });
  document.getElementById('menu-act-video')?.addEventListener('click', () => {
    const t = state.menuTargetTrack || state.currentTrack;
    document.getElementById('sheet-player-menu').style.display = 'none';
    if (t && (t.videoId || t.id)) {
      api.openExternal(`https://music.youtube.com/watch?v=${encodeURIComponent(t.videoId || t.id)}`);
    }
  });
  document.getElementById('menu-act-sleeptimer')?.addEventListener('click', () => {
    const options = [0, 15, 30, 45, 60];
    const idx = options.indexOf(state.sleepTimerMinutes);
    state.sleepTimerMinutes = options[(idx + 1) % options.length];
    clearTimeout(state.sleepTimerTimeout);
    const lbl = document.getElementById('menu-sleeptimer-label');
    if (state.sleepTimerMinutes > 0) {
      lbl.textContent = `Hẹn giờ tắt nhạc (${state.sleepTimerMinutes} phút)`;
      state.sleepTimerTimeout = setTimeout(() => {
        if (state.isPlaying) togglePlayPause();
        showToast('Đã tự động dừng phát nhạc theo hẹn giờ');
      }, state.sleepTimerMinutes * 60000);
      showToast(`Đã hẹn giờ tắt nhạc sau ${state.sleepTimerMinutes} phút`);
    } else {
      lbl.textContent = 'Hẹn giờ tắt nhạc';
      showToast('Đã tắt hẹn giờ ngủ');
    }
  });
  document.getElementById('menu-act-speed')?.addEventListener('click', () => {
    const speeds = [0.75, 1.0, 1.25, 1.5];
    const idx = speeds.indexOf(state.playbackSpeed);
    state.playbackSpeed = speeds[(idx + 1) % speeds.length];
    localAudio.playbackRate = state.playbackSpeed;
    api.playerControl('speed', state.playbackSpeed);
    document.getElementById('menu-speed-label').textContent = `Tốc độ phát và cao độ (${state.playbackSpeed}x)`;
    showToast(`Tốc độ phát: ${state.playbackSpeed}x`);
  });
  document.getElementById('menu-act-eq')?.addEventListener('click', () => {
    document.getElementById('sheet-player-menu').style.display = 'none';
    closeFullPlayerSheet();
    switchTab('profile', { settingsOpen: true, settingsSubtab: 'audiolab' });
  });
  document.getElementById('menu-act-like')?.addEventListener('click', () => {
    toggleLikeTrack(state.menuTargetTrack || state.currentTrack);
    document.getElementById('sheet-player-menu').style.display = 'none';
  });
  document.getElementById('menu-act-addlib')?.addEventListener('click', () => {
    const t = state.menuTargetTrack || state.currentTrack;
    if (t) {
      addTrackToLibrary(t);
      showToast(`Đã thêm "${t.title}" vào thư viện`);
    }
    document.getElementById('sheet-player-menu').style.display = 'none';
  });
  document.getElementById('menu-act-share')?.addEventListener('click', () => {
    openShareSongSheet(state.menuTargetTrack || state.currentTrack);
  });

  function getTrackUrl(t) {
    if (!t) return 'https://github.com/buiduchuy2010qn-prog/Mochy-Music';
    if (t.source === 'local') return t.filePath || 'Nhạc trên máy';
    return `https://music.youtube.com/watch?v=${encodeURIComponent(t.videoId || t.id)}`;
  }

  document.getElementById('share-opt-card')?.addEventListener('click', () => {
    const t = state.menuTargetTrack || state.currentTrack;
    if (!t) return;
    const text = `🎵 ${t.title} — ${t.artist}\nNghe trên Mochy Music: ${getTrackUrl(t)}`;
    navigator.clipboard.writeText(text);
    document.getElementById('sheet-share-song').style.display = 'none';
    showToast('Đã sao chép thẻ chia sẻ bài hát vào bộ nhớ tạm!');
  });
  document.getElementById('share-opt-lyrics')?.addEventListener('click', () => {
    const t = state.menuTargetTrack || state.currentTrack;
    if (!t) return;
    const snippet = document.getElementById('share-lyrics-snippet')?.textContent || '';
    const text = `🎤 "${snippet}"\n— ${t.title} (${t.artist})\n${getTrackUrl(t)}`;
    navigator.clipboard.writeText(text);
    document.getElementById('sheet-share-song').style.display = 'none';
    showToast('Đã sao chép lời bài hát & liên kết để chia sẻ!');
  });
  document.getElementById('share-opt-link')?.addEventListener('click', () => {
    const t = state.menuTargetTrack || state.currentTrack;
    if (!t) return;
    navigator.clipboard.writeText(getTrackUrl(t));
    document.getElementById('sheet-share-song').style.display = 'none';
    showToast('Đã sao chép liên kết YouTube Music!');
  });
  document.getElementById('btn-close-share-sheet')?.addEventListener('click', () => {
    document.getElementById('sheet-share-song').style.display = 'none';
  });

  // ==================== ABOUT & OTA UPDATE SHEETS ====================
  document.getElementById('btn-close-about-sheet')?.addEventListener('click', () => {
    document.getElementById('sheet-about-app').style.display = 'none';
  });
  document.getElementById('btn-about-open-github')?.addEventListener('click', () => {
    api.openExternal('https://github.com/buiduchuy2010qn-prog/Mochy-Music');
  });
  document.getElementById('btn-settings-open-releases')?.addEventListener('click', () => {
    api.openExternal('https://github.com/buiduchuy2010qn-prog/Mochy-Music/releases');
  });

  async function runOtaCheck(showIfUpToDate) {
    const res = await api.checkUpdate();
    if (res && res.status === 'available') {
      state.latestOtaRelease = res;
      document.getElementById('ota-sheet-title').textContent = res.title || `Mochy Music v${res.latestVersion}`;
      document.getElementById('ota-sheet-sub').textContent = `Phiên bản mới: ${res.latestVersion} • Hiện tại: ${res.currentVersion}`;
      const rawBody = (res.body || 'Bản cập nhật mới cải thiện hiệu năng và giao diện.')
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
      document.getElementById('ota-sheet-notes').textContent = rawBody;
      document.getElementById('sheet-ota-update').style.display = 'flex';
    } else if (res && res.status === 'error') {
      if (showIfUpToDate) showToast('Không thể kiểm tra cập nhật — kiểm tra kết nối mạng rồi thử lại');
    } else if (showIfUpToDate) {
      showToast(`Bạn đang dùng phiên bản mới nhất (${state.appInfo.version})`);
    }
  }

  document.getElementById('btn-about-check-ota')?.addEventListener('click', () => {
    document.getElementById('sheet-about-app').style.display = 'none';
    runOtaCheck(true);
  });
  document.getElementById('btn-settings-check-ota')?.addEventListener('click', () => runOtaCheck(true));
  document.getElementById('btn-ota-later')?.addEventListener('click', () => {
    document.getElementById('sheet-ota-update').style.display = 'none';
  });
  document.getElementById('btn-ota-install-now')?.addEventListener('click', async () => {
    if (!state.latestOtaRelease) return;
    document.getElementById('ota-progress-box').style.display = 'block';
    document.getElementById('btn-ota-install-now').disabled = true;
    const result = await api.downloadAndInstallUpdate(state.latestOtaRelease);
    if (result && result.ok === false) {
      document.getElementById('btn-ota-install-now').disabled = false;
      document.getElementById('ota-progress-box').style.display = 'none';
      showToast(result.message || 'Tải bản cập nhật thất bại, hãy thử lại');
    }
  });

  api.onOtaProgress((data) => {
    const bar = document.getElementById('ota-sheet-progress-bar');
    const txt = document.getElementById('ota-sheet-progress-text');
    if (bar) bar.style.width = `${data.percent || 0}%`;
    if (txt) txt.textContent = `Đang tải bản cập nhật... ${data.percent || 0}%`;
  });

  // ==================== MEDIA KEYS, CLI COMMANDS & OPENED FILES ====================
  api.onMediaKey((payload) => {
    if (typeof payload === 'string') {
      if (payload === 'toggle') togglePlayPause();
      else if (payload === 'play' && !state.isPlaying) togglePlayPause();
      else if (payload === 'pause' && state.isPlaying) togglePlayPause();
      else if (payload === 'next') playNext(false);
      else if (payload === 'prev') playPrev();
    } else if (payload && typeof payload === 'object') {
      if (payload.type === 'seekTo' && typeof payload.time === 'number') {
        seekToSeconds(payload.time);
      } else if (payload.type === 'seekDelta' && typeof payload.delta === 'number') {
        seekToSeconds(state.currentTime + payload.delta);
      }
    }
  });

  api.onAppCommand((cmd) => {
    if (cmd === 'search') jumpToSearchAndFocus();
  });

  function applyOpenedOrDroppedPayload(payload, autoPlayFirstAudio = true) {
    if (!payload) return;
    const audioTracks = Array.isArray(payload.audioTracks) ? payload.audioTracks : [];
    const playlists = Array.isArray(payload.playlists) ? payload.playlists : [];
    const errors = Array.isArray(payload.errors) ? payload.errors : [];

    if (playlists.length > 0) {
      playlists.forEach(importParsedPlaylistObject);
    }
    if (audioTracks.length > 0) {
      audioTracks.forEach(t => {
        if (!state.localTracks.some(x => x.id === t.id)) state.localTracks.unshift(t);
      });
      storage.set('mochy_local_v2', state.localTracks);
      renderLibraryAll();
      if (autoPlayFirstAudio) {
        playTrackFromList(audioTracks[0], audioTracks);
      } else {
        showToast(`Đã thêm ${audioTracks.length} bài hát từ máy tính`);
      }
    }
    if (errors.length > 0) {
      showToast(errors[0]);
    }
  }

  api.onOpenedLocalFiles((payload) => applyOpenedOrDroppedPayload(payload, true));

  // ==================== DRAG & DROP FILES (.mp3, .flac, .mochypl) ====================
  let dragDepth = 0;
  function setDropOverlay(visible) {
    const ov = document.getElementById('mochy-drop-overlay');
    if (ov) ov.style.display = visible ? 'flex' : 'none';
  }

  window.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer || !e.dataTransfer.types || !Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    dragDepth += 1;
    setDropOverlay(true);
  });
  window.addEventListener('dragover', (e) => {
    if (!e.dataTransfer || !e.dataTransfer.types || !Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });
  window.addEventListener('dragleave', (e) => {
    if (!e.dataTransfer || !e.dataTransfer.types || !Array.from(e.dataTransfer.types).includes('Files')) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) setDropOverlay(false);
  });
  window.addEventListener('drop', async (e) => {
    if (!e.dataTransfer?.files?.length) return;
    e.preventDefault();
    dragDepth = 0;
    setDropOverlay(false);
    const paths = Array.from(e.dataTransfer.files).map(f => api.getFilePath(f)).filter(Boolean);
    if (!paths.length) return;
    const parsed = await api.parseDroppedPaths(paths);
    applyOpenedOrDroppedPayload(parsed, !state.isPlaying);
  });

  // ==================== WINDOWS KEYBOARD SHORTCUTS & MOUSE BACK/FORWARD ====================
  window.addEventListener('mouseup', (e) => {
    if (e.button === 3) {
      e.preventDefault();
      navigateBack();
    } else if (e.button === 4) {
      e.preventDefault();
      navigateForward();
    }
  });

  document.addEventListener('keydown', (e) => {
    const activeEl = document.activeElement;
    const isTyping = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable);
    const isRange = activeEl && activeEl.tagName === 'INPUT' && activeEl.type === 'range';

    if (e.key === 'Escape') {
      const ctx = document.getElementById('mochy-context-menu');
      if (ctx && ctx.style.display !== 'none') {
        hideContextMenu();
        return;
      }
      const openModal = ['sheet-mochy-dialog', 'sheet-pick-playlist', 'sheet-share-song', 'sheet-player-menu', 'sheet-about-app', 'sheet-ota-update', 'sheet-listening-stats']
        .find(id => {
          const el = document.getElementById(id);
          return el && el.style.display !== 'none';
        });
      if (openModal) {
        if (openModal === 'sheet-mochy-dialog') closeMochyDialog(null);
        else document.getElementById(openModal).style.display = 'none';
        return;
      }
      const playerSheet = document.getElementById('mochy-player-sheet');
      if (playerSheet && playerSheet.style.display !== 'none') {
        closeFullPlayerSheet();
        return;
      }
      if (state.sidePanelMode) {
        setSidePanelMode(null);
        return;
      }
      if (isTyping && activeEl.id === 'search-input') {
        activeEl.blur();
      }
      return;
    }

    if (e.altKey && e.key === 'ArrowLeft') {
      e.preventDefault();
      navigateBack();
      return;
    }
    if (e.altKey && e.key === 'ArrowRight') {
      e.preventDefault();
      navigateForward();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'k' || e.key.toLowerCase() === 'f')) {
      e.preventDefault();
      jumpToSearchAndFocus();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      state.sidebarCollapsed = !state.sidebarCollapsed;
      saveDesktopPrefs();
      applyDesktopLayout();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      if (document.getElementById('mochy-player-sheet')?.style.display !== 'none') {
        document.getElementById('tab-btn-lyrics')?.click();
      } else {
        setSidePanelMode(state.sidePanelMode === 'lyrics' ? null : 'lyrics');
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'q') {
      e.preventDefault();
      api.windowControl('quit');
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'q') {
      e.preventDefault();
      if (document.getElementById('mochy-player-sheet')?.style.display !== 'none') {
        document.getElementById('tab-btn-queue')?.click();
      } else {
        setSidePanelMode(state.sidePanelMode === 'queue' ? null : 'queue');
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && ['1', '2', '3', '4'].includes(e.key)) {
      e.preventDefault();
      const map = { '1': 'home', '2': 'search', '3': 'library', '4': 'profile' };
      closeFullPlayerSheet();
      switchTab(map[e.key], { settingsOpen: false });
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowRight') {
      e.preventDefault();
      playNext(false);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowLeft') {
      e.preventDefault();
      playPrev();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowUp') {
      e.preventDefault();
      setVolumeLevel(state.volume + 0.05);
      showToast(`Âm lượng: ${Math.round(state.volume * 100)}%`);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowDown') {
      e.preventDefault();
      setVolumeLevel(state.volume - 0.05);
      showToast(`Âm lượng: ${Math.round(state.volume * 100)}%`);
      return;
    }
    if (e.key === 'F11') {
      e.preventDefault();
      toggleFullPlayerSheet();
      return;
    }

    if (isTyping && !isRange) return;

    if (e.code === 'Space' && (!activeEl || activeEl.tagName !== 'BUTTON')) {
      e.preventDefault();
      togglePlayPause();
    } else if (e.key === '/') {
      e.preventDefault();
      jumpToSearchAndFocus();
    } else if (e.key.toLowerCase() === 'm') {
      e.preventDefault();
      document.getElementById('btn-bar-mute')?.click();
    } else if (e.key.toLowerCase() === 'l' && !e.ctrlKey) {
      e.preventDefault();
      setSidePanelMode(state.sidePanelMode === 'lyrics' ? null : 'lyrics');
    } else if (e.key.toLowerCase() === 'q' && !e.ctrlKey) {
      e.preventDefault();
      setSidePanelMode(state.sidePanelMode === 'queue' ? null : 'queue');
    } else if (e.key.toLowerCase() === 'f' && !e.ctrlKey) {
      e.preventDefault();
      toggleFullPlayerSheet();
    } else if (e.key === 'ArrowRight' && !isRange) {
      e.preventDefault();
      seekToSeconds(state.currentTime + 5);
    } else if (e.key === 'ArrowLeft' && !isRange) {
      e.preventDefault();
      seekToSeconds(Math.max(0, state.currentTime - 5));
    }
  });

  // ==================== INITIALIZATION ====================
  async function init() {
    try {
      const info = await api.getAppInfo();
      if (info && info.version) {
        state.appInfo = info;
        document.getElementById('window-version-pill').textContent = `Mochy Music v${info.version}`;
        document.getElementById('profile-version-number').textContent = info.version;
        document.getElementById('settings-ota-ver').textContent = info.version;
        document.getElementById('sidebar-profile-ver').textContent = `v${info.version} • Windows`;
        document.getElementById('about-sheet-version').textContent = `Phiên bản v${info.version} (build#${info.buildNumber}) • GPL-3.0`;
      }
      const wPrefs = await api.getWindowPrefs();
      if (wPrefs) {
        state.winPrefs = {
          closeToTray: wPrefs.closeToTray !== false,
          globalMediaKeys: !!wPrefs.globalMediaKeys
        };
      }
    } catch (_) {}

    applyDesktopLayout();
    syncWindowsPrefsUI();
    syncVolumeUI();
    renderProfileUI();
    renderLogoMoiGrid();
    applyBlurState();
    applyPlayerCoverSettings();
    syncEqUI();
    renderMoodGrid();
    renderRecentSection();
    renderSidebarPlaylists();
    renderLibraryAll();
    updatePlayerUI();
    renderQueueList();
    if (state.sidePanelMode) setSidePanelMode(state.sidePanelMode);
    pushNavHistory(captureNavSnapshot());

    const savedIcon = LOGO_MOI_ICONS.find(x => x.id === state.profile.appIconId);
    if (savedIcon) api.setAppIcon(savedIcon.file);

    await loadHomeGenre('vpop');
    setTimeout(() => runOtaCheck(false), 1800);
  }

  init();
})();
