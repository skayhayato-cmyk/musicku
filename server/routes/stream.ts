import { Router, Request, Response } from 'express';
import { Readable } from 'stream';
import play from 'play-dl';
import CryptoJS from 'crypto-js';
import { handleSong } from '../handlers.js';
import { isSameVersion } from '../version.js';

const router = Router();

// In-memory stream cache (1 hour TTL)
interface CachedStream {
  streamUrl: string;
  proxyUrl: string;
  mimeType: string;
  source?: string;
  expireAt: number;
}
const streamCache = new Map<string, CachedStream>();

// Cache list of public Invidious instances to resolve audio streams
let cachedInvidiousInstances: string[] = [];
let invidiousCacheExpiry = 0;

const DEFAULT_INVIDIOUS_INSTANCES = [
  'https://invidious.f5.si',
  'https://inv.vern.cc',
  'https://yt.artemislena.eu',
  'https://invidious.projectsegfau.lt',
  'https://invidious.private.coffee',
  'https://invidious.lunar.icu',
  'https://iv.melmac.space',
  'https://invidious.nerdvpn.de',
];

const PIPED_INSTANCES = [
  'https://pipedapi.kavin.rocks',
  'https://api.piped.privacydev.net',
  'https://piped-api.garudalinux.org',
  'https://api-piped.mha.fi',
  'https://pipedapi.adminforge.de',
];

/**
 * Decrypt JioSaavn DES-ECB encrypted media URL
 */
function decryptSaavnUrl(encryptedMediaUrl: string): string | null {
  try {
    const key = CryptoJS.enc.Utf8.parse('38346591');
    const decrypted = CryptoJS.DES.decrypt(
      { ciphertext: CryptoJS.enc.Base64.parse(encryptedMediaUrl) } as any,
      key,
      { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.Pkcs7 }
    );
    const url = decrypted.toString(CryptoJS.enc.Utf8);
    return url && url.startsWith('http') ? url : null;
  } catch {
    return null;
  }
}

async function getWorkingInvidiousInstances(): Promise<string[]> {
  const now = Date.now();
  if (cachedInvidiousInstances.length > 0 && now < invidiousCacheExpiry) {
    return cachedInvidiousInstances;
  }

  try {
    const res = await fetch('https://api.invidious.io/instances.json?sort_by=health', {
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      const data = await res.json();
      const httpsInstances = data
        .filter((item: any) => item[1]?.type === 'https' && item[1]?.api === true)
        .map((item: any) => item[1].uri as string);

      if (httpsInstances.length > 0) {
        cachedInvidiousInstances = httpsInstances.slice(0, 10);
        invidiousCacheExpiry = now + 15 * 60 * 1000; // 15 mins cache
        return cachedInvidiousInstances;
      }
    }
  } catch {
    // Fallback to default list
  }

  cachedInvidiousInstances = DEFAULT_INVIDIOUS_INSTANCES;
  invidiousCacheExpiry = now + 5 * 60 * 1000;
  return cachedInvidiousInstances;
}

/**
 * Quick verification that an audio stream URL can actually be streamed with HTTP Range requests
 */
async function verifyStreamPlayable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Range: 'bytes=0-100',
      },
      signal: AbortSignal.timeout(2000),
    });
    const ct = res.headers.get('content-type') || '';
    return (
      (res.status === 200 || res.status === 206) &&
      (ct.includes('audio') || ct.includes('video') || ct.includes('octet-stream'))
    );
  } catch {
    return false;
  }
}

/**
 * Normalize string for music comparison
 */
