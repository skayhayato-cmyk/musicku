import { Router, Request, Response } from 'express';
import { handleSuggestions, handleSearch } from '../handlers.js';

const router = Router();

router.get('/suggestions', async (req: Request, res: Response): Promise<void> => {
  const query = ((req.query.q as string) || '').trim();
  try {
    res.json(await handleSuggestions(query));
  } catch (err) {
    console.error('Error fetching suggestions:', err);
    res.json({ suggestions: [] });
  }
});

router.get('/search', async (req: Request, res: Response): Promise<void> => {
  const query = ((req.query.q as string) || '').trim();
  const type = ((req.query.type as string) || 'all').toLowerCase();
  try {
    res.json(await handleSearch(query, type));
  } catch (err) {
    console.error('Error during search:', err);
    res.status(500).json({ error: 'Search failed', details: (err as Error).message });
  }
});

export default router;
