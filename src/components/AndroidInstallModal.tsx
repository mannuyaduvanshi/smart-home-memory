/**
 * Smart Home Memory - Android PWA Installation & Device Integration Modal
 * Handles Android Chrome/Browser 'beforeinstallprompt', standalone status detection,
 * Android home screen installation, and Android-specific mobile features.
 */

import React, { useState, useEffect } from 'react';
import { 
  Smartphone, 
  Download, 
  Check, 
  X, 
  Share2, 
  Sparkles, 
  Mic, 
  QrCode, 
  ShieldCheck, 
  Layers,
  ArrowRight,
  ExternalLink
} from 'lucide-react';
import { Heading3DIcon } from './Heading3DIcon';

interface AndroidInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AndroidInstallModal: React.FC<AndroidInstallModalProps> = ({ isOpen, onClose }) => {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    // Check if already installed as standalone PWA
    if (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true
    ) {
      setIsInstalled(true);
    }

    // Capture Android beforeinstallprompt
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    window.addEventListener('appinstalled', () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    });

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  if (!isOpen) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      setIsInstalling(true);
      try {
        deferredPrompt.prompt();
        const choiceResult = await deferredPrompt.userChoice;
        if (choiceResult.outcome === 'accepted') {
          setIsInstalled(true);
        }
      } catch (err) {
        console.error('PWA install prompt error:', err);
      } finally {
        setIsInstalling(false);
        setDeferredPrompt(null);
      }
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.origin);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
      
      <div className="bg-white rounded-3xl border border-[#E8E6DF] max-w-md w-full shadow-2xl overflow-hidden my-auto animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E8E6DF] dark:border-[#2D3342] flex items-center justify-between bg-[#FAF9F5] dark:bg-[#1E222A]">
          <div className="flex items-center gap-3">
            <Heading3DIcon 
              icon={<Smartphone className="w-5 h-5" />} 
              variant="teal" 
              size="sm" 
            />
            <div>
              <span className="text-[10px] font-bold tracking-wider uppercase text-[#2D5A43] dark:text-teal-300 bg-emerald-100/70 dark:bg-teal-950/80 px-2 py-0.5 rounded-md">
                Android Experience
              </span>
              <h2 className="text-base font-extrabold text-[#22211E] dark:text-white tracking-tight leading-tight mt-0.5">
                Install on Android Phone
              </h2>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-stone-200/70 hover:bg-stone-300 flex items-center justify-center text-stone-600 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          
          {isInstalled ? (
            <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-sm">
                <Check className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-emerald-950">App Installed on Android</h3>
              <p className="text-xs text-emerald-800 leading-relaxed">
                Smart Home Memory is running in standalone Android mode with full-screen support, haptic touch, and camera scanner.
              </p>
            </div>
          ) : (
            <>
              {/* Feature Highlights Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                
                <div className="p-3 rounded-2xl bg-[#FAF9F5] border border-stone-200/80 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#2D5A43]">
                    <Mic className="w-3.5 h-3.5" />
                    <span>Voice Assistant</span>
                  </div>
                  <p className="text-[11px] text-stone-600 leading-snug">
                    Hands-free voice recognition while walking around the house.
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-[#FAF9F5] border border-stone-200/80 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#2D5A43]">
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Camera Scanner</span>
                  </div>
                  <p className="text-[11px] text-stone-600 leading-snug">
                    Point camera at room doors or storage bins to view items instantly.
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-[#FAF9F5] border border-stone-200/80 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#2D5A43]">
                    <Layers className="w-3.5 h-3.5" />
                    <span>2D Floor Plan</span>
                  </div>
                  <p className="text-[11px] text-stone-600 leading-snug">
                    Smooth mobile touch pinch-to-zoom & room layout visualizer.
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-[#FAF9F5] border border-stone-200/80 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#2D5A43]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Secure PIN Vault</span>
                  </div>
                  <p className="text-[11px] text-stone-600 leading-snug">
                    Bank-level protected vault for passports, keys, and valuables.
                  </p>
                </div>

              </div>

              {/* Install Button (if 1-tap browser prompt available) */}
              {deferredPrompt ? (
                <button
                  onClick={handleInstallClick}
                  disabled={isInstalling}
                  className="w-full py-3.5 px-4 bg-gradient-to-r from-[#2D5A43] to-[#3B7A5B] hover:from-[#234634] hover:to-[#2D5A43] text-white rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 shadow-md active:scale-98 transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{isInstalling ? 'Installing App...' : '1-Tap Install on Android'}</span>
                </button>
              ) : (
                /* Step by Step Android Chrome Instructions */
                <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-stone-800">
                    <span className="w-5 h-5 rounded-full bg-[#2D5A43] text-white text-[11px] flex items-center justify-center">
                      ✓
                    </span>
                    <span>How to Add to Android Home Screen:</span>
                  </div>

                  <ol className="space-y-1.5 text-xs text-stone-600 pl-6 list-decimal leading-relaxed">
                    <li>Open this website in <strong>Chrome</strong> on your Android phone.</li>
                    <li>Tap the <strong>three dots (⋮)</strong> menu in the top right corner.</li>
                    <li>Select <strong>"Add to Home screen"</strong> or <strong>"Install app"</strong>.</li>
                    <li>Tap <strong>Install</strong> to add the icon to your app drawer!</li>
                  </ol>
                </div>
              )}

              {/* Copy App Link for Mobile */}
              <div className="bg-stone-50 rounded-2xl border border-stone-200 p-3 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-stone-600 truncate">
                  Open on your Android device:
                </span>
                <button
                  onClick={handleCopyLink}
                  className="px-3 py-1.5 bg-white border border-stone-300 hover:bg-stone-100 rounded-xl text-xs font-bold text-stone-800 flex items-center gap-1 transition-all shrink-0 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                </button>
              </div>
            </>
          )}

        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#E8E6DF] bg-[#FAF9F5] flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-stone-200/80 hover:bg-stone-300 text-stone-800 rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>

      </div>

    </div>
  );
};
