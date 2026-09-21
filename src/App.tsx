import React, { useEffect } from 'react';
import { useUIStore } from './store/uiStore';
import { usePlayerStore } from './store/playerStore';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { PlayerBar } from './components/layout/PlayerBar';
import { MobileNav } from './components/layout/MobileNav';
import { QueueDrawer } from './components/player/QueueDrawer';
import { NowPlaying } from './components/player/NowPlaying';
import { LyricsSideDrawer } from './components/player/LyricsSideDrawer';
import { ToastContainer } from './components/ui/Toast';
import { CreatePlaylistModal, AddToPlaylistModal } from './components/ui/Modal';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import { AutoplayBanner } from './components/ui/AutoplayBanner';
import { Home } from './pages/Home';
import { Search } from './pages/Search';
import { Library } from './pages/Library';
import { PlaylistDetail } from './pages/PlaylistDetail';
import { AlbumDetail } from './pages/AlbumDetail';
import { ArtistDetail } from './pages/ArtistDetail';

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

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore shortcut when typing in input, textarea, etc.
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
      default:
        return <Home />;
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-gradient-to-b from-[#161616] via-[#0b0b0b] to-[#000000] text-white font-['Poppins',sans-serif] relative">
      {/* Dynamic Black & White Ambient Gradient Aura */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-0 select-none">
        <div className="absolute -top-[15%] left-1/4 w-[55vw] h-[50vh] rounded-full bg-gradient-to-br from-white/10 via-zinc-300/[0.04] to-transparent blur-3xl animate-ambient-1" />
        <div className="absolute top-[35%] -right-[12%] w-[45vw] h-[55vh] rounded-full bg-gradient-to-tl from-white/[0.07] via-zinc-500/[0.03] to-transparent blur-3xl animate-ambient-2" />
        <div className="absolute -bottom-[15%] -left-[10%] w-[50vw] h-[45vh] rounded-full bg-gradient-to-tr from-white/[0.05] via-zinc-700/[0.02] to-transparent blur-3xl animate-ambient-1" />
      </div>

      {/* Fixed Sidebar for desktop */}
      <Sidebar />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden relative z-10">
        <TopBar />

        {/* Scrollable Viewport */}
        <main
          id="main-scroll-container"
          className="flex-1 overflow-y-auto overflow-x-hidden px-4 md:px-8 py-6"
        >
          {renderContent()}
        </main>

        {/* Sticky Player Bar */}
        <PlayerBar />

        {/* Mobile Navigation */}
        <MobileNav />
      </div>

      {/* Queue Drawer */}
      <QueueDrawer />

      {/* Lyrics Side Drawer for Desktop & Tablet */}
      <LyricsSideDrawer />

      {/* Fullscreen Now Playing */}
      <NowPlaying />

      {/* Modals & Toasts */}
      <CreatePlaylistModal />
      <AddToPlaylistModal />
      <ToastContainer />
      <OfflineIndicator />
      <AutoplayBanner />
    </div>
  );
}