function normalizeMusicText(str: string): string {
  return (str || '')
    .toLowerCase()
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\(.*?\)|\[.*?\]|official|video|music|audio|lyrics|hd|4k|remix|ft\.|feat\.|explicit|original|remastered|version|topic|vevo|records/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Re-uploads that are a different take on the song. Accepted only when the request names them too.
const VARIANT_WORDS = [
  /karaoke/, /instrumental/, /tribute/, /piano version/, /\bcover\b/, /remix/, /sped ?up/,
  /slowed/, /reverb/, /nightcore/, /\b8d\b/, /commentary/, /reaction/,
];

/** True when the uploader is the artist, not someone who only mentions the artist in the title */
function isByArtist(reqArtist: string, uploader: string): boolean {
  const names = [reqArtist, ...reqArtist.split(/,|&| x | feat\.? | ft\.? /i)]
    .map(normalizeMusicText)
    .filter(Boolean);
  const cand = normalizeMusicText(uploader);
  return names.some(
    (name) => ` ${cand} `.includes(` ${name} `) || cand.replace(/ /g, '') === name.replace(/ /g, '')
  );
}

function isStrictSongMatch(
  reqTitle: string,
  reqArtist: string | undefined,
  candTitle: string,
  candArtist: string
): boolean {
  const rawCandTitle = (candTitle || '').toLowerCase();
  const rawReqTitle = (reqTitle || '').toLowerCase();
  if (VARIANT_WORDS.some((w) => w.test(rawCandTitle) && !w.test(rawReqTitle))) return false;

  // Without the artist there is no way to tell an original from a re-upload
  if (!reqArtist || !isByArtist(reqArtist, candArtist)) return false;

  const normReqTitle = normalizeMusicText(reqTitle);
  const normCandTitle = normalizeMusicText(candTitle);
  if (!normReqTitle || !normCandTitle) return false;
  if (normReqTitle === normCandTitle) return true;

  const reqTitleWords = normReqTitle.split(' ').filter((w) => w.length > 1);
  if (reqTitleWords.length === 0) return false;

  // For short titles (1-2 words), 100% of words must match. For longer, at least 75%.
  const matching = reqTitleWords.filter((w) => normCandTitle.includes(w));
  return matching.length / reqTitleWords.length >= (reqTitleWords.length <= 2 ? 1 : 0.75);
}

/**
 * Resolve direct high-speed audio stream from JioSaavn CDN (320kbps / 160kbps MP4)
 * with strict title & artist matching to prevent playing incorrect songs.
 */
async function resolveJioSaavnStream(
  title?: string,
  artist?: string,
  expectedDuration?: number
): Promise<{ streamUrl: string; mimeType: string } | null> {
  if (!title) return null;

  const cleanTitle = normalizeMusicText(title);
  if (!cleanTitle) return null;

  const cleanArtist = artist ? normalizeMusicText(artist) : '';

  const queries = [
    cleanArtist ? `${cleanTitle} ${cleanArtist}`.trim() : '',
    cleanTitle,
  ].filter(Boolean);

  for (const q of queries) {
    const url = `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&n=10&p=1&q=${encodeURIComponent(q)}`;
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        },
        signal: AbortSignal.timeout(2000),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const results = data.results || [];
      for (const item of results) {
        if (!item.encrypted_media_url) continue;
        if (!isSameVersion(item.duration, expectedDuration)) continue;

        const candTitle = item.title || item.song || '';
        const candArtist = [item.primary_artists, item.singers].filter(Boolean).join(', ');

        // Strict verification: Ensure candidate title and artist genuinely match requested song
        if (!isStrictSongMatch(title, artist, candTitle, candArtist)) {
          continue;
        }

        const decrypted = decryptSaavnUrl(item.encrypted_media_url);
        if (decrypted && decrypted.startsWith('http')) {
          const url320 = decrypted.replace('_96.mp4', '_320.mp4');
          return {
            streamUrl: url320,
            mimeType: 'audio/mp4',
          };
        }
      }
    } catch {
      // try next query
    }
  }

  return null;
}

let cachedScClientId: string | null = null;
let scClientIdExpiry = 0;
let scClientIdPromise: Promise<string | null> | null = null;

