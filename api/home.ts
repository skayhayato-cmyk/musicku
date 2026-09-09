import { handleHome } from '../server/handlers.js';

export default async function handler(req: any, res: any) {
  const isRefresh = req.query?.refresh === 'true' || req.query?.random === 'true';
  try {
    res.status(200).json(await handleHome(isRefresh));
  } catch (err) {
    console.error('Error fetching home data:', err);
    res.status(500).json({ error: 'Failed to fetch home sections' });
  }
}
