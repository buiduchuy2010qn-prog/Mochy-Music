const path = require('path');
const { pathToFileURL } = require('url');
const zlib = require('zlib');

const PLAYLIST_CODE_PREFIX = 'mochypl1:';
const PLAYLIST_CODE_REGEX = /mochypl1:[A-Za-z0-9_-]{16,}/;
const SINGLE_PLAYLIST_FORMAT = 'mochy-single-playlist';
const MAX_PLAYLIST_CODE_BYTES = 2 * 1024 * 1024;
const MAX_SINGLE_PLAYLIST_BYTES = 8 * 1024 * 1024;
const AUDIO_EXTENSIONS = new Set(['.mp3', '.flac', '.wav', '.m4a', '.ogg', '.opus', '.aac']);

const CLOUD_THUMB_PREFIX_PAIRS = [
  ['https://i.ytimg.com/vi/', '~yv/'],
  ['https://lh3.googleusercontent.com/', '~lh/'],
  ['https://yt3.googleusercontent.com/', '~yt/'],
  ['https://i1.sndcdn.com/', '~sc/'],
  ['https://photo-resize-zmp3.zmdcdn.me/', '~zm/']
];

function parseFullVersion(text) {
  const raw = String(text || '');
  const semverMatch = /(\d+)\.(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(raw);
  const buildMatch = /(?:build#|-b|\(#|#|\()(\d+)\)?/i.exec(raw);
  return {
    major: semverMatch ? parseInt(semverMatch[1], 10) : 0,
    minor: semverMatch ? parseInt(semverMatch[2], 10) : 0,
    patch: semverMatch && semverMatch[3] ? parseInt(semverMatch[3], 10) : 0,
    nightly: semverMatch && semverMatch[4] ? parseInt(semverMatch[4], 10) : 0,
    buildNumber: buildMatch ? parseInt(buildMatch[1], 10) : 0
  };
}

function compareVersions(a, b) {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  if ((a.nightly || 0) !== (b.nightly || 0)) return (a.nightly || 0) - (b.nightly || 0);
  return (a.buildNumber || 0) - (b.buildNumber || 0);
}

function selectDesktopReleaseUpdate(releases, platform, installedVersionStr) {
  if (!Array.isArray(releases) || releases.length === 0) return null;
  const rawInstalled = parseFullVersion(installedVersionStr || '0.0.0');
  let newest = null;
  let newestVer = {
    major: rawInstalled.major,
    minor: rawInstalled.minor,
    patch: rawInstalled.patch,
    nightly: rawInstalled.nightly || 0,
    buildNumber: 0
  };
  let matchedAsset = null;

  for (const rel of releases) {
    if (!rel || rel.draft || rel.prerelease) continue;
    const assets = Array.isArray(rel.assets) ? rel.assets : [];
    let candidateAsset = null;
    if (platform === 'win32') {
      candidateAsset =
        assets.find(a => /setup.*\.exe$/i.test(a?.name || '')) ||
        assets.find(a => /\.exe$/i.test(a?.name || ''));
    } else if (platform === 'linux') {
      candidateAsset =
        assets.find(a => /\.AppImage$/i.test(a?.name || '')) ||
        assets.find(a => /\.deb$/i.test(a?.name || ''));
    }
    if (!candidateAsset) continue;

    // Parse version from the PC installer filename so Android-only releases never nag PC users.
    const assetVer = parseFullVersion(candidateAsset.name || '');
    const tagVer = parseFullVersion(`${rel.name || ''} ${rel.tag_name || ''}`);
    const useAsset = assetVer.major > 0;
    const effectiveVer = {
      major: useAsset ? assetVer.major : tagVer.major,
      minor: useAsset ? assetVer.minor : tagVer.minor,
      patch: useAsset ? assetVer.patch : tagVer.patch,
      nightly: useAsset ? assetVer.nightly : tagVer.nightly,
      buildNumber: 0
    };

    if (compareVersions(effectiveVer, newestVer) > 0) {
      newestVer = effectiveVer;
      newest = rel;
      matchedAsset = candidateAsset;
    }
  }

  if (!newest || !matchedAsset) return null;
  const latestVersion = newestVer.nightly > 0
    ? `${newestVer.major}.${newestVer.minor}.${newestVer.patch}.${newestVer.nightly}`
    : `${newestVer.major}.${newestVer.minor}.${newestVer.patch}`;
  return { newest, newestVer, latestVersion, matchedAsset };
}

function clampWindowBounds(saved, workAreas, defaults = {}) {
  const minWidth = defaults.minWidth || 960;
  const minHeight = defaults.minHeight || 640;
  const defWidth = defaults.width || 1280;
  const defHeight = defaults.height || 840;

  let width = Math.max(minWidth, Number(saved?.width) || defWidth);
  let height = Math.max(minHeight, Number(saved?.height) || defHeight);
  const isMaximized = !!saved?.isMaximized;

  const areas = Array.isArray(workAreas) ? workAreas.filter(w => w && w.width > 0 && w.height > 0) : [];
  if (areas.length === 0) {
    return { width, height, isMaximized };
  }

  const primary = areas[0];
  const hasSavedPos = Number.isFinite(saved?.x) && Number.isFinite(saved?.y);

  if (hasSavedPos) {
    const sx = Math.round(saved.x);
    const sy = Math.round(saved.y);
    for (const wa of areas) {
      const overlapW = Math.min(sx + width, wa.x + wa.width) - Math.max(sx, wa.x);
      const overlapH = Math.min(sy + height, wa.y + wa.height) - Math.max(sy, wa.y);
      if (overlapW >= Math.min(120, width) && overlapH >= Math.min(80, height)) {
        const clampedW = Math.max(Math.min(minWidth, wa.width), Math.min(width, wa.width));
        const clampedH = Math.max(Math.min(minHeight, wa.height), Math.min(height, wa.height));
        const maxX = wa.x + wa.width - Math.min(120, clampedW);
        const minX = wa.x - clampedW + Math.min(120, clampedW);
        const clampedX = Math.max(minX, Math.min(sx, maxX));
        const clampedY = Math.max(wa.y, Math.min(sy, wa.y + wa.height - Math.min(80, clampedH)));
        return { x: clampedX, y: clampedY, width: clampedW, height: clampedH, isMaximized };
      }
    }
  }

  const centeredW = Math.max(Math.min(minWidth, primary.width), Math.min(width, primary.width));
  const centeredH = Math.max(Math.min(minHeight, primary.height), Math.min(height, primary.height));
  return {
    x: Math.round(primary.x + (primary.width - centeredW) / 2),
    y: Math.round(primary.y + (primary.height - centeredH) / 2),
    width: centeredW,
    height: centeredH,
    isMaximized
  };
}

function isHttpUrl(raw) {
  if (typeof raw !== 'string') return false;
  const s = raw.trim();
  return /^https?:\/\//i.test(s);
}

function compactCloudThumbUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed === 'null') return '';
  for (const [fullPrefix, shortToken] of CLOUD_THUMB_PREFIX_PAIRS) {
    if (trimmed.toLowerCase().startsWith(fullPrefix.toLowerCase())) {
      return shortToken + trimmed.slice(fullPrefix.length);
    }
  }
  return trimmed;
}

function expandCloudThumbUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed === 'null') return '';
  if (trimmed.startsWith('~')) {
    for (const [fullPrefix, shortToken] of CLOUD_THUMB_PREFIX_PAIRS) {
      if (trimmed.startsWith(shortToken)) {
        return fullPrefix + trimmed.slice(shortToken.length);
      }
    }
  }
  return trimmed;
}

function isLocalOnlyTrack(track) {
  if (!track) return true;
  if (track.source === 'local') return true;
  const id = String(track.videoId || track.id || '').trim();
  if (!id) return true;
  const upper = id.toUpperCase();
  return id.startsWith('local:') || upper.startsWith('LOCAL_') || id.startsWith('LA');
}

function durationTextToSeconds(text) {
  if (typeof text === 'number' && Number.isFinite(text)) return Math.max(-1, Math.round(text));
  const s = String(text || '').trim();
  if (!s || !/^\d+(?::\d+){1,2}$/.test(s)) return -1;
  const parts = s.split(':').map(n => parseInt(n, 10));
  if (parts.some(Number.isNaN)) return -1;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

function secondsToDurationText(sec) {
  const n = Number(sec);
  if (!Number.isFinite(n) || n <= 0) return '';
  const total = Math.floor(n);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function clampDurationSec(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return -1;
  return Math.max(-1, Math.min(86400, Math.round(n)));
}

function normalizeShareableTracks(tracks, maxTracks) {
  const seen = new Set();
  const list = [];
  for (const t of (Array.isArray(tracks) ? tracks : [])) {
    if (list.length >= maxTracks) break;
    if (isLocalOnlyTrack(t)) continue;
    const songId = String(t.videoId || t.id || '').trim();
    if (!songId || seen.has(songId)) continue;
    seen.add(songId);
    const thumb = isHttpUrl(t.thumbnail) ? t.thumbnail.trim() : (isHttpUrl(t.thumbnailUrl) ? t.thumbnailUrl.trim() : '');
    const dur = Number.isFinite(Number(t.durationSec))
      ? clampDurationSec(t.durationSec)
      : clampDurationSec(durationTextToSeconds(t.durationText));
    list.push({
      id: songId.slice(0, 64),
      title: String(t.title || 'Bài hát được chia sẻ').trim().slice(0, 120) || 'Bài hát được chia sẻ',
      artist: String(t.artist || 'Nghệ sĩ').trim().slice(0, 120),
      duration: dur,
      thumb: thumb.slice(0, 320),
      albumName: String(t.albumName || '').trim().slice(0, 120),
      isVideo: t.isVideo ? 1 : 0
    });
  }
  return list;
}

function encodePlaylistCode(playlist, maxTracks = 250) {
  if (!playlist || !Array.isArray(playlist.tracks) || playlist.tracks.length === 0) {
    throw new Error('Danh sách phát đang trống, chưa thể tạo mã chia sẻ.');
  }
  const normalized = normalizeShareableTracks(playlist.tracks, Math.max(1, Math.min(250, maxTracks)));
  if (normalized.length === 0) {
    throw new Error('Playlist này chỉ chứa nhạc nội bộ trên máy nên chưa thể chia sẻ bằng mã trực tuyến.');
  }
  const plName = String(playlist.name || 'Playlist được chia sẻ').trim().slice(0, 120) || 'Playlist được chia sẻ';
  const songsArr = normalized.map(t => [t.id, t.title, t.artist, t.duration, t.thumb, t.albumName, t.isVideo]);
  const root = { v: 1, n: plName, s: songsArr };
  if (playlist.description && String(playlist.description).trim()) {
    root.d = String(playlist.description).trim().slice(0, 300);
  }
  const coverThumb = normalized[0]?.thumb || (isHttpUrl(playlist.thumbnailUrl) ? playlist.thumbnailUrl.trim() : '');
  if (coverThumb) root.th = coverThumb.slice(0, 320);

  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(root), 'utf8'), { level: 9 });
  return PLAYLIST_CODE_PREFIX + gz.toString('base64url');
}

