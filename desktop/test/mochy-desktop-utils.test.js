const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const {
  foldComparableText,
  parseFullVersion,
  compareVersions,
  selectDesktopReleaseUpdate,
  clampWindowBounds,
  computeMaximizedInsets,
  shouldHideToTrayOnClose,
  expandCloudThumbUrl,
  compactCloudThumbUrl,
  encodePlaylistCode,
  decodePlaylistCode,
  encodeMochyPlFileBuffer,
  decodeMochyPlFileBuffer,
  classifyDroppedPaths,
  parseLrcText,
  parseSmartTrackQueries,
  isTitleAndArtistMatch,
  filterAndPickSimpMusicItem,
  parseYouLyPlusResponse,
  pickBestLrcLibItem,
  computeMvIntroOffsetSec,
  shiftSyncedLyrics
} = require('../lib/mochy-desktop-utils');

test('parseFullVersion and compareVersions parse tags and builds accurately', () => {
  const v1 = parseFullVersion('Mochy-Music-v12.3.3-Windows-x64-Setup.exe');
  assert.equal(v1.major, 12);
  assert.equal(v1.minor, 3);
  assert.equal(v1.patch, 3);

  const v2 = parseFullVersion('v12.3.2-b1302');
  assert.equal(v2.buildNumber, 1302);
  assert.ok(compareVersions(v1, v2) > 0);
});

test('selectDesktopReleaseUpdate ignores Android-only releases carrying older exe assets', () => {
  const releases = [
    {
      draft: false,
      prerelease: false,
      name: 'Mochy Music v12.3.2 (build#1302)',
      tag_name: 'v12.3.2-b1302',
      assets: [
        { name: 'Mochy-Music-v12.3.2-vi-arm64.apk', browser_download_url: 'https://example/arm64.apk' },
        { name: 'Mochy-Music-v9.9.0-Windows-x64-Setup.exe', browser_download_url: 'https://example/old-setup.exe' }
      ]
    }
  ];
  assert.equal(selectDesktopReleaseUpdate(releases, 'win32', '12.3.3'), null);
  assert.equal(selectDesktopReleaseUpdate(releases, 'win32', '9.9.0'), null);

  const withNewWin = [
    {
      draft: false,
      prerelease: false,
      name: 'Mochy Music v12.4.0',
      tag_name: 'v12.4.0-b1310',
      assets: [
        { name: 'Mochy-Music-v12.4.0-Windows-x64-Portable.exe', browser_download_url: 'https://example/portable.exe' },
        { name: 'Mochy-Music-v12.4.0-Windows-x64-Setup.exe', browser_download_url: 'https://example/setup.exe' }
      ]
    },
    ...releases
  ];
  const picked = selectDesktopReleaseUpdate(withNewWin, 'win32', '12.3.3');
  assert.ok(picked);
  assert.equal(picked.latestVersion, '12.4.0');
  assert.equal(picked.matchedAsset.name, 'Mochy-Music-v12.4.0-Windows-x64-Setup.exe');
});

test('clampWindowBounds preserves valid multi-monitor bounds and rescues off-screen windows', () => {
  const workAreas = [
    { x: 0, y: 0, width: 1920, height: 1040 },
    { x: 1920, y: 0, width: 1920, height: 1040 }
  ];

  const valid = clampWindowBounds({ x: 2050, y: 80, width: 1200, height: 800, isMaximized: false }, workAreas);
  assert.equal(valid.x, 2050);
  assert.equal(valid.y, 80);
  assert.equal(valid.width, 1200);

  // Simulate unplugging the second monitor -> single primary workArea
  const rescued = clampWindowBounds({ x: 2400, y: 120, width: 1280, height: 840, isMaximized: true }, [workAreas[0]]);
  assert.ok(rescued.x >= 0 && rescued.x < 1920);
  assert.ok(rescued.y >= 0 && rescued.y < 1040);
  assert.equal(rescued.isMaximized, true);

  // Enforces minimum dimensions
  const tooSmall = clampWindowBounds({ width: 320, height: 240 }, [workAreas[0]]);
  assert.equal(tooSmall.width, 960);
  assert.equal(tooSmall.height, 640);
});