async function getSoundCloudClientId(): Promise<string | null> {
  const now = Date.now();
  if (cachedScClientId && now < scClientIdExpiry) {
    return cachedScClientId;
  }
  if (scClientIdPromise) return scClientIdPromise;

  scClientIdPromise = (async () => {
    try {
      const cid = await play.getFreeClientID();
      if (cid) {
        await play.setToken({ soundcloud: { client_id: cid } });
        cachedScClientId = cid;
        scClientIdExpiry = Date.now() + 6 * 60 * 60 * 1000;
        return cid;
      }
    } catch {
      // ignore
    } finally {
      scClientIdPromise = null;
    }
    return null;
  })();

  return scClientIdPromise;
}

/**
 * Resolve direct progressive MP3 stream from SoundCloud via play-dl with strict title/artist check
 */
async function resolveSoundCloudStream(
  title?: string,
  artist?: string,
  expectedDuration?: number
): Promise<{ streamUrl: string; mimeType: string } | null> {
  if (!title) return null;
  const cleanTitle = normalizeMusicText(title);
  if (!cleanTitle) return null;
  const cleanArtist = artist ? normalizeMusicText(artist) : '';

  try {
    const cid = await getSoundCloudClientId();
    if (!cid) return null;

    const query = cleanArtist ? `${cleanTitle} ${cleanArtist}` : cleanTitle;
    const results: any[] = await play.search(query, {
      source: { soundcloud: 'tracks' },
      limit: 8,
    });

    // Rank matched tracks by duration closeness when expectedDuration is known
    const candidates = results
      .filter((track: any) => {
        if (!track?.formats?.length) return false;
        const candTitle = track.name || '';
        const candArtist = track.user?.name || '';
        if (!isStrictSongMatch(title, artist, candTitle, candArtist)) return false;
        if (!isSameVersion(track.durationInSec, expectedDuration)) return false;
        return true;
      })
      .sort((a: any, b: any) => {
        if (!expectedDuration || !a.durationInSec || !b.durationInSec) return 0;
        return Math.abs(a.durationInSec - expectedDuration) - Math.abs(b.durationInSec - expectedDuration);
      });

    for (const track of candidates) {
      const prog = track.formats.find(
        (f: any) => f?.format?.protocol === 'progressive' && f?.url && !f.snipped && !f.url.includes('/preview')
      );
      if (!prog?.url) continue;

      try {
        const mediaRes = await fetch(`${prog.url}?client_id=${encodeURIComponent(cid)}`, {
          signal: AbortSignal.timeout(2500),
        });
        if (!mediaRes.ok) continue;
        const mediaJson = await mediaRes.json();
        const streamUrl = mediaJson?.url;
        if (streamUrl && !streamUrl.includes('preview') && (await verifyStreamPlayable(streamUrl))) {
          return {
            streamUrl,
            mimeType: prog.format?.mime_type || 'audio/mpeg',
          };
        }
      } catch {
        // try next matching track
      }
    }
  } catch {
    // ignore
  }

  return null;
}

/**
 * Resolve direct audio stream from Audius decentralized catalog with strict title/artist check
 */
