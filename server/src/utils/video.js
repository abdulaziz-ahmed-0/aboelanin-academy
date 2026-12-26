// Every video link the platform accepts: YouTube, Facebook and Vimeo.
//
// A lesson keeps the provider, the video id and the link the teacher pasted, so the
// player can build the right embed and the teacher still sees his own link in the editor.
// The old `youtubeUrl` / `youtubeId` fields stay for the lessons that were saved before
// Facebook and Vimeo were supported.
const { youtubeId } = require('./youtube');

const UNSUPPORTED_VIDEO_MESSAGE = 'اللينك ده مش لينك فيديو مدعوم — حط لينك من يوتيوب أو فيسبوك أو فيميو.';

const EMPTY = { provider: '', id: '', url: '', hash: '' };

// www.facebook.com, m.facebook.com and player.vimeo.com all land on the same site.
function hostOf(url) {
  return url.hostname.toLowerCase().replace(/^(www|m|mobile|web|player)\./, '');
}

function isHost(host, domain) {
  return host === domain || host.endsWith(`.${domain}`);
}

function facebookId(url, path, host) {
  const vParam = (url.searchParams.get('v') || '').trim();
  if (/^\d+$/.test(vParam)) return vParam;

  const patterns = [
    /\/videos\/(?:[^/]+\/)?(\d+)/,
    /\/reel\/(\d+)/,
    /\/share\/[vr]\/([A-Za-z0-9_-]+)/,
  ];
  // fb.watch/abcDEF123 and fb.me/abcDEF123 carry the id as the whole path
  if (isHost(host, 'fb.watch') || isHost(host, 'fb.me')) patterns.push(/^\/([A-Za-z0-9_-]+)$/);
  for (const pattern of patterns) {
    const match = path.match(pattern);
    if (match) return match[1];
  }
  return '';
}

function vimeoParts(url, path) {
  const segments = path.split('/').filter(Boolean);
  const videoIndex = segments.indexOf('video');
  let index = -1;

  if (videoIndex !== -1 && /^\d+$/.test(segments[videoIndex + 1] || '')) index = videoIndex + 1;
  else index = segments.findIndex((part) => /^\d+$/.test(part));

  if (index === -1) return { id: '', hash: '' };
  const next = segments[index + 1] || '';
  // an unlisted video carries its hash as the segment after the id (vimeo.com/123/abcdef)
  const hash = /^[A-Za-z0-9]{6,16}$/.test(next) ? next : (url.searchParams.get('h') || '').trim();
  return { id: segments[index], hash };
}

/**
 * Reads a video link (or a bare YouTube id) and says which provider it belongs to.
 * Returns empty values when the link is not one of the supported providers.
 */
function parseVideo(input) {
  const raw = String(input || '').trim();
  if (!raw) return { ...EMPTY };

  // the old field stored a bare 11-character YouTube id
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) {
    return { provider: 'youtube', id: raw, url: `https://www.youtube.com/watch?v=${raw}`, hash: '' };
  }

  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  let url;
  try {
    url = new URL(withScheme);
  } catch {
    return { ...EMPTY };
  }

  const host = hostOf(url);
  const path = url.pathname.replace(/\/+$/, '');

  if (isHost(host, 'youtube.com') || isHost(host, 'youtu.be') || isHost(host, 'youtube-nocookie.com')) {
    const id = youtubeId(withScheme);
    if (!id) return { ...EMPTY };
    return { provider: 'youtube', id, url: `https://www.youtube.com/watch?v=${id}`, hash: '' };
  }

  if (isHost(host, 'facebook.com') || isHost(host, 'fb.watch') || isHost(host, 'fb.me')) {
    const id = facebookId(url, path, host);
    if (!id) return { ...EMPTY };
    url.hash = '';
    return { provider: 'facebook', id, url: url.toString(), hash: '' };
  }

  if (isHost(host, 'vimeo.com')) {
    const { id, hash } = vimeoParts(url, path);
    if (!id) return { ...EMPTY };
    return { provider: 'vimeo', id, url: `https://vimeo.com/${id}${hash ? `/${hash}` : ''}`, hash };
  }

  return { ...EMPTY };
}

function embedUrlFor({ provider, id, url, hash }) {
  if (provider === 'youtube' && id) return `https://www.youtube-nocookie.com/embed/${id}`;
  if (provider === 'facebook' && url) {
    return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&width=560&height=314`;
  }
  if (provider === 'vimeo' && id) return `https://player.vimeo.com/video/${id}${hash ? `?h=${hash}` : ''}`;
  return '';
}

/**
 * What a stored lesson actually plays, including the lessons saved before
 * `videoProvider` existed (they only have `youtubeId`).
 */
function lessonVideo(lesson) {
  if (!lesson) return { ...EMPTY, embedUrl: '', hasVideo: false, tracksWatch: false };

  const storedProvider = lesson.videoProvider || (lesson.youtubeId ? 'youtube' : '');
  const id = lesson.videoId || (storedProvider === 'youtube' ? lesson.youtubeId : '');
  const url =
    lesson.videoUrl ||
    (storedProvider === 'youtube' && lesson.youtubeId ? `https://www.youtube.com/watch?v=${lesson.youtubeId}` : '');
  const hash = lesson.videoHash || '';
  const hasVideo = storedProvider === 'facebook' ? Boolean(url) : Boolean(storedProvider && id);
  const provider = hasVideo ? storedProvider : '';

  return {
    provider,
    id: hasVideo ? id : '',
    url: hasVideo ? url : '',
    hash: hasVideo ? hash : '',
    embedUrl: hasVideo ? embedUrlFor({ provider, id, url, hash }) : '',
    hasVideo,
    // only YouTube reports play time back to us
    tracksWatch: provider === 'youtube',
  };
}

module.exports = { parseVideo, lessonVideo, embedUrlFor, UNSUPPORTED_VIDEO_MESSAGE };
