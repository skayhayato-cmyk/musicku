import { Router, Request, Response } from 'express';
import { Readable } from 'stream';
import play from 'play-dl';
import CryptoJS from 'crypto-js';

const router = Router();

// In-memory stream cache (1 hour TTL)
interface CachedStream {
  streamUrl: string;
  proxyUrl: string;
  mimeType: string;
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

function getSignificantWords(str: string): string[] {
  return normalizeMusicText(str)
    .split(' ')
    .filter((w) => w.length > 1);
}

function isStrictSongMatch(
  reqTitle: string,
  reqArtist: string | undefined,
  candTitle: string,
  candArtist: string
): boolean {
  const rawCandTitle = (candTitle || '').toLowerCase();
  const rawReqTitle = (reqTitle || '').toLowerCase();

  // Reject karaoke / instrumental / cover unless user specifically asked for them
  const isKaraokeOrCover = /karaoke|instrumental|tribute|piano version|guitar cover|synthesizer/i.test(rawCandTitle);
  const userWantsKaraoke = /karaoke|instrumental|tribute|cover/i.test(rawReqTitle);
  if (isKaraokeOrCover && !userWantsKaraoke) {
    return false;
  }

  const normReqTitle = normalizeMusicText(reqTitle);
  const normCandTitle = normalizeMusicText(candTitle);
  if (!normReqTitle || !normCandTitle) return false;

  const reqArtWords = reqArtist ? getSignificantWords(reqArtist) : [];
  const normCandArtist = normalizeMusicText(candArtist);

  // Exact normalized title match
  if (normReqTitle === normCandTitle) {
    if (reqArtWords.length === 0) return true;
    return reqArtWords.some((w) => normCandArtist.includes(w) || rawCandTitle.includes(w));
  }

  const reqTitleWords = getSignificantWords(reqTitle);
  const candTitleWords = getSignificantWords(candTitle);
  if (reqTitleWords.length === 0) return false;

  // Count how many required title words exist in candidate title
  const matchingWords = reqTitleWords.filter(
    (w) => candTitleWords.includes(w) || normCandTitle.includes(w)
  );
  const matchRatio = matchingWords.length / reqTitleWords.length;

  // For short titles (1-2 words), 100% of words must match. For longer, at least 75%.
  const minRatio = reqTitleWords.length <= 2 ? 1.0 : 0.75;
  if (matchRatio < minRatio) {
    return false;
  }

  // Verify artist if specified
  if (reqArtWords.length > 0) {
    const artMatches = reqArtWords.filter((w) => normCandArtist.includes(w) || rawCandTitle.includes(w));
    if (artMatches.length === 0) {
      return false;
    }
  }

  return true;
}

/**
 * Resolve direct high-speed audio stream from JioSaavn CDN (320kbps / 160kbps MP4)
 * with strict title & artist matching to prevent playing incorrect songs.
 */
async function resolveJioSaavnStream(
  title?: string,
  artist?: string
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

        const candTitle = item.title || item.song || '';
        const candArtist = item.singers || item.primary_artists || item.music || '';

        // Strict verification: Ensure candidate title and artist genuinely match requested song
        if (!isStrictSongMatch(cleanTitle, cleanArtist, candTitle, candArtist)) {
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

/**
 * Resolve audio stream URL from JioSaavn CDN (320kbps MP4) or public mirrors
 */
async function resolveAudioStream(
  videoId: string,
  title?: string,
  artist?: string
): Promise<{ streamUrl: string; mimeType: string } | null> {
  // 1. Check memory cache for this exact videoId
  if (videoId && /^[a-zA-Z0-9-_]{11}$/.test(videoId)) {
    const cached = streamCache.get(videoId);
    if (cached && Date.now() < cached.expireAt) {
      return { streamUrl: cached.streamUrl, mimeType: cached.mimeType };
    }
  }

  // 2. High-speed Priority: JioSaavn direct 320kbps MP4/AAC stream (~200ms)
  if (title) {
    try {
      const saavnResult = await resolveJioSaavnStream(title, artist);
      if (saavnResult) {
        if (videoId) {
          streamCache.set(videoId, {
            streamUrl: saavnResult.streamUrl,
            proxyUrl: `/api/audio-proxy?url=${encodeURIComponent(saavnResult.streamUrl)}&id=${videoId}`,
            mimeType: saavnResult.mimeType,
            expireAt: Date.now() + 6 * 60 * 60 * 1000,
          });
        }
        return saavnResult;
      }
    } catch {
      // ignore
    }
  }

  if (!videoId || !/^[a-zA-Z0-9-_]{11}$/.test(videoId)) {
    return null;
  }

  // Strategy 1: Public Invidious video audio stream formats for the EXACT videoId
  try {
    const instances = await getWorkingInvidiousInstances();
    for (const instance of instances.slice(0, 6)) {
      try {
        const apiUrl = `${instance}/api/v1/videos/${videoId}`;
        const res = await fetch(apiUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
          signal: AbortSignal.timeout(3000),
        });
        if (res.ok) {
          const videoData = await res.json();
          const audioFormats = (videoData.adaptiveFormats || []).filter(
            (f: any) => typeof f.type === 'string' && f.type.startsWith('audio/') && f.url
          );
          if (audioFormats.length > 0) {
            // Sort by bitrate / quality
            audioFormats.sort((a: any, b: any) => (b.bitrate || 0) - (a.bitrate || 0));
            for (const format of audioFormats.slice(0, 3)) {
              const streamUrl = format.url;
              const isPlayable = await verifyStreamPlayable(streamUrl);
              if (isPlayable) {
                const mimeType = format.type.split(';')[0] || 'audio/webm';
                streamCache.set(videoId, {
                  streamUrl,
                  proxyUrl: `/api/audio-proxy?url=${encodeURIComponent(streamUrl)}&id=${videoId}`,
                  mimeType,
                  expireAt: Date.now() + 60 * 60 * 1000,
                });
                return { streamUrl, mimeType };
              }
            }
          }
        }
      } catch {
        // Try next instance
      }
    }
  } catch {
    // ignore
  }

  // Strategy 2: Public Piped instances for the EXACT videoId
  const PIPED_INSTANCES = [
    'https://pipedapi.kavin.rocks',
    'https://api.piped.privacydev.net',
    'https://piped-api.garudalinux.org',
    'https://api-piped.mha.fi',
  ];
  for (const piped of PIPED_INSTANCES) {
    try {
      const res = await fetch(`${piped}/streams/${videoId}`, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        const data = await res.json();
        const audioStreams = data.audioStreams || [];
        if (audioStreams.length > 0) {
          audioStreams.sort((a: any, b: any) => (b.bitrate || 0) - (a.bitrate || 0));
          for (const s of audioStreams.slice(0, 2)) {
            if (s.url) {
              const isPlayable = await verifyStreamPlayable(s.url);
              if (isPlayable) {
                const mimeType = s.mimeType || 'audio/webm';
                streamCache.set(videoId, {
                  streamUrl: s.url,
                  proxyUrl: `/api/audio-proxy?url=${encodeURIComponent(s.url)}&id=${videoId}`,
                  mimeType,
                  expireAt: Date.now() + 60 * 60 * 1000,
                });
                return { streamUrl: s.url, mimeType };
              }
            }
          }
        }
      }
    } catch {
      // Try next
    }
  }

  // Strategy 3: Try play-dl stream extraction for the EXACT videoId
  try {
    const stream = await play.stream(`https://www.youtube.com/watch?v=${videoId}`);
    if ((stream as any)?.url) {
      const streamUrl = (stream as any).url;
      const isPlayable = await verifyStreamPlayable(streamUrl);
      if (isPlayable) {
        const mimeType = stream.type || 'audio/webm';
        streamCache.set(videoId, {
          streamUrl,
          proxyUrl: `/api/audio-proxy?url=${encodeURIComponent(streamUrl)}&id=${videoId}`,
          mimeType,
          expireAt: Date.now() + 60 * 60 * 1000,
        });
        return { streamUrl, mimeType };
      }
    }
  } catch {
    // Cloud datacenter protection expected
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

  if (!videoId && !title) {
    res.status(400).json({ error: 'videoId or title is required' });
    return;
  }

  try {
    const streamInfo = await resolveAudioStream(videoId, title, artist);

    if (streamInfo) {
      const proxyUrl = `/api/audio-proxy?url=${encodeURIComponent(streamInfo.streamUrl)}&id=${encodeURIComponent(videoId)}`;
      res.json({
        success: true,
        videoId,
        streamUrl: streamInfo.streamUrl,
        proxyUrl,
        mimeType: streamInfo.mimeType,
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
 * GET /api/carrier-audio.mp3
 * Serves a valid continuous 32kbps silent MP3 stream over HTTP
 * Acts as an active audio anchor for Android / PWA background playback
 */
router.get('/carrier-audio.mp3', (_req: Request, res: Response) => {
  const frameHeader = Buffer.from([0xFF, 0xFB, 0x30, 0xC4]); // MPEG-1 Layer 3, 32kbps, 44100Hz mono
  const frameSize = 104;
  const numFrames = 100; // ~2.6 seconds per loop
  const buf = Buffer.alloc(numFrames * frameSize);

  for (let i = 0; i < numFrames; i++) {
    frameHeader.copy(buf, i * frameSize);
  }

  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Length', buf.length.toString());
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(buf);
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
