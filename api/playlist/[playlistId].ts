import { handlePlaylist } from '../../server/handlers.js';

export default async function handler(req: any, res: any) {
  const playlistId = (req.query.playlistId as string) || (req.query._playlistId_ as string) || '';
  try {
    res.status(200).json(await handlePlaylist(playlistId));
  } catch (err) {
    console.error('Error fetching playlist:', err);
    res.status(500).json({ error: 'Failed to fetch playlist' });
  }
}
