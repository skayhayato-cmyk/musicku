import express from 'express';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import searchRoutes from './server/routes/search.js';
import songRoutes from './server/routes/song.js';
import streamRoutes from './server/routes/stream.js';
import ytmusicRoutes from './server/routes/ytmusic.js';
import { getYTMusic } from './server/ytmusic.js';

async function startServer() {
  const app = express();
  const PORT = 3000;
  const httpServer = http.createServer(app);

  app.use(express.json());

  // Health check endpoint
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Mount API routers
  app.use('/api/ytmusic', ytmusicRoutes);
  app.use('/api', searchRoutes);
  app.use('/api', songRoutes);
  app.use('/api', streamRoutes);

  // Catch-all for undefined /api/* endpoints - prevent Vite from returning index.html for missing API routes
  app.all('/api/*', (req, res) => {
    res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl || req.url}` });
  });

  // Pre-initialize YTMusic in background
  getYTMusic().catch((err) => {
    console.warn('Initial YTMusic warm-up warning:', err.message);
  });

  // Vite middleware in dev / static serve in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  function listenOnPort(port: number, attemptsLeft = 5) {
    httpServer.listen(port, '0.0.0.0', () => {
      console.log(`Server running on http://localhost:${port}`);
    });

    httpServer.once('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE' && attemptsLeft > 0) {
        console.warn(`Port ${port} in use, retrying in 500ms... (${attemptsLeft} remaining)`);
        setTimeout(() => {
          httpServer.close();
          listenOnPort(port, attemptsLeft - 1);
        }, 500);
      } else {
        console.error('Fatal server listen error:', err);
        process.exit(1);
      }
    });
  }

  const shutdown = () => {
    console.log('Shutting down server gracefully...');
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 2000).unref();
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  listenOnPort(PORT);
}

startServer();