test('encodePlaylistCode and decodePlaylistCode round-trip Vietnamese tracks and expand ~yv thumbs', () => {
  const code = encodePlaylistCode({
    name: 'Nhạc Chill Cuối Tuần',
    description: 'Đồng bộ Windows & Android',
    tracks: [
      {
        id: 'abPmZCZZrFA',
        title: 'Chúng Ta Của Hiện Tại',
        artist: 'Sơn Tùng M-TP',
        durationText: '5:02',
        thumbnail: 'https://i.ytimg.com/vi/abPmZCZZrFA/hqdefault.jpg',
        source: 'youtube'
      },
      {
        id: 'local:C:\\Music\\demo.mp3',
        title: 'Local Only File',
        artist: 'Me',
        source: 'local'
      }
    ]
  });

  assert.ok(code.startsWith('mochypl1:'));
  const decoded = decodePlaylistCode(`Chia sẻ từ Mochy: ${code}`);
  assert.equal(decoded.name, 'Nhạc Chill Cuối Tuần');
  assert.equal(decoded.tracks.length, 1);
  assert.equal(decoded.tracks[0].id, 'abPmZCZZrFA');
  assert.equal(decoded.tracks[0].durationText, '5:02');
  assert.equal(decoded.tracks[0].thumbnail, 'https://i.ytimg.com/vi/abPmZCZZrFA/hqdefault.jpg');

  // Compact Android ~yv/ token expansion
  assert.equal(expandCloudThumbUrl(compactCloudThumbUrl('https://i.ytimg.com/vi/xyz/hqdefault.jpg')), 'https://i.ytimg.com/vi/xyz/hqdefault.jpg');

  // Local-only playlists reject cleanly
  assert.throws(() => encodePlaylistCode({
    name: 'Only Local',
    tracks: [{ id: 'local:a.mp3', title: 'A', source: 'local' }]
  }), /nhạc nội bộ/);

  // Corrupt payload rejects cleanly
  assert.throws(() => decodePlaylistCode('invalid-text'));
});

test('.mochypl file buffer round-trip matches Android single-playlist format', () => {
  const buf = encodeMochyPlFileBuffer({
    name: 'Playlist Desktop',
    tracks: [
      { id: 'FN7ALfpGxiI', title: 'Nơi Này Có Anh', artist: 'Sơn Tùng M-TP', durationText: '4:20', source: 'youtube' }
    ]
  });
  const json = JSON.parse(zlib.gunzipSync(buf).toString('utf8'));
  assert.equal(json.format, 'mochy-single-playlist');
  assert.equal(json.version, 1);

  const decoded = decodeMochyPlFileBuffer(buf);
  assert.equal(decoded.name, 'Playlist Desktop');
  assert.equal(decoded.tracks[0].id, 'FN7ALfpGxiI');
});

test('parseLrcText, parseSmartTrackQueries, and classifyDroppedPaths work cleanly', () => {
  const synced = parseLrcText('[00:12.50] Dòng một\n[01:05.00] Dòng hai');
  assert.equal(synced.length, 2);
  assert.equal(synced[0].time, 12.5);
  assert.equal(synced[1].text, 'Dòng hai');

  const q = parseSmartTrackQueries({ title: 'Bắc Bling (Official MV) | Hòa Minzy', artist: 'Hòa Minzy Official' });
  assert.ok(q.candidates.length > 0);
  assert.ok(!q.songClean.includes('Official MV'));

  const dropped = classifyDroppedPaths([
    'C:\\Music\\Sơn Tùng - Cơn Mưa Ngang Qua.flac',
    'C:\\Playlists\\chill.mochypl',
    'C:\\Docs\\readme.txt'
  ]);
  assert.equal(dropped.audioTracks.length, 1);
  assert.equal(dropped.audioTracks[0].ext, 'FLAC');
  assert.equal(dropped.playlistFiles.length, 1);
});

