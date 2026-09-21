import React, { useState, useEffect, useRef } from 'react';
import { useUIStore } from '../../store/uiStore';
import { api } from '../../lib/api';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  Headphones,
  TrendingUp,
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

  // Debounced live suggestions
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
      className="sticky top-0 z-30 flex items-center justify-between px-4 md:px-8 py-3 ios-glass border-b border-white/10"
    >
      {/* Left: Navigation history controls & mobile brand */}
      <div className="flex items-center gap-2">
        {/* Mobile brand logo */}
        <div
          onClick={() => navigate('home')}
          className="md:hidden flex items-center cursor-pointer mr-1.5"
          title="Beranda"
        >
          <img
            src="https://clooud.my.id/uploder/uploads/gLlySN.png"
            alt="Logo"
            className="h-7 w-auto max-w-[120px] object-contain active:scale-95 transition-transform"
            onError={(e) => {
              (e.target as HTMLImageElement).src = '/logo.png';
            }}
          />
        </div>

        <button
          onClick={goBack}
          disabled={!canGoBack()}
          className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:hover:bg-white/10 text-white flex items-center justify-center transition-all active:scale-95 border border-white/10"
          title="Go back"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          onClick={goForward}
          disabled={!canGoForward()}
          className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:hover:bg-white/10 text-white flex items-center justify-center transition-all active:scale-95 border border-white/10"
          title="Go forward"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Center: Search input with live suggestion dropdown */}
      <div className="relative flex-1 max-w-md mx-4">
        <div className="relative flex items-center">
          <Search className="absolute left-3.5 w-4 h-4 text-white/50 pointer-events-none" />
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
            className="w-full bg-white/[0.08] hover:bg-white/[0.12] focus:bg-white/[0.14] border border-white/10 focus:border-white/50 text-white placeholder-white/50 text-sm rounded-full pl-10 pr-9 py-2 transition-all focus:outline-none focus:ring-2 focus:ring-white/20 shadow-inner"
          />
          {searchQuery && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSuggestions([]);
              }}
              className="absolute right-3 p-0.5 rounded-full text-[#b3b3b3] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Live suggestions popover */}
        {isOpenSuggestions && suggestions.length > 0 && (
          <div
            ref={dropdownRef}
            className="absolute left-0 right-0 top-full mt-2 bg-[#282828] border border-white/10 rounded-2xl shadow-2xl overflow-hidden py-1.5 z-50 text-sm"
          >
            <div className="px-3 py-1.5 text-[11px] font-semibold text-[#b3b3b3] uppercase tracking-wider flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-white" /> Saran Pencarian
            </div>
            {suggestions.map((suggestion, idx) => (
              <button
                key={`${suggestion}-${idx}`}
                onClick={() => handleSelectSuggestion(suggestion)}
                className="w-full px-3.5 py-2 text-left text-white hover:bg-white/10 flex items-center gap-3 transition-colors"
              >
                <Search className="w-3.5 h-3.5 text-[#b3b3b3] shrink-0" />
                <span className="truncate">{suggestion}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Right: PWA Install + Audio Streaming status badge */}
      <div className="flex items-center gap-2 sm:gap-3">
        <PWAInstallButton variant="topbar" />
        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-medium text-white/80">
          <div className="w-2 h-2 rounded-full bg-[#1db954] animate-pulse" />
          <Headphones className="w-3.5 h-3.5 text-white" />
          <span>Streaming Live</span>
        </div>
      </div>
    </header>
  );
};
