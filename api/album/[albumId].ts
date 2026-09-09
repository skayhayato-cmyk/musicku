import { handleAlbum } from '../../server/handlers.js';

export default async function handler(req: any, res: any) {
  const albumId = (req.query.albumId as string) || (req.query._albumId_ as string) || '';
  try {
    res.status(200).json(await handleAlbum(albumId));
  } catch (err) {
    console.error('Error fetching album:', err);
    res.status(500).json({ error: 'Failed to fetch album' });
  }
}