async function resolveAudiusStream(
  title?: string,
  artist?: string,
  expectedDuration?: number
): Promise<{ streamUrl: string; mimeType: string } | null> {
  if (!title) return null;
  const cleanTitle = normalizeMusicText(title);
  if (!cleanTitle) return null;
  const cleanArtist = artist ? normalizeMusicText(artist) : '';
  const query = cleanArtist ? `${cleanTitle} ${cleanArtist}` : cleanTitle;

  try {
    const res = await fetch(
      `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=nexamusic`,
      { signal: AbortSignal.timeout(2500) }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const tracks = json?.data || [];
    for (const track of tracks.slice(0, 6)) {
      if (!track?.id || track?.is_streamable === false) continue;
      if (!isSameVersion(track.duration, expectedDuration)) continue;
      const candTitle = track.title || '';
      const candArtist = track.user?.name || track.user?.handle || '';
      if (!isStrictSongMatch(title, artist, candTitle, candArtist)) continue;
      const streamUrl = `https://api.audius.co/v1/tracks/${encodeURIComponent(track.id)}/stream?app_name=nexamusic`;
      const ok = await verifyStreamPlayable(streamUrl);
      if (ok) {
        return { streamUrl, mimeType: 'audio/mpeg' };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Resolve audio stream from a single Invidious instance (adaptiveFormats or ?local=true proxy)
 */
async function tryInvidiousInstance(
  instance: string,
  videoId: string
): Promise<{ streamUrl: string; mimeType: string }> {
  const apiUrl = `${instance}/api/v1/videos/${videoId}?local=true`;
  const res = await fetch(apiUrl, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
    signal: AbortSignal.timeout(3500),
  });
  if (!res.ok) throw new Error(`Invidious ${res.status}`);

  const videoData = await res.json();
  const audioFormats = (videoData.adaptiveFormats || []).filter(
    (f: any) => typeof f.type === 'string' && f.type.startsWith('audio/') && f.url
  );
  audioFormats.sort((a: any, b: any) => (b.bitrate || 0) - (a.bitrate || 0));

  for (const format of audioFormats.slice(0, 2)) {
    const candidateUrl = format.url.startsWith('/') ? `${instance}${format.url}` : format.url;
    if (await verifyStreamPlayable(candidateUrl)) {
      return {
        streamUrl: candidateUrl,
        mimeType: format.type.split(';')[0] || 'audio/webm',
      };
    }
  }

  // Fallback to Invidious local audio stream endpoint
  const localUrl = `${instance}/latest_version?id=${encodeURIComponent(videoId)}&itag=140&local=true`;
  if (await verifyStreamPlayable(localUrl)) {
    return { streamUrl: localUrl, mimeType: 'audio/mp4' };
  }

  throw new Error('No playable format on Invidious instance');
}

/**
 * Resolve audio stream from a single Piped instance
 */
async function tryPipedInstance(
  piped: string,
  videoId: string
): Promise<{ streamUrl: string; mimeType: string }> {
  const res = await fetch(`${piped}/streams/${videoId}`, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(3500),
  });
  if (!res.ok) throw new Error(`Piped ${res.status}`);

  const data = await res.json();
  const audioStreams = data.audioStreams || [];
  audioStreams.sort((a: any, b: any) => (b.bitrate || 0) - (a.bitrate || 0));

  for (const s of audioStreams.slice(0, 2)) {
    if (s.url && (await verifyStreamPlayable(s.url))) {
      return {
        streamUrl: s.url,
        mimeType: s.mimeType || 'audio/webm',
      };
    }
  }

  throw new Error('No playable format on Piped instance');
}

// The player starts YouTube when nothing is found, so a slow source must not hold the song back
const RESOLVE_BUDGET_MS = 2500;

export function resolveAudioStream(
  videoId: string,
  title?: string,
  artist?: string,
  expectedDuration?: number
): Promise<{ streamUrl: string; mimeType: string; source?: string } | null> {
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), RESOLVE_BUDGET_MS);
  });
  return Promise.race([
    findAudioStream(videoId, title, artist, expectedDuration),
    deadline,
  ]).finally(() => clearTimeout(timer));
}

/**
 * Resolve audio stream URL from JioSaavn CDN, SoundCloud, Audius, Invidious or Piped mirrors
 */
