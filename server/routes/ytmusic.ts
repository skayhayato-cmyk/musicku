import { Router, Request, Response } from 'express';
import {
  handleHome,
  handleRandomSongs,
  handleSuggestions,
  handleSearch,
  handleSong,
  handleUpNext,
  handleAlbum,
  handleArtist,
  handleArtistSongs,
  handlePlaylist,
  handleLyrics,
} from '../handlers.js';
import { getYTMusic, getYTMusicStatus } from '../ytmusic.js';
import { resolveAudioStream } from './stream.js';

const router = Router();

/**
 * GET /api/ytmusic/status
 * Reports ytmusic-api initialization status & triggers warm-up
 */
router.get('/status', async (_req: Request, res: Response): Promise<void> => {
  try {
    await getYTMusic();
    res.json({
      ok: true,
      ...getYTMusicStatus(),
      endpoints: [
        '/api/ytmusic/status',
        '/api/ytmusic/home',
        '/api/ytmusic/random-songs',
        '/api/ytmusic/suggestions?q=...',
        '/api/ytmusic/search?q=...&type=all',
        '/api/ytmusic/song/:videoId',
        '/api/ytmusic/up-next/:videoId',
        '/api/ytmusic/album/:albumId',
        '/api/ytmusic/artist/:artistId',
        '/api/ytmusic/playlist/:playlistId',
        '/api/ytmusic/lyrics/:videoId',
        '/api/ytmusic/stream/:videoId',
      ],
    });
  } catch (err) {
    res.status(503).json({
      ok: false,
      ...getYTMusicStatus(),
      error: (err as Error).message,
    });
  }
});

router.get('/home', async (req: Request, res: Response): Promise<void> => {
  const isRefresh = req.query.refresh === 'true' || req.query.random === 'true';
  try {
    res.json(await handleHome(isRefresh));
  } catch (err) {
    console.error('YTMusic /home error:', err);
    res.status(500).json({ error: 'Failed to fetch home sections' });
  }
});

router.get('/random-songs', async (_req: Request, res: Response): Promise<void> => {
  try {
    res.json(await handleRandomSongs());
  } catch (err) {
    console.error('YTMusic /random-songs error:', err);
    res.status(500).json({ error: 'Failed to fetch random songs' });
  }
});

router.get('/suggestions', async (req: Request, res: Response): Promise<void> => {
  const query = ((req.query.q as string) || '').trim();
  try {
    res.json(await handleSuggestions(query));
  } catch (err) {
    console.error('YTMusic /suggestions error:', err);
    res.json({ suggestions: [] });
  }
});

router.get('/search', async (req: Request, res: Response): Promise<void> => {
  const query = ((req.query.q as string) || '').trim();
  const type = ((req.query.type as string) || 'all').toLowerCase();
  try {
    res.json(await handleSearch(query, type));
  } catch (err) {
    console.error('YTMusic /search error:', err);
    res.status(500).json({ error: 'Search failed', details: (err as Error).message });
  }
});

router.get('/song/:videoId', async (req: Request, res: Response): Promise<void> => {
  try {
    res.json(await handleSong(req.params.videoId));
  } catch (err) {
    console.error('YTMusic /song error:', err);
    res.status(500).json({ error: 'Failed to fetch song' });
  }
});

router.get('/up-next/:videoId', async (req: Request, res: Response): Promise<void> => {
  try {
    res.json(await handleUpNext(req.params.videoId));
  } catch (err) {
    console.error('YTMusic /up-next error:', err);
    res.json({ songs: [] });
  }
});

router.get('/album/:albumId', async (req: Request, res: Response): Promise<void> => {
  try {
    res.json(await handleAlbum(req.params.albumId));
  } catch (err) {
    console.error('YTMusic /album error:', err);
    res.status(500).json({ error: 'Failed to fetch album' });
  }
});

router.get('/artist/:artistId', async (req: Request, res: Response): Promise<void> => {
  try {
    res.json(await handleArtist(req.params.artistId));
  } catch (err) {
    console.error('YTMusic /artist error:', err);
    res.status(500).json({ error: 'Failed to fetch artist' });
  }
});

router.get('/artist/:artistId/songs', async (req: Request, res: Response): Promise<void> => {
  try {
    res.json(await handleArtistSongs(req.params.artistId));
  } catch (err) {
    console.error('YTMusic /artist songs error:', err);
    res.status(500).json({ error: 'Failed to fetch artist songs' });
  }
});

router.get('/playlist/:playlistId', async (req: Request, res: Response): Promise<void> => {
  try {
    res.json(await handlePlaylist(req.params.playlistId));
  } catch (err) {
    console.error('YTMusic /playlist error:', err);
    res.status(500).json({ error: 'Failed to fetch playlist' });
  }
});

router.get('/lyrics/:videoId', async (req: Request, res: Response): Promise<void> => {
  const title = (req.query.title as string) || '';
  const artist = (req.query.artist as string) || '';
  const durationParam = req.query.duration ? parseInt(req.query.duration as string, 10) : undefined;
  const force = req.query.force === 'true';
  try {
    res.json(await handleLyrics(req.params.videoId, title, artist, durationParam, force));
  } catch (err) {
    console.error('YTMusic /lyrics error:', err);
    res.json({ plainLyrics: null, syncedLyrics: null, source: 'none' });
  }
});

router.get('/stream/:videoId', async (req: Request, res: Response): Promise<void> => {
  const videoId = (req.params.videoId || '').trim();
  const title = (req.query.title as string)?.trim() || '';
  const artist = (req.query.artist as string)?.trim() || '';
  const duration = req.query.duration ? parseInt(req.query.duration as string, 10) : undefined;

  if (!videoId && !title) {
    res.status(400).json({ error: 'videoId or title is required' });
    return;
  }

  try {
    const hls = req.query.hls === '1';
    const streamInfo = await resolveAudioStream(videoId, title, artist, duration, { hls });
    if (streamInfo) {
      // Vercel has no audio proxy function, so the player uses the direct stream URL there
      const proxyUrl = process.env.VERCEL
        ? null
        : `/api/audio-proxy?url=${encodeURIComponent(streamInfo.streamUrl)}&id=${encodeURIComponent(videoId)}`;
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

    res.json({
      success: false,
      videoId,
      streamUrl: null,
      proxyUrl: null,
      mimeType: null,
      fallbackToIframe: true,
    });
  } catch (err) {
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
});

// Cover art is served from our own origin so the poster canvas can be downloaded
const IMAGE_HOSTS = /(^|\.)(googleusercontent\.com|ggpht\.com|ytimg\.com)$/;

router.get('/image', async (req: Request, res: Response): Promise<void> => {
  let url: URL;
  try {
    url = new URL(String(req.query.url || ''));
  } catch {
    res.status(400).json({ error: 'Invalid image URL' });
    return;
  }
  if (url.protocol !== 'https:' || !IMAGE_HOSTS.test(url.hostname)) {
    res.status(400).json({ error: 'Image host not allowed' });
    return;
  }

  try {
    const upstream = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000) });
    const type = upstream.headers.get('content-type') || '';
    if (!upstream.ok || !/^image\/(jpeg|png|webp|gif|avif)/.test(type)) {
      res.status(502).json({ error: 'Image unavailable' });
      return;
    }
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    res.status(502).json({ error: 'Image unavailable' });
  }
});

export default router;