function parseSinglePlaylistObject(root) {
  if (!root || typeof root !== 'object') {
    throw new Error('Dữ liệu danh sách phát không hợp lệ.');
  }
  if (root.format === SINGLE_PLAYLIST_FORMAT && root.playlist) {
    const version = Number(root.version || 0);
    if (version < 1 || version > 1) {
      throw new Error('Phiên bản tệp playlist .mochypl không tương thích.');
    }
    const pl = root.playlist;
    const plName = String(pl.name || 'Playlist được chia sẻ').trim().slice(0, 120) || 'Playlist được chia sẻ';
    const description = pl.description && pl.description !== 'null' ? String(pl.description).trim() : '';
    const thumbnailUrl = isHttpUrl(pl.thumbnailUrl) ? pl.thumbnailUrl.trim() : '';
    const songsMap = (root.songs && typeof root.songs === 'object') ? root.songs : {};
    const trackIds = Array.isArray(pl.trackIds) ? pl.trackIds : [];
    const seen = new Set();
    const tracks = [];
    for (const rawId of trackIds) {
      const songId = String(rawId || '').trim();
      if (!songId || isLocalOnlyTrack({ id: songId }) || seen.has(songId)) continue;
      seen.add(songId);
      const meta = songsMap[songId] || {};
      const artistsList = Array.isArray(meta.artists)
        ? meta.artists.map(a => String(a?.name || '').trim()).filter(Boolean).join(', ')
        : '';
      const dur = Number.isFinite(Number(meta.duration)) ? Number(meta.duration) : -1;
      const expandedThumb = expandCloudThumbUrl(meta.thumbnailUrl);
      const thumb = isHttpUrl(expandedThumb) ? expandedThumb : `https://i.ytimg.com/vi/${encodeURIComponent(songId)}/hqdefault.jpg`;
      tracks.push({
        id: songId,
        videoId: songId,
        title: String(meta.title || 'Bài hát đã sao lưu').trim() || 'Bài hát đã sao lưu',
        artist: artistsList || 'Nghệ sĩ',
        durationSec: dur,
        durationText: secondsToDurationText(dur),
        thumbnail: thumb,
        albumName: meta.albumName && meta.albumName !== 'null' ? String(meta.albumName) : '',
        source: 'youtube'
      });
    }
    if (tracks.length === 0) {
      throw new Error('Playlist không chứa bài hát trực tuyến hợp lệ để nhập.');
    }
    return { name: plName, description, thumbnailUrl, tracks };
  }

  const plName = String(root.n || 'Playlist được chia sẻ').trim().slice(0, 120) || 'Playlist được chia sẻ';
  const description = root.d && root.d !== 'null' ? String(root.d).trim() : '';
  const thumbnailUrl = isHttpUrl(root.th) ? root.th.trim() : '';
  const songsArr = Array.isArray(root.s) ? root.s : [];
  const seen = new Set();
  const tracks = [];
  for (const row of songsArr) {
    if (!Array.isArray(row)) continue;
    const songId = String(row[0] || '').trim();
    if (!songId || isLocalOnlyTrack({ id: songId }) || seen.has(songId)) continue;
    seen.add(songId);
    const dur = Number.isFinite(Number(row[3])) ? Number(row[3]) : -1;
    const expandedThumb = expandCloudThumbUrl(row[4]);
    const thumb = isHttpUrl(expandedThumb) ? expandedThumb : `https://i.ytimg.com/vi/${encodeURIComponent(songId)}/hqdefault.jpg`;
    tracks.push({
      id: songId,
      videoId: songId,
      title: String(row[1] || 'Bài hát được chia sẻ').trim() || 'Bài hát được chia sẻ',
      artist: String(row[2] || 'Nghệ sĩ').trim() || 'Nghệ sĩ',
      durationSec: dur,
      durationText: secondsToDurationText(dur),
      thumbnail: thumb,
      albumName: row[5] && row[5] !== 'null' ? String(row[5]) : '',
      source: 'youtube'
    });
  }
  if (tracks.length === 0) {
    throw new Error('Mã playlist không có bài hát hợp lệ.');
  }
  return { name: plName, description, thumbnailUrl, tracks };
}