async function findAudioStream(
  videoId: string,
  title?: string,
  artist?: string,
  expectedDuration?: number
): Promise<{ streamUrl: string; mimeType: string; source?: string } | null> {
  // 1. Check memory cache for this exact videoId
  if (videoId && /^[a-zA-Z0-9-_]{11}$/.test(videoId)) {
    const cached = streamCache.get(videoId);
    if (cached && Date.now() < cached.expireAt) {
      return { streamUrl: cached.streamUrl, mimeType: cached.mimeType, source: cached.source };
    }
  }

  // Auto-resolve missing metadata from ytmusic-api if caller only passed videoId
  let resolvedTitle = title;
  let resolvedArtist = artist;
  let resolvedDuration = expectedDuration;
  if (!resolvedTitle && videoId && /^[a-zA-Z0-9-_]{11}$/.test(videoId)) {
    try {
      const info: any = await handleSong(videoId);
      if (info?.name) {
        resolvedTitle = info.name;
        resolvedArtist = info.artist?.name || resolvedArtist;
        if (!resolvedDuration && typeof info.duration === 'number') {
          resolvedDuration = info.duration;
        }
      }
    } catch {
      // continue without ytmusic metadata
    }
  }

  // 2. High-speed JioSaavn direct 320kbps MP4/AAC stream (~200ms)
  if (resolvedTitle) {
    // Ask all catalogs at once, then take the answers in order of preference
    const args = [resolvedTitle, resolvedArtist, resolvedDuration] as const;
    const saavnLookup = resolveJioSaavnStream(...args).catch(() => null);
    const scLookup = resolveSoundCloudStream(...args).catch(() => null);
    const audiusLookup = resolveAudiusStream(...args).catch(() => null);

    try {
      const saavnResult = await saavnLookup;
      if (saavnResult) {
        if (videoId) {
          streamCache.set(videoId, {
            streamUrl: saavnResult.streamUrl,
            proxyUrl: `/api/audio-proxy?url=${encodeURIComponent(saavnResult.streamUrl)}&id=${videoId}`,
            mimeType: saavnResult.mimeType,
            source: 'applecloud-aac',
            expireAt: Date.now() + 6 * 60 * 60 * 1000,
          });
        }
        return { ...saavnResult, source: 'applecloud-aac' };
      }
    } catch {
      // ignore
    }

    // 3. Fast SoundCloud progressive MP3 stream (~400ms, broad Indonesian & global catalog)
    try {
      const scResult = await scLookup;
      if (scResult) {
        if (videoId) {
          streamCache.set(videoId, {
            streamUrl: scResult.streamUrl,
            proxyUrl: `/api/audio-proxy?url=${encodeURIComponent(scResult.streamUrl)}&id=${videoId}`,
            mimeType: scResult.mimeType,
            source: 'applecloud-mp3',
            expireAt: Date.now() + 45 * 60 * 1000,
          });
        }
        return { ...scResult, source: 'applecloud-mp3' };
      }
    } catch {
      // ignore
    }

    // 4. Strict title+artist Audius catalog fallback
    try {
      const audiusResult = await audiusLookup;
      if (audiusResult) {
        if (videoId) {
          streamCache.set(videoId, {
            streamUrl: audiusResult.streamUrl,
            proxyUrl: `/api/audio-proxy?url=${encodeURIComponent(audiusResult.streamUrl)}&id=${videoId}`,
            mimeType: audiusResult.mimeType,
            source: 'audius-mp3',
            expireAt: Date.now() + 60 * 60 * 1000,
          });
        }
        return { ...audiusResult, source: 'audius-mp3' };
      }
    } catch {
      // ignore
    }
  }

  if (videoId && /^[a-zA-Z0-9-_]{11}$/.test(videoId)) {
    // 5. Parallel Race across public Invidious + Piped instances for the EXACT videoId
    try {
      const instances = await getWorkingInvidiousInstances();
      const mergedInvidious = Array.from(new Set([...DEFAULT_INVIDIOUS_INSTANCES, ...instances]));
      const tasks: Promise<{ streamUrl: string; mimeType: string }>[] = [
        ...mergedInvidious.slice(0, 6).map((inst) => tryInvidiousInstance(inst, videoId)),
        ...PIPED_INSTANCES.slice(0, 4).map((piped) => tryPipedInstance(piped, videoId)),
      ];

      const raceResult = await Promise.any(tasks);
      if (raceResult?.streamUrl) {
        streamCache.set(videoId, {
          streamUrl: raceResult.streamUrl,
          proxyUrl: `/api/audio-proxy?url=${encodeURIComponent(raceResult.streamUrl)}&id=${videoId}`,
          mimeType: raceResult.mimeType,
          source: 'ytmusic-stream',
          expireAt: Date.now() + 60 * 60 * 1000,
        });
        return { ...raceResult, source: 'ytmusic-stream' };
      }
    } catch {
      // All parallel mirrors exhausted
    }

    // 6. Fallback to play-dl YouTube stream extraction
    try {
      const stream = await play.stream(`https://www.youtube.com/watch?v=${videoId}`);
      if ((stream as any)?.url) {
        const streamUrl = (stream as any).url;
        if (await verifyStreamPlayable(streamUrl)) {
          const mimeType = stream.type || 'audio/webm';
          streamCache.set(videoId, {
            streamUrl,
            proxyUrl: `/api/audio-proxy?url=${encodeURIComponent(streamUrl)}&id=${videoId}`,
            mimeType,
            source: 'ytmusic-stream',
            expireAt: Date.now() + 60 * 60 * 1000,
          });
          return { streamUrl, mimeType, source: 'ytmusic-stream' };
        }
      }
    } catch {
      // Datacenter guard expected
    }
  }

  return null;
}

