import { handleSuggestions } from '../server/handlers.js';

export default async function handler(req: any, res: any) {
  const query = ((req.query?.q as string) || '').trim();
  try {
    res.status(200).json(await handleSuggestions(query));
  } catch (err) {
    console.error('Error fetching suggestions:', err);
    res.status(200).json({ suggestions: [] });
  }
}
