import { Router, Request, Response } from 'express';
import {
  handleHome,
  handleRandomSongs,
  handleSong,
  handleUpNext,
  handleAlbum,
  handleArtist,
  handlePlaylist,
  handleLyrics,
} from '../handlers.js';

const router = Router();

router.get('/home', async (req: Request, res: Response): Promise<void> => {
  const isRefresh = req.query.refresh === 'true' || req.query.random === 'true';
  try {
    res.json(await handleHome(isRefresh));
  } catch (err) {
    console.error('Error fetching home data:', err);
    res.status(500).json({ error: 'Failed to fetch home sections' });
  }
});

router.get('/random-songs', async (req: Request, res: Response): Promise<void> => {
  try {
    res.json(await handleRandomSongs());
  } catch (err) {
    console.error('Error fetching random songs:', err);
    res.status(500).json({ error: 'Failed to fetch random songs' });
  }
});

router.get('/song/:videoId', async (req: Request, res: Response): Promise<void> => {
  try {
    res.json(await handleSong(req.params.videoId));
  } catch (err) {
    console.error('Error fetching song:', err);
    res.status(500).json({ error: 'Failed to fetch song' });
  }
});

router.get('/up-next/:videoId', async (req: Request, res: Response): Promise<void> => {
  try {
    res.json(await handleUpNext(req.params.videoId));
  } catch (err) {
    console.error('Error fetching up-next songs:', err);
    res.json({ songs: [] });
  }
});

router.get('/album/:albumId', async (req: Request, res: Response): Promise<void> => {
  try {
    res.json(await handleAlbum(req.params.albumId));
  } catch (err) {
    console.error('Error fetching album:', err);
    res.status(500).json({ error: 'Failed to fetch album' });
  }
});

router.get('/artist/:artistId', async (req: Request, res: Response): Promise<void> => {
  try {
    res.json(await handleArtist(req.params.artistId));
  } catch (err) {
    console.error('Error fetching artist:', err);
    res.status(500).json({ error: 'Failed to fetch artist' });
  }
});

router.get('/playlist/:playlistId', async (req: Request, res: Response): Promise<void> => {
  try {
    res.json(await handlePlaylist(req.params.playlistId));
  } catch (err) {
    console.error('Error fetching playlist:', err);
    res.status(500).json({ error: 'Failed to fetch playlist' });
  }
});

router.get('/lyrics/:videoId', async (req: Request, res: Response): Promise<void> => {
  const title = (req.query.title as string) || '';
  const artist = (req.query.artist as string) || '';
  const durationParam = req.query.duration ? parseInt(req.query.duration as string, 10) : undefined;
  try {
    res.json(await handleLyrics(req.params.videoId, title, artist, durationParam));
  } catch (err) {
    console.error('Error fetching lyrics:', err);
    res.json({ plainLyrics: null, syncedLyrics: null, source: 'none' });
  }
});

export default router;
