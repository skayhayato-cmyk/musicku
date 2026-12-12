// Vercel entry point for every /api/ytmusic/* route (see the rewrite in vercel.json).
// It mounts the same router that the local Express server uses.
import express from 'express';
import ytmusicRoutes from '../server/routes/ytmusic.js';

const app = express();
app.use('/api/ytmusic', ytmusicRoutes);

export default app;