function decodePlaylistCode(rawTextOrCode) {
  const match = PLAYLIST_CODE_REGEX.exec(String(rawTextOrCode || ''));
  if (!match) {
    throw new Error('Không tìm thấy mã chia sẻ mochypl1: hợp lệ.');
  }
  const payload = match[0].slice(PLAYLIST_CODE_PREFIX.length);
  let compressed;
  try {
    compressed = Buffer.from(payload, 'base64url');
  } catch (_) {
    throw new Error('Mã chia sẻ playlist không đúng định dạng.');
  }
  if (!compressed || compressed.length === 0) {
    throw new Error('Mã chia sẻ playlist không hợp lệ.');
  }
  let jsonStr;
  try {
    jsonStr = zlib.gunzipSync(compressed, { maxOutputLength: MAX_PLAYLIST_CODE_BYTES }).toString('utf8');
  } catch (_) {
    throw new Error('Mã chia sẻ playlist bị hỏng hoặc vượt kích thước cho phép.');
  }
  let root;
  try {
    root = JSON.parse(jsonStr);
  } catch (_) {
    throw new Error('Nội dung mã playlist bị lỗi JSON.');
  }
  return parseSinglePlaylistObject(root);
}

function encodeMochyPlFileBuffer(playlist, maxTracks = 1000) {
  if (!playlist || !Array.isArray(playlist.tracks) || playlist.tracks.length === 0) {
    throw new Error('Danh sách phát đang trống, chưa thể xuất tệp .mochypl.');
  }
  const normalized = normalizeShareableTracks(playlist.tracks, Math.max(1, maxTracks));
  if (normalized.length === 0) {
    throw new Error('Playlist này chỉ chứa nhạc nội bộ trên máy nên chưa thể xuất chia sẻ.');
  }
  const songs = {};
  const trackIds = [];
  for (const t of normalized) {
    trackIds.push(t.id);
    if (!songs[t.id]) {
      songs[t.id] = {
        title: t.title,
        duration: t.duration,
        thumbnailUrl: t.thumb || null,
        albumName: t.albumName || null,
        isVideo: t.isVideo === 1,
        artists: t.artist
          ? t.artist.split(',').map(name => ({ name: name.trim() })).filter(a => a.name)
          : []
      };
    }
  }
  const plObj = {
    name: String(playlist.name || 'Playlist được chia sẻ').trim().slice(0, 120) || 'Playlist được chia sẻ',
    trackIds
  };
  if (playlist.description && String(playlist.description).trim()) {
    plObj.description = String(playlist.description).trim().slice(0, 300);
  }
  const thumb = normalized[0]?.thumb || (isHttpUrl(playlist.thumbnailUrl) ? playlist.thumbnailUrl.trim() : '');
  if (thumb) plObj.thumbnailUrl = thumb;

  const root = {
    format: SINGLE_PLAYLIST_FORMAT,
    version: 1,
    exportedAtMs: Date.now(),
    playlist: plObj,
    songs
  };
  return zlib.gzipSync(Buffer.from(JSON.stringify(root), 'utf8'), { level: 9 });
}

function decodeMochyPlFileBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Tệp .mochypl trống hoặc không đọc được.');
  }
  let jsonStr;
  try {
    jsonStr = zlib.gunzipSync(buffer, { maxOutputLength: MAX_SINGLE_PLAYLIST_BYTES }).toString('utf8');
  } catch (_) {
    throw new Error('Tệp không phải playlist .mochypl hợp lệ.');
  }
  let root;
  try {
    root = JSON.parse(jsonStr);
  } catch (_) {
    throw new Error('Nội dung tệp .mochypl bị hỏng hoặc không đúng định dạng.');
  }
  return parseSinglePlaylistObject(root);
}

function buildLocalTrackFromPath(fp) {
  const ext = path.extname(fp).toLowerCase();
  const base = path.basename(fp, path.extname(fp));
  const parts = base.split(' - ');
  return {
    id: `local:${fp}`,
    filePath: fp,
    fileUrl: pathToFileURL(fp).href,
    ext: ext.replace('.', '').toUpperCase(),
    title: parts.length > 1 ? parts.slice(1).join(' - ').trim() : base,
    artist: parts.length > 1 ? parts[0].trim() : 'Nhạc trong máy',
    durationText: 'Offline',
    thumbnail: '',
    source: 'local'
  };
}

function classifyDroppedPaths(filePaths) {
  const audioTracks = [];
  const playlistFiles = [];
  for (const rawPath of (Array.isArray(filePaths) ? filePaths : [])) {
    if (typeof rawPath !== 'string' || !rawPath.trim()) continue;
    const fp = rawPath.trim();
    const ext = path.extname(fp).toLowerCase();
    if (AUDIO_EXTENSIONS.has(ext)) {
      audioTracks.push(buildLocalTrackFromPath(fp));
    } else if (ext === '.mochypl') {
      playlistFiles.push(fp);
    }
  }
  return { audioTracks, playlistFiles };
}