/**
 * GET /api/ytplay-audio
 * GET /api/ytplay-audio/:videoId
 * Resolves direct audio stream for a given videoId and optional song title / artist
 */
const handleYtPlayAudio = async (req: Request, res: Response): Promise<void> => {
  const videoId = ((req.params.videoId || req.query.id || req.query.videoId) as string)?.trim() || '';
  const title = (req.query.title as string)?.trim() || '';
  const artist = (req.query.artist as string)?.trim() || '';
  const duration = req.query.duration ? parseInt(req.query.duration as string, 10) : undefined;

  if (!videoId && !title) {
    res.status(400).json({ error: 'videoId or title is required' });
    return;
  }

  try {
    const streamInfo = await resolveAudioStream(videoId, title, artist, duration);

    if (streamInfo) {
      const proxyUrl = `/api/audio-proxy?url=${encodeURIComponent(streamInfo.streamUrl)}&id=${encodeURIComponent(videoId)}`;
      res.json({
        success: true,
        videoId,
        streamUrl: streamInfo.streamUrl,
        proxyUrl,
        mimeType: streamInfo.mimeType,
        source: streamInfo.source || 'applecloud',
        fallbackToIframe: false,
      });
      return;
    }

    // When direct audio extraction is restricted by YouTube datacenter bot guard,
    // signal client audio engine to gracefully fallback to YouTube iframe + 19.5kHz native carrier
    res.json({
      success: false,
      videoId,
      streamUrl: null,
      proxyUrl: null,
      mimeType: null,
      fallbackToIframe: true,
      message: 'Direct server stream restricted by upstream guard; using unoccluded iframe + native carrier anchor.',
    });
  } catch (err: unknown) {
    console.error('Error in /api/ytplay-audio:', err);
    res.json({
      success: false,
      videoId,
      streamUrl: null,
      proxyUrl: null,
      mimeType: null,
      fallbackToIframe: true,
      message: (err as Error).message,
    });
  }
};

router.get('/ytplay-audio', handleYtPlayAudio);
router.get('/ytplay-audio/:videoId', handleYtPlayAudio);

/**
 * GET /api/audio-proxy
 * GET /api/audio-proxy/:videoId
 * Proxies audio byte stream supporting HTTP Range requests (206 Partial Content)
 * for native HTML5 audio seeking and continuous background playback.
 */
