import React from 'react';
import { useUIStore } from '../../store/uiStore';
import { Home, Search, Library, Heart } from 'lucide-react';

export const MobileNav: React.FC = () => {
  const { activePage, navigate } = useUIStore();

  const navItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'library', label: 'Library', icon: Library },
    { id: 'liked', label: 'Liked', icon: Heart },
  ];

  return (
    <div className="md:hidden fixed bottom-2 left-0 right-0 z-40 px-4 pointer-events-none flex justify-center">
      <nav
        id="app-mobilenav"
        className="pointer-events-auto w-full max-w-xs ios-floating-dock rounded-full py-1.5 px-3 flex items-center justify-between shadow-2xl border border-white/15"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => navigate(item.id as any)}
              className={`flex flex-col items-center gap-0.5 py-1 px-3.5 rounded-full text-xs font-semibold transition-all duration-200 active:scale-90 ${
                isActive
                  ? 'text-white bg-white/20 shadow-[0_0_12px_rgba(255,255,255,0.25)] border border-white/20'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5] text-white' : 'stroke-2'}`} />
              <span className="text-[10px] tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
