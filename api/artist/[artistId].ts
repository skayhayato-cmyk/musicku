import { handleArtist } from '../../server/handlers.js';

export default async function handler(req: any, res: any) {
  const artistId = (req.query.artistId as string) || (req.query._artistId_ as string) || '';
  try {
    res.status(200).json(await handleArtist(artistId));
  } catch (err) {
    console.error('Error fetching artist:', err);
    res.status(500).json({ error: 'Failed to fetch artist' });
  }
}
