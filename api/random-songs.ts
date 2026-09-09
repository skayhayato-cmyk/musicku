import { handleRandomSongs } from '../server/handlers.js';

export default async function handler(_req: any, res: any) {
  try {
    res.status(200).json(await handleRandomSongs());
  } catch (err) {
    console.error('Error fetching random songs:', err);
    res.status(500).json({ error: 'Failed to fetch random songs' });
  }
}
