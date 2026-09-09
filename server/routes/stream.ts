import { Router, Request, Response } from 'express';
import play from 'play-dl';

const router = Router();

// GET /api/stream/:videoId
router.get('/stream/:videoId', async (req: Request, res: Response): Promise<void> => {
  const { videoId } = req.params;

  if (!videoId || !/^[a-zA-Z0-9-_]{11}$/.test(videoId)) {
    res.status(400).json({ error: 'Invalid videoId' });
    return;
  }

  try {
    const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;

    // Attempt to extract stream using play-dl
    try {
      const stream = await play.stream(videoUrl);
      if (stream && stream.stream) {
        res.setHeader('Content-Type', stream.type || 'audio/webm');
        stream.stream.pipe(res);
        return;
      }
      if ((stream as any)?.url) {
        res.redirect((stream as any).url);
        return;
      }
    } catch (streamErr: unknown) {
      // Cloud datacenter bot protection may prevent raw play-dl server stream extraction
      console.log(`[Stream] Server stream unavailable for ${videoId}:`, (streamErr as Error).message);
    }

    // Return status indicating client-side player engine should take over
    res.json({
      streamable: false,
      videoId,
      provider: 'youtube',
      message: 'Server stream restricted by datacenter bot guard; delegating to client audio engine.',
    });
  } catch (err: unknown) {
    console.error('Error in stream route:', err);
    res.status(500).json({ error: 'Failed to extract audio stream', videoId });
  }
});

export default router;
