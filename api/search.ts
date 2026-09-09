import { handleSearch } from '../server/handlers.js';

export default async function handler(req: any, res: any) {
  const query = ((req.query?.q as string) || '').trim();
  const type = ((req.query?.type as string) || 'all').toLowerCase();
  try {
    res.status(200).json(await handleSearch(query, type));
  } catch (err) {
    console.error('Error during search:', err);
    res.status(500).json({ error: 'Search failed', details: (err as Error).message });
  }
}
