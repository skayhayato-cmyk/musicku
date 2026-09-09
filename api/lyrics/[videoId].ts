import { handleLyrics } from '../../server/handlers.js';

export default async function handler(req: any, res: any) {
  const videoId = (req.query.videoId as string) || (req.query._videoId_ as string) || '';
  const title = (req.query.title as string) || '';
  const artist = (req.query.artist as string) || '';
  const durationParam = req.query.duration ? parseInt(req.query.duration as string, 10) : undefined;
  const force = req.query.force === 'true';
  try {
    res.status(200).json(await handleLyrics(videoId, title, artist, durationParam, force));
  } catch (err) {
    console.error('Error fetching lyrics:', err);
    res.status(200).json({ plainLyrics: null, syncedLyrics: null, source: 'none' });
  }
}
