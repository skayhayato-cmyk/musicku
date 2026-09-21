import React, { useState } from 'react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { Download, Share, PlusSquare, X, CheckCircle2, Music, Sparkles } from 'lucide-react';

interface PWAInstallButtonProps {
  variant?: 'topbar' | 'sidebar' | 'banner';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'topbar' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [installedNotice, setInstalledNotice] = useState(false);

  // If already running in standalone mode (installed PWA)
  if (isInstalled) {
    return null;
  }

  const handleTrigger = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) {
        setInstalledNotice(true);
        setTimeout(() => setInstalledNotice(false), 4000);
      }
    } else {
      setShowGuide(true);
    }
  };

  // Sidebar variant
  if (variant === 'sidebar') {
    return (
      <>
        <button
          onClick={handleTrigger}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-200 bg-[#1db954]/15 hover:bg-[#1db954]/25 text-[#1db954] hover:text-[#1ed760] border border-[#1db954]/30 hover:border-[#1db954]/50 shadow-sm group active:scale-95 text-left"
          title="Pasang aplikasi nexamusic di HP atau Laptop"
        >
          <div className="w-6 h-6 rounded-lg bg-[#1db954] flex items-center justify-center text-black shrink-0 group-hover:scale-110 transition-transform">
            <Download className="w-3.5 h-3.5 stroke-[2.5]" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="block text-xs font-bold leading-tight">Pasang Aplikasi</span>
            <span className="block text-[10px] text-white/60 truncate">Putar latar belakang</span>
          </div>
        </button>

        {showGuide && <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />}
      </>
    );
  }

  // Banner variant (can be used on Mobile or Welcome cards)
  if (variant === 'banner') {
    return (
      <>
        <div className="flex items-center justify-between p-3.5 rounded-2xl bg-gradient-to-r from-[#181818] via-[#121212] to-[#181818] border border-[#1db954]/30 shadow-xl mb-4">
          <div className="flex items-center gap-3 min-w-0 pr-2">
            <div className="w-10 h-10 rounded-xl bg-[#1db954] flex items-center justify-center text-black shrink-0 shadow-lg shadow-[#1db954]/20">
              <Download className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5 truncate">
                <span>Pasang Aplikasi nexamusic</span>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-[#1db954] text-black">
                  PWA
                </span>
              </h4>
              <p className="text-xs text-white/70 truncate">
                Nikmati musik di latar belakang saat layar mati seperti Spotify
              </p>
            </div>
          </div>
          <button
            onClick={handleTrigger}
            className="px-3.5 py-2 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-black font-bold text-xs shadow-md active:scale-95 transition-all shrink-0 flex items-center gap-1.5"
          >
            <span>Pasang</span>
          </button>
        </div>

        {showGuide && <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />}
      </>
    );
  }

  // Topbar variant (default)
  return (
    <>
      <button
        onClick={handleTrigger}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1db954]/20 hover:bg-[#1db954]/30 border border-[#1db954]/40 hover:border-[#1db954] text-xs font-semibold text-[#1ed760] hover:text-white transition-all active:scale-95 shadow-sm"
        title="Pasang nexamusic (PWA)"
      >
        <Download className="w-3.5 h-3.5 stroke-[2.5]" />
        <span className="hidden sm:inline">Pasang Aplikasi</span>
        <span className="sm:hidden">Pasang</span>
      </button>

      {showGuide && <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />}
    </>
  );
};

interface InstallGuideModalProps {
  isIOS: boolean;
  onClose: () => void;
}

const InstallGuideModal: React.FC<InstallGuideModalProps> = ({ isIOS, onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in">
      <div className="w-full max-w-sm rounded-3xl bg-[#181818] border border-white/15 p-6 shadow-2xl relative text-white">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/70 hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Icon & Title */}
        <div className="flex items-center gap-3 mb-4">
          <div className="h-12 flex items-center justify-center overflow-hidden">
            <img
              src="https://clooud.my.id/uploder/uploads/gLlySN.png"
              alt="Logo"
              className="h-10 w-auto max-w-[140px] object-contain"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/logo.png';
              }}
            />
          </div>
          <div>
            <h3 className="text-lg font-black text-white tracking-tight">Pasang Aplikasi</h3>
            <p className="text-xs text-emerald-400 font-medium flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> Pemutar Musik Layar Utama & Latar Belakang
            </p>
          </div>
        </div>

        {/* Value Prop */}
        <div className="bg-white/5 rounded-2xl p-3.5 border border-white/10 mb-4 text-xs text-white/80 space-y-2">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#1db954] shrink-0 mt-0.5" />
            <span>
              <strong>Latar Belakang Lancar:</strong> Musik tetap berputar saat layar HP terkunci atau saat berpindah aplikasi.
            </span>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#1db954] shrink-0 mt-0.5" />
            <span>
              <strong>Kontrol Lockscreen:</strong> Akses tombol Play/Pause, Next, Prev langsung dari notifikasi smartphone.
            </span>
          </div>
        </div>

        {/* Instructions */}
        {isIOS ? (
          <div className="space-y-3 mb-5 text-xs text-white/90">
            <p className="font-semibold text-white/70 uppercase tracking-wider text-[10px]">
              Petunjuk Pemasangan di iPhone / iPad (Safari):
            </p>
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white/5">
              <div className="w-7 h-7 rounded-lg bg-blue-600/30 text-blue-400 flex items-center justify-center shrink-0">
                <Share className="w-4 h-4" />
              </div>
              <span>1. Ketuk tombol <strong>Bagikan (Share)</strong> di bar bawah Safari.</span>
            </div>
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white/5">
              <div className="w-7 h-7 rounded-lg bg-[#1db954]/30 text-[#1db954] flex items-center justify-center shrink-0">
                <PlusSquare className="w-4 h-4" />
              </div>
              <span>2. Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.</span>
            </div>
          </div>
        ) : (
          <div className="space-y-3 mb-5 text-xs text-white/90">
            <p className="font-semibold text-white/70 uppercase tracking-wider text-[10px]">
              Petunjuk Pemasangan di Android / Chrome / Edge:
            </p>
            <div className="p-3 rounded-xl bg-white/5 space-y-2">
              <p>
                1. Buka menu titik tiga (⋮) di pojok kanan atas browser, atau klik ikon <strong>Pasang / Install</strong> di bilah alamat URL.
              </p>
              <p>
                2. Pilih <strong>Tambahkan ke Layar Utama</strong> atau <strong>Instal nexamusic</strong>.
              </p>
            </div>
          </div>
        )}

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-black font-bold text-sm transition-transform active:scale-95 shadow-lg shadow-[#1db954]/25"
        >
          Mengerti
        </button>
      </div>
    </div>
  );
};
