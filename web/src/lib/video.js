// The three video sources the platform plays: YouTube, Facebook and Vimeo.
// The API stores the provider and the id with the lesson; this file turns that into the
// embed the lesson page shows, and checks a link in the teacher's editor before saving.

export const UNSUPPORTED_VIDEO_MESSAGE = 'اللينك ده مش لينك فيديو مدعوم — حط لينك من يوتيوب أو فيسبوك أو فيميو.';

const YOUTUBE_LINK = /(?:youtube\.com\/watch\?(?:.*&)?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtube\.com\/live\/)([A-Za-z0-9_-]{11})/;

function hostOf(hostname) {
  return String(hostname || '').toLowerCase().replace(/^(www|m|mobile|web|player)\./, '');
}

function isHost(host, domain) {
  return host === domain || host.endsWith(`.${domain}`);
}

function facebookId(url, path, host) {
  const param = (url.searchParams.get('v') || '').trim();
  if (/^\d+$/.test(param)) return param;
  const patterns = [/\/videos\/(?:[^/]+\/)?(\d+)/, /\/reel\/(\d+)/, /\/share\/[vr]\/([A-Za-z0-9_-]+)/];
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
  const index =
    videoIndex !== -1 && /^\d+$/.test(segments[videoIndex + 1] || '')
      ? videoIndex + 1
      : segments.findIndex((part) => /^\d+$/.test(part));
  if (index === -1) return { id: '', hash: '' };
  const next = segments[index + 1] || '';
  const hash = /^[A-Za-z0-9]{6,16}$/.test(next) ? next : (url.searchParams.get('h') || '').trim();
  return { id: segments[index], hash };
}

/** Reads a video link and says which provider it belongs to (empty when unsupported). */
export function parseVideoLink(input) {
  const empty = { provider: '', id: '', url: '', hash: '' };
  const raw = String(input || '').trim();
  if (!raw) return empty;
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return { provider: 'youtube', id: raw, url: `https://www.youtube.com/watch?v=${raw}`, hash: '' };

  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  let url;
  try {
    url = new URL(withScheme);
  } catch {
    return empty;
  }

  const host = hostOf(url.hostname);
  const path = url.pathname.replace(/\/+$/, '');

  if (isHost(host, 'youtube.com') || isHost(host, 'youtu.be') || isHost(host, 'youtube-nocookie.com')) {
    const match = withScheme.match(YOUTUBE_LINK);
    const id = /^[A-Za-z0-9_-]{11}$/.test(raw) ? raw : match ? match[1] : '';
    if (!id) return empty;
    return { provider: 'youtube', id, url: `https://www.youtube.com/watch?v=${id}`, hash: '' };
  }

  if (isHost(host, 'facebook.com') || isHost(host, 'fb.watch') || isHost(host, 'fb.me')) {
    const id = facebookId(url, path, host);
    if (!id) return empty;
    url.hash = '';
    return { provider: 'facebook', id, url: url.toString(), hash: '' };
  }

  if (isHost(host, 'vimeo.com')) {
    const { id, hash } = vimeoParts(url, path);
    if (!id) return empty;
    return { provider: 'vimeo', id, url: `https://vimeo.com/${id}${hash ? `/${hash}` : ''}`, hash };
  }

  return empty;
}

/** The embed address for a provider, id and link (mirrors the API's embedUrl). */
export function videoEmbed({ provider, id, url, hash }) {
  if (provider === 'youtube' && id) return `https://www.youtube-nocookie.com/embed/${id}`;
  if (provider === 'facebook' && url) {
    return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&width=560&height=314`;
  }
  if (provider === 'vimeo' && id) return `https://player.vimeo.com/video/${id}${hash ? `?h=${hash}` : ''}`;
  return '';
}

/** What a lesson actually plays, including the payloads from before other providers. */
export function lessonVideo(lesson) {
  if (!lesson) return { provider: '', id: '', url: '', hash: '', embedUrl: '', hasVideo: false, tracksWatch: false };

  const provider = lesson.videoProvider || (lesson.youtubeId ? 'youtube' : '');
  const id = lesson.videoId || (provider === 'youtube' ? lesson.youtubeId : '');
  const url = lesson.videoUrl || (provider === 'youtube' && lesson.youtubeId ? `https://www.youtube.com/watch?v=${lesson.youtubeId}` : '');
  const hash = lesson.videoHash || '';
  const hasVideo = provider === 'facebook' ? Boolean(url) : Boolean(provider && id);

  if (!hasVideo) return { provider: '', id: '', url: '', hash: '', embedUrl: '', hasVideo: false, tracksWatch: false };
  return {
    provider,
    id,
    url,
    hash,
    embedUrl: videoEmbed({ provider, id, url, hash }),
    hasVideo: true,
    // only YouTube reports play time back to us
    tracksWatch: provider === 'youtube',
  };
}