const handleAudioProxy = async (req: Request, res: Response): Promise<void> => {
  let targetUrl = req.query.url as string;
  const videoId = ((req.params.videoId || req.query.id || req.query.videoId) as string)?.trim() || '';
  const title = (req.query.title as string)?.trim() || '';
  const artist = (req.query.artist as string)?.trim() || '';

  if (!targetUrl && (videoId || title)) {
    const resolved = await resolveAudioStream(videoId, title, artist);
    if (resolved) {
      targetUrl = resolved.streamUrl;
    }
  }

  if (!targetUrl) {
    res.status(400).json({ error: 'targetUrl query, valid videoId, or song title is required' });
    return;
  }

  const abortController = new AbortController();
  req.on('close', () => {
    abortController.abort();
  });

  try {
    const upstreamHeaders: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      Accept: '*/*',
      'Accept-Encoding': 'identity;q=1, *;q=0',
    };

    // Forward Range header from client for audio seeking & buffering
    if (req.headers.range) {
      upstreamHeaders['Range'] = req.headers.range as string;
    }

    const upstreamRes = await fetch(targetUrl, {
      headers: upstreamHeaders,
      signal: abortController.signal,
    });

    if (!upstreamRes.ok && upstreamRes.status !== 206) {
      console.warn(`[AudioProxy] Upstream returned status ${upstreamRes.status}`);
      res.status(upstreamRes.status).json({
        error: `Upstream audio error: ${upstreamRes.status} ${upstreamRes.statusText}`,
      });
      return;
    }

    // Set response headers
    res.status(upstreamRes.status);

    const contentType = upstreamRes.headers.get('content-type') || 'audio/webm';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600');

    const contentLength = upstreamRes.headers.get('content-length');
    if (contentLength) {
      res.setHeader('Content-Length', contentLength);
    }

    const contentRange = upstreamRes.headers.get('content-range');
    if (contentRange) {
      res.setHeader('Content-Range', contentRange);
    }

    if (upstreamRes.body) {
      const stream = Readable.fromWeb(upstreamRes.body as any);
      stream.pipe(res);
    } else {
      res.end();
    }
  } catch (err: unknown) {
    if ((err as Error).name === 'AbortError') {
      return;
    }
    console.error('[AudioProxy] Stream proxy error:', err);
    if (!res.headersSent) {
      res.status(502).json({ error: 'Audio proxy streaming error', details: (err as Error).message });
    }
  }
};

router.get('/audio-proxy', handleAudioProxy);
router.get('/audio-proxy/:videoId', handleAudioProxy);

/**
 * Build a valid 1-second 44.1kHz 16-bit mono PCM WAV with an ultrasonic 19.2kHz carrier wave.
 * Non-zero samples prevent Chromium AudioSilenceDetector from dropping background notifications.
 */
function buildCarrierWavBuffer(): Buffer {
  const sampleRate = 44100;
  const numChannels = 1;
  const bitsPerSample = 16;
  const numSamples = 44100;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = numSamples * blockAlign;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(numChannels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(bitsPerSample, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  // 55Hz ultra-low continuous carrier inside hardware passband so AudioSilenceDetector never drops the session
  const freq = 55;
  const amp = 900;
  for (let i = 0; i < numSamples; i++) {
    const sample = Math.round(amp * Math.sin((2 * Math.PI * freq * i) / sampleRate));
    buf.writeInt16LE(sample, 44 + i * 2);
  }
  return buf;
}

const CARRIER_WAV_BUFFER = buildCarrierWavBuffer();

router.get(['/carrier-audio.wav', '/carrier-audio.mp3'], (_req: Request, res: Response) => {
  res.setHeader('Content-Type', 'audio/wav');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Length', CARRIER_WAV_BUFFER.length.toString());
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(CARRIER_WAV_BUFFER);
});

// Legacy GET /api/stream/:videoId route
router.get('/stream/:videoId', async (req: Request, res: Response): Promise<void> => {
  const { videoId } = req.params;

  if (!videoId || !/^[a-zA-Z0-9-_]{11}$/.test(videoId)) {
    res.status(400).json({ error: 'Invalid videoId' });
    return;
  }

  const streamInfo = await resolveAudioStream(videoId);
  if (streamInfo) {
    res.json({
      streamable: true,
      videoId,
      streamUrl: streamInfo.streamUrl,
      proxyUrl: `/api/audio-proxy?url=${encodeURIComponent(streamInfo.streamUrl)}&id=${videoId}`,
      mimeType: streamInfo.mimeType,
    });
    return;
  }

  res.json({
    streamable: false,
    videoId,
    provider: 'youtube',
    message: 'Server stream restricted by datacenter bot guard; delegating to client audio engine.',
  });
});

export default router;
