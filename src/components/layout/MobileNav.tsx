import React, { useRef, useState } from 'react';
import { useUIStore } from '../../store/uiStore';
import { Home, Search, Library, Heart, ImagePlus } from 'lucide-react';
import { motion } from 'motion/react';

const NAV_ITEMS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'liked', label: 'Liked', icon: Heart },
  { id: 'poster', label: 'Poster', icon: ImagePlus },
] as const;

export const MobileNav: React.FC = () => {
  const { activePage, navigate } = useUIStore();
  const navRef = useRef<HTMLElement>(null);
  const [isSwiping, setIsSwiping] = useState(false);

  const selectByPointerX = (clientX: number) => {
    if (!navRef.current) return;
    const rect = navRef.current.getBoundingClientRect();
    const relX = Math.max(0, Math.min(rect.width - 1, clientX - rect.left));
    const idx = Math.min(
      NAV_ITEMS.length - 1,
      Math.max(0, Math.floor((relX / rect.width) * NAV_ITEMS.length))
    );
    const targetId = NAV_ITEMS[idx].id;
    if (activePage !== targetId) {
      navigate(targetId);
    }
  };

  return (
    <div className="md:hidden fixed bottom-2.5 left-0 right-0 z-40 px-4 pointer-events-none flex justify-center">
      <nav
        ref={navRef}
        id="app-mobilenav"
        aria-label="Mobile Navigation"
        onPointerDown={(e) => {
          setIsSwiping(true);
          selectByPointerX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (isSwiping) {
            selectByPointerX(e.clientX);
          }
        }}
        onPointerUp={() => setIsSwiping(false)}
        onPointerCancel={() => setIsSwiping(false)}
        className="pointer-events-auto w-full max-w-sm ios-floating-dock rounded-full h-14 p-1.5 grid grid-cols-5 items-center touch-pan-y select-none relative"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`relative z-10 min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-full text-xs font-semibold ios-btn-120 ${
                isActive ? 'text-white' : 'text-white/65 hover:text-white'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="mobile-dock-liquid-pill"
                  transition={{ type: 'spring', stiffness: 520, damping: 36, mass: 0.65 }}
                  className="absolute inset-0 rounded-full ios-liquid-lens -z-10"
                />
              )}
              <Icon
                className={`w-[18px] h-[18px] transition-transform duration-200 ${
                  isActive ? 'stroke-[2.4] scale-105 text-white' : 'stroke-[1.9]'
                }`}
              />
              <span className="text-[10px] tracking-tight whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