test('parseSmartTrackQueries preserves stylized parens, splits dual stage names & flags MV', () => {
  const mv = parseSmartTrackQueries({
    title: '(S)TRONG Trọng Hiếu - Kho Báu | Official Music Video',
    artist: 'Trong Hieu Official'
  });
  assert.equal(mv.songClean, 'Kho Báu');
  assert.equal(mv.isMusicVideo, true);
  assert.ok(mv.artistAliases.includes('(S)TRONG'));
  assert.ok(mv.artistAliases.includes('Trọng Hiếu'));
  assert.ok(mv.artistAliases.some(a => foldComparableText(a) === 'trong hieu'));
  assert.ok(mv.candidates.some(c => c === 'Kho Báu (S)TRONG'));
  assert.ok(mv.candidates.some(c => c === 'Kho Báu Trọng Hiếu'));

  // Non-Latin titles (Japanese/Korean) remain intact under foldComparableText comparison
  const jp = parseSmartTrackQueries({ title: 'YOASOBI - 夜に駆ける (Official Music Video)', artist: 'Ayase / YOASOBI' });
  assert.equal(jp.songClean, '夜に駆ける');
  assert.equal(isTitleAndArtistMatch('夜に駆ける', 'YOASOBI', jp).bothOk, true);
});

test('filterAndPickSimpMusicItem rejects poisoned wrong-duration rap entry and accepts real match', () => {
  const mvQuery = parseSmartTrackQueries({
    title: '(S)TRONG Trọng Hiếu - Kho Báu | Official Music Video',
    artist: 'Trong Hieu Official'
  });
  const poisonedSimpItems = [
    {
      id: '6af07e5f000897b4061a',
      videoId: 'nVOgLUHhfGA',
      durationSeconds: 183,
      syncedLyrics: '[00:20.42] Uh, hay ơi là hay, bật beat lên, cậu thích cậu rap luôn\n[00:24.10] Siêu bảnh, siêu chảnh',
      plainLyrics: 'Uh, hay ơi là hay...'
    }
  ];
  // Playing 4:13 MV (253s): 183s rap entry MUST be rejected
  assert.equal(filterAndPickSimpMusicItem(poisonedSimpItems, 253, mvQuery), null);
  // Playing 3:17 Studio Track (197s): 183s entry differs by 14s (> 10s), ALSO rejected
  assert.equal(filterAndPickSimpMusicItem(poisonedSimpItems, 197, mvQuery), null);

  // Valid SimpMusic entry on studio videoId PY57M4FN5pE (196s vs 197s track)
  const validItems = [
    {
      videoId: 'PY57M4FN5pE',
      songTitle: 'Kho Báu',
      artistName: '(S)TRONG',
      durationSeconds: 196,
      syncedLyrics: '[00:11.76] Anh vẫn thường ngủ quên trong những nghĩ suy chưa vội tan\n[00:14.80] Mình từng là hai sinh linh\n[00:18.10] Thế nhưng trời mang giấu em'
    }
  ];
  const picked = filterAndPickSimpMusicItem(validItems, 197, mvQuery);
  assert.ok(picked);
  assert.equal(picked.provider, 'SimpMusic');
  assert.equal(picked.synced.length, 3);
});

test('parseYouLyPlusResponse extracts word-by-word karaoke syllabus timings cleanly', () => {
  const q = parseSmartTrackQueries({
    title: '(S)TRONG Trọng Hiếu - Kho Báu | Official Music Video',
    artist: 'Trong Hieu Official'
  });
  const sample = {
    type: 'Word',
    metadata: { title: 'Kho Báu', artist: '(S)TRONG', totalDuration: '3:16.753' },
    lyrics: [
      {
        time: 11765,
        duration: 2885,
        text: 'Anh vẫn thường ngủ quên',
        syllabus: [
          { time: 11765, duration: 221, text: 'Anh ' },
          { time: 11986, duration: 300, text: 'vẫn ' },
          { time: 12286, duration: 400, text: 'thường ' },
          { time: 12686, duration: 450, text: 'ngủ ' },
          { time: 13136, duration: 1514, text: 'quên' }
        ]
      }
    ]
  };
  const parsed = parseYouLyPlusResponse(sample, q);
  assert.ok(parsed);
  assert.equal(parsed.provider, 'YouLyPlus');
  assert.equal(parsed.hasWordSync, true);
  assert.equal(parsed.durationSec, 197);
  assert.equal(parsed.synced[0].time, 11.765);
  assert.equal(parsed.synced[0].words.length, 5);
  assert.equal(parsed.synced[0].words.map(w => w.text).join(''), 'Anh vẫn thường ngủ quên');
});