function parseLrcText(rawLrc) {
  if (!rawLrc || typeof rawLrc !== 'string') return [];
  const synced = [];
  const lines = rawLrc.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    const m = /^\[(\d+):(\d+(?:[.:]\d+)?)\](.*)/.exec(trimmed);
    if (m) {
      const mins = parseInt(m[1], 10);
      const secs = parseFloat(m[2].replace(':', '.'));
      const text = m[3]
        .replace(/<[^>]+>/g, '')
        .replace(/^\{[^}]+\}/, '')
        .trim();
      if (text && !Number.isNaN(mins) && !Number.isNaN(secs)) {
        synced.push({ time: mins * 60 + secs, text });
      }
    }
  }
  return synced.sort((a, b) => a.time - b.time);
}

function parseSmartTrackQueries(track) {
  const rawTitle = String(track?.title || '').trim();
  const rawArtist = String(track?.artist || '').trim();

  let t = rawTitle
    .replace(/\|.*$/g, '')
    .replace(/\/\/.*$/g, '')
    .replace(/【.*?】/g, '')
    .replace(/\[.*?\]/g, '')
    .replace(/\((?:[^)]*(?:official|music|video|mv|lyrics?|audio|visualizer|live|remaster|version|edit|hd|4k|prod|ost|cover|karaoke|ver)[^)]*)\)/gi, '')
    .replace(/\b(?:official\s*(?:music\s*)?video|official\s*mv|official\s*audio|lyric\s*video|visualizer|mv|hd|4k)\b/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-|•–—]+|[\s\-|•–—]+$/g, '');

  const cleanChannelArtist = rawArtist
    .split(/[/|•,]|\b(?:official|channel|music|vevo|entertainment)\b/i)[0]
    .replace(/\s+/g, ' ')
    .trim();

  let titleArtist = '';
  let songPart = t;
  const dashParts = t.split(/\s+[-–—]\s+/);
  if (dashParts.length >= 2) {
    titleArtist = dashParts[0].trim();
    songPart = dashParts.slice(1).join(' - ').trim();
  } else {
    titleArtist = cleanChannelArtist;
  }

  let featArtist = '';
  const featMatch = /(?:^|\s|\()(?:ft\.?|feat\.?|featuring)\s+([^()[\]]+)/i.exec(songPart);
  if (featMatch) {
    featArtist = featMatch[1].replace(/[()]/g, '').trim();
  }

  const songClean = songPart
    .replace(/\s*\(?(?:ft\.?|feat\.?|featuring)\s+.*$/i, '')
    .replace(/\s*\(.*?\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const reverseSong = dashParts.length >= 2
    ? dashParts[0].replace(/\s*\(?(?:ft\.?|feat\.?|featuring)\s+.*$/i, '').trim()
    : '';
  const reverseArtist = dashParts.length >= 2 ? dashParts[1].trim() : '';

  const rawCandidates = [
    `${songClean} ${titleArtist} ${featArtist}`,
    `${songClean} ${featArtist}`,
    `${songClean} ${titleArtist}`,
    `${songClean} ${cleanChannelArtist}`,
    reverseSong && reverseArtist ? `${reverseSong} ${reverseArtist}` : '',
    `${t} ${cleanChannelArtist}`,
    songClean,
    t
  ];

  const seen = new Set();
  const candidates = [];
  for (const c of rawCandidates) {
    const norm = c.replace(/\s+/g, ' ').trim();
    if (norm && norm.length >= 2 && !seen.has(norm.toLowerCase())) {
      seen.add(norm.toLowerCase());
      candidates.push(norm);
    }
  }

  return {
    songClean: songClean || t,
    primaryArtist: titleArtist || cleanChannelArtist || rawArtist,
    featArtist,
    candidates
  };
}

module.exports = {
  AUDIO_EXTENSIONS,
  PLAYLIST_CODE_PREFIX,
  parseFullVersion,
  compareVersions,
  selectDesktopReleaseUpdate,
  clampWindowBounds,
  compactCloudThumbUrl,
  expandCloudThumbUrl,
  isLocalOnlyTrack,
  durationTextToSeconds,
  secondsToDurationText,
  encodePlaylistCode,
  decodePlaylistCode,
  encodeMochyPlFileBuffer,
  decodeMochyPlFileBuffer,
  buildLocalTrackFromPath,
  classifyDroppedPaths,
  parseLrcText,
  parseSmartTrackQueries
};
