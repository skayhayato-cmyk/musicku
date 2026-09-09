import { handleSong } from '../../server/handlers.js';

export default async function handler(req: any, res: any) {
  const videoId = (req.query.videoId as string) || (req.query._videoId_ as string) || '';
  try {
    res.status(200).json(await handleSong(videoId));
  } catch (err) {
    console.error('Error fetching song:', err);
    res.status(500).json({ error: 'Failed to fetch song' });
  }
}