test('pickBestLrcLibItem rejects wrong-artist same-title songs and picks matching entry', () => {
  const q = parseSmartTrackQueries({
    title: '(S)TRONG Trọng Hiếu - Kho Báu | Official Music Video',
    artist: 'Trong Hieu Official'
  });
  const items = [
    {
      id: 999,
      trackName: 'Kho Báu',
      artistName: 'Ca Sĩ Lạ Không Liên Quan',
      duration: 250,
      syncedLyrics: '[00:10.00] Lời bài hát hoàn toàn sai ca sĩ\n[00:14.00] Dòng hai\n[00:18.00] Dòng ba'
    },
    {
      id: 33358657,
      trackName: 'Kho Báu (with Rhymastic)',
      artistName: 'Trọng Hiếu',
      duration: 218,
      syncedLyrics: '[00:11.26] Anh vẫn thường ngủ quên\n[00:14.22] Mình từng là hai sinh linh\n[00:17.06] Thế nhưng trời mang giấu em'
    }
  ];
  const best = pickBestLrcLibItem(items, 253, q);
  assert.ok(best);
  assert.equal(best.artistName, 'Trọng Hiếu');
  assert.ok(best.synced[0].text.includes('Anh vẫn thường ngủ quên'));
});

test('computeMvIntroOffsetSec and shiftSyncedLyrics align studio lyrics onto MV acting intro', () => {
  const studioLyrics = {
    provider: 'YouLyPlus',
    durationSec: 197,
    hasWordSync: true,
    synced: [
      { time: 11.76, endTime: 14.6, text: 'Anh vẫn thường ngủ quên', words: [{ time: 11.76, endTime: 12.1, text: 'Anh ' }] },
      { time: 14.8, endTime: 17.5, text: 'Mình từng là hai sinh linh', words: [{ time: 14.8, endTime: 15.2, text: 'Mình ' }] },
      { time: 18.1, endTime: 21.0, text: 'Thế nhưng trời mang giấu em', words: [{ time: 18.1, endTime: 18.6, text: 'Thế ' }] }
    ]
  };
  const sponsorSegments = [
    { category: 'music_offtopic', segment: [0, 35.233] },
    { category: 'outro', segment: [231.322, 253.209] }
  ];

  // MV (253s) with 197s lyrics shifts forward by +35.23s
  const mvOffset = computeMvIntroOffsetSec({
    trackDurationSec: 253,
    lyricsDurationSec: 197,
    isMusicVideo: true,
    sponsorSegments,
    captionCues: [],
    syncedLines: studioLyrics.synced
  });
  assert.equal(mvOffset, 35.23);

  const shifted = shiftSyncedLyrics(studioLyrics, mvOffset);
  assert.equal(shifted.autoOffsetSec, 35.23);
  assert.ok(Math.abs(shifted.synced[0].time - 46.99) < 0.02);
  assert.ok(Math.abs(shifted.synced[0].words[0].time - 46.99) < 0.02);

  // Studio track (197s) with 197s lyrics MUST NOT double-shift
  const studioOffset = computeMvIntroOffsetSec({
    trackDurationSec: 197,
    lyricsDurationSec: 197,
    isMusicVideo: false,
    sponsorSegments,
    captionCues: [],
    syncedLines: studioLyrics.synced
  });
  assert.equal(studioOffset, 0);
});

test('computeMaximizedInsets measures Windows negative-frame overhang across DPIs', () => {
  const insets = computeMaximizedInsets(
    { x: -8, y: -8, width: 1936, height: 1056 },
    { x: 0, y: 0, width: 1920, height: 1040 }
  );
  assert.deepEqual(insets, { top: 8, right: 8, bottom: 8, left: 8 });

  const clean = computeMaximizedInsets(
    { x: 0, y: 0, width: 1920, height: 1040 },
    { x: 0, y: 0, width: 1920, height: 1040 }
  );
  assert.deepEqual(clean, { top: 0, right: 0, bottom: 0, left: 0 });
});

