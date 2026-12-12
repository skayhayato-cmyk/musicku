import React, { useState, useEffect, useRef } from 'react';
import { useUIStore } from '../../store/uiStore';
import { api } from '../../lib/api';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  TrendingUp,
  Library,
} from 'lucide-react';

export const TopBar: React.FC = () => {
  const {
    activePage,
    searchQuery,
    setSearchQuery,
    navigate,
    goBack,
    goForward,
    canGoBack,
    canGoForward,
  } = useUIStore();

  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isOpenSuggestions, setIsOpenSuggestions] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Debounced live suggestions from /api/ytmusic/suggestions
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const results = await api.getSuggestions(searchQuery);
        setSuggestions(results);
      } catch {
        setSuggestions([]);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        inputRef.current &&
        !inputRef.current.contains(e.target as Node)
      ) {
        setIsOpenSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSelectSuggestion = (text: string) => {
    setSearchQuery(text);
    setIsOpenSuggestions(false);
    navigate('search');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      setIsOpenSuggestions(false);
      navigate('search');
    }
  };

  return (
    <header
      id="app-topbar"
      className="sticky top-0 z-30 flex items-center justify-between gap-4 md:gap-8 px-4 md:px-6 py-2.5 ios-glass md:rounded-full"
    >
      {/* Zone 1: Brand / History Controls */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="md:hidden flex items-center cursor-pointer mr-1 min-h-[40px]"
          title="Beranda"
        >
          <img
            src="/logo-transparent.png"
            alt="nexamusic"
            referrerPolicy="no-referrer"
            className="h-7 w-auto max-w-[110px] object-contain active:scale-95 transition-transform"
            onError={(e) => {
              (e.target as HTMLImageElement).src = '/logo.png';
            }}
          />
        </button>

        <button
          onClick={goBack}
          disabled={!canGoBack()}
          className="w-9 h-9 rounded-full ios-pill disabled:opacity-35 text-white flex items-center justify-center active:scale-95"
          title="Kembali"
          aria-label="Go back"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          onClick={goForward}
          disabled={!canGoForward()}
          className="hidden sm:flex w-9 h-9 rounded-full ios-pill disabled:opacity-35 text-white items-center justify-center active:scale-95"
          title="Maju"
          aria-label="Go forward"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Zone 2: Frosted Liquid Glass Search Capsule */}
      <div className="relative flex-1 max-w-lg">
        <div className="relative flex items-center">
          <Search className="absolute left-3.5 w-4 h-4 text-white/55 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Cari lagu, artis, atau album..."
            value={searchQuery}
            onFocus={() => setIsOpenSuggestions(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setIsOpenSuggestions(true);
              if (activePage !== 'search' && e.target.value.trim().length > 1) {
                navigate('search');
              }
            }}
            onKeyDown={handleKeyDown}
            className="w-full bg-white/[0.08] hover:bg-white/[0.12] focus:bg-white/[0.15] border border-white/15 focus:border-white/40 text-white placeholder-white/45 text-sm rounded-full pl-10 pr-9 py-2 transition-all focus:outline-none focus:ring-2 focus:ring-sky-200/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]"
          />
          {searchQuery && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSuggestions([]);
              }}
              className="absolute right-2.5 p-1 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Liquid Glass Live Suggestions Popover */}
        {isOpenSuggestions && suggestions.length > 0 && (
          <div
            ref={dropdownRef}
            className="absolute left-0 right-0 top-full mt-2 ios-glass-sheet rounded-3xl overflow-hidden py-2 z-50 text-sm"
          >
            <div className="px-4 py-1.5 text-[11px] font-semibold text-white/55 tracking-wide flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-sky-200" />
              <span>Saran Pencarian</span>
            </div>
            {suggestions.map((suggestion, idx) => (
              <button
                key={`${suggestion}-${idx}`}
                onClick={() => handleSelectSuggestion(suggestion)}
                className="w-full px-4 py-2.5 text-left text-white/90 hover:text-white hover:bg-white/10 flex items-center gap-3 transition-colors"
              >
                <Search className="w-3.5 h-3.5 text-white/50 shrink-0" />
                <span className="truncate">{suggestion}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Zone 3: Single Primary Library Action */}
      <div className="flex items-center shrink-0">
        <button
          onClick={() => navigate('library')}
          className="ios-pill px-4 py-2 rounded-full text-xs font-semibold text-white flex items-center gap-2 whitespace-nowrap shrink-0 active:scale-95"
        >
          <Library className="w-3.5 h-3.5 text-sky-200" />
          <span className="hidden sm:inline">Koleksi</span>
        </button>
      </div>
    </header>
  );
};
