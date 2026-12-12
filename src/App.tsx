import React, { lazy, Suspense, useEffect } from 'react';
import { useUIStore } from './store/uiStore';
import { usePlayerStore } from './store/playerStore';
import { getBestThumbnail } from './lib/utils';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { PlayerBar } from './components/layout/PlayerBar';
import { MobileNav } from './components/layout/MobileNav';
import { QueueDrawer } from './components/player/QueueDrawer';
import { NowPlaying } from './components/player/NowPlaying';
import { LyricsSideDrawer } from './components/player/LyricsSideDrawer';
import { ToastContainer } from './components/ui/Toast';
import { CreatePlaylistModal, AddToPlaylistModal } from './components/ui/Modal';
import { AutoplayBanner } from './components/ui/AutoplayBanner';
import { Home } from './pages/Home';
import { Search } from './pages/Search';
import { Library } from './pages/Library';
import { PlaylistDetail } from './pages/PlaylistDetail';
import { AlbumDetail } from './pages/AlbumDetail';
import { ArtistDetail } from './pages/ArtistDetail';

// Loaded on demand: the poster editor is not needed to play music
const Poster = lazy(() => import('./pages/Poster'));

export default function App() {
  const { activePage } = useUIStore();
  const {
    currentSong,
    togglePlay,
    nextSong,
    previousSong,
    seekTo,
    currentTime,
    volume,
    setVolume,
    toggleMute,
    isNowPlayingOpen,
    setNowPlayingOpen,
    isQueueOpen,
    setQueueOpen,
    isLyricsOpen,
    setLyricsOpen,
  } = usePlayerStore();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        seekTo(currentTime + 5);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        seekTo(Math.max(0, currentTime - 5));
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        setVolume(Math.min(100, volume + 5));
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        setVolume(Math.max(0, volume - 5));
      } else if (e.key === 'm' || e.key === 'M') {
        toggleMute();
      } else if (e.key === 'n' || e.key === 'N') {
        nextSong();
      } else if (e.key === 'p' || e.key === 'P') {
        previousSong();
      } else if (e.key === 'l' || e.key === 'L') {
        if (window.innerWidth < 768) {
          if (!isNowPlayingOpen) setNowPlayingOpen(true);
          setLyricsOpen(true);
        } else {
          setLyricsOpen(!isLyricsOpen);
        }
      } else if (e.key === 'q' || e.key === 'Q') {
        setQueueOpen(!isQueueOpen);
      } else if (e.key === 'Escape') {
        if (isNowPlayingOpen) setNowPlayingOpen(false);
        if (isQueueOpen) setQueueOpen(false);
        if (isLyricsOpen) setLyricsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    togglePlay,
    nextSong,
    previousSong,
    seekTo,
    currentTime,
    volume,
    setVolume,
    toggleMute,
    isNowPlayingOpen,
    setNowPlayingOpen,
    isQueueOpen,
    setQueueOpen,
    isLyricsOpen,
    setLyricsOpen,
  ]);

  const renderContent = () => {
    switch (activePage) {
      case 'home':
        return <Home />;
      case 'search':
        return <Search />;
      case 'library':
      case 'liked':
        return <Library />;
      case 'playlist':
        return <PlaylistDetail />;
      case 'album':
        return <AlbumDetail />;
      case 'artist':
        return <ArtistDetail />;
      case 'poster':
        return (
          <Suspense fallback={<p className="text-sm text-white/60">Membuka editor poster…</p>}>
            <Poster />
          </Suspense>
        );
      default:
        return <Home />;
    }
  };

  const ambientCover = currentSong ? getBestThumbnail(currentSong.thumbnails) : null;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#050810] text-white relative md:p-3 md:gap-3">
      {/* Crisp Unblurred Backdrop for Zero-Blur Crystal Liquid Glass */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-0 select-none">
        {ambientCover && (
          <img
            src={ambientCover}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-28 transition-opacity duration-700"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 18% 8%, rgba(125, 211, 252, 0.16), transparent 55%), radial-gradient(circle at 85% 22%, rgba(165, 180, 252, 0.14), transparent 55%), linear-gradient(180deg, rgba(5, 8, 16, 0.56) 0%, rgba(5, 8, 16, 0.72) 60%, rgba(4, 6, 13, 0.90) 100%)',
          }}
        />
      </div>

      {/* Floating Clear Glass Sidebar */}
      <Sidebar />

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden relative z-10 md:gap-3">
        <TopBar />

        <main
          id="main-scroll-container"
          className="flex-1 overflow-y-auto overflow-x-hidden px-4 md:px-6 py-4 md:py-5"
        >
          {renderContent()}
        </main>

        <PlayerBar />
        <MobileNav />
      </div>

      <QueueDrawer />
      <LyricsSideDrawer />
      <NowPlaying />

      <CreatePlaylistModal />
      <AddToPlaylistModal />
      <ToastContainer />
      <AutoplayBanner />
    </div>
  );
}