test('shouldHideToTrayOnClose hides only when actively playing & tray enabled', () => {
  assert.equal(shouldHideToTrayOnClose({ closeToTray: true, isQuitting: false, hasTray: true, isPlaying: true }), true);
  assert.equal(shouldHideToTrayOnClose({ closeToTray: true, isQuitting: false, hasTray: true, isPlaying: false }), false);
  assert.equal(shouldHideToTrayOnClose({ closeToTray: false, isQuitting: false, hasTray: true, isPlaying: true }), false);
  assert.equal(shouldHideToTrayOnClose({ closeToTray: true, isQuitting: true, hasTray: true, isPlaying: true }), false);
  assert.equal(shouldHideToTrayOnClose({ closeToTray: true, isQuitting: false, hasTray: false, isPlaying: true }), false);
  assert.equal(shouldHideToTrayOnClose({ closeToTray: true, isQuitting: false, hasTray: true, isPlaying: true, forceClose: true }), false);
});

test('renderer DOM IDs match app.js and files contain zero UTF-8 BOM or prompt()', () => {
  const desktopRoot = path.resolve(__dirname, '..');
  const html = fs.readFileSync(path.join(desktopRoot, 'renderer', 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(desktopRoot, 'renderer', 'app.js'), 'utf8');

  const idSet = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const staticGetById = [...appJs.matchAll(/document\.getElementById\(\s*'([^']+)'\s*\)/g)].map(m => m[1]);
  const missing = [...new Set(staticGetById)].filter(id => !idSet.has(id));
  assert.deepEqual(missing, [], `Missing HTML IDs referenced in app.js: ${missing.join(', ')}`);

  assert.equal(/\bprompt\s*\(/.test(appJs), false, 'app.js must not use unsupported browser prompt()');

  const filesToCheck = [
    'package.json',
    'main.js',
    'preload.js',
    'lib/mochy-desktop-utils.js',
    'renderer/index.html',
    'renderer/styles.css',
    'renderer/app.js'
  ];
  for (const rel of filesToCheck) {
    const raw = fs.readFileSync(path.join(desktopRoot, rel));
    assert.equal(raw[0] === 0xEF && raw[1] === 0xBB && raw[2] === 0xBF, false, `${rel} must not contain UTF-8 BOM`);
  }
});

test('lyrics scroll containers keep left glow clearance and left-anchored scale transform', () => {
  const desktopRoot = path.resolve(__dirname, '..');
  const css = fs.readFileSync(path.join(desktopRoot, 'renderer', 'styles.css'), 'utf8');

  const extractRule = (selector) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = css.match(new RegExp(`^${escaped}\\s*\\{([\\s\\S]*?)\\}`, 'm'));
    assert.ok(match, `Missing CSS rule for ${selector}`);
    return match[1];
  };

  const extractLeftPaddingPx = (ruleBody) => {
    const padLeftMatch = ruleBody.match(/padding-left:\s*([\d.]+)px/i);
    if (padLeftMatch) return Number(padLeftMatch[1]);
    const shorthandMatch = ruleBody.match(/padding:\s*([^\r\n;]+)/i);
    assert.ok(shorthandMatch, 'Missing padding declaration');
    const parts = shorthandMatch[1].trim().split(/\s+/).map(s => parseFloat(s));
    if (parts.length === 4) return parts[3];
    if (parts.length === 2 || parts.length === 3) return parts[1];
    return parts[0] || 0;
  };

  const lyricLineRule = extractRule('.lyric-line');
  assert.match(lyricLineRule, /transform-origin:\s*left\s+center\s*;/);
  assert.match(lyricLineRule, /max-width:\s*calc\(/);

  for (const selector of ['.lyrics-scroll-box', '.side-panel-scroll']) {
    const rule = extractRule(selector);
    assert.match(rule, /overflow-x:\s*hidden\s*;/, `${selector} must hide horizontal overflow cleanly`);
    const leftPad = extractLeftPaddingPx(rule);
    assert.ok(leftPad >= 12, `${selector} left padding (${leftPad}px) must be >= 12px so active glyphs and text-shadow glow never clip`);
  }
});
