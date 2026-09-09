import play from 'play-dl';

export default async function handler(req: any, res: any) {
  const videoId = (req.query.videoId as string) || (req.query._videoId_ as string) || '';

  if (!videoId || !/^[a-zA-Z0-9-_]{11}$/.test(videoId)) {
    res.status(400).json({ error: 'Invalid videoId' });
    return;
  }

  try {
    const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;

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
      console.log(`[Stream] Server stream unavailable for ${videoId}:`, (streamErr as Error).message);
    }

    res.status(200).json({
      streamable: false,
      videoId,
      provider: 'youtube',
      message: 'Server stream restricted; delegating to client audio engine.',
    });
  } catch (err: unknown) {
    console.error('Error in stream route:', err);
    res.status(500).json({ error: 'Failed to extract audio stream', videoId });
  }
}
