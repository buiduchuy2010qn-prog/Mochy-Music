const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const {
  parseFullVersion,
  compareVersions,
  selectDesktopReleaseUpdate,
  clampWindowBounds,
  expandCloudThumbUrl,
  compactCloudThumbUrl,
  encodePlaylistCode,
  decodePlaylistCode,
  encodeMochyPlFileBuffer,
  decodeMochyPlFileBuffer,
  classifyDroppedPaths,
  parseLrcText,
  parseSmartTrackQueries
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
