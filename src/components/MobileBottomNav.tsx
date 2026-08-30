/**
 * Smart Home Memory - Mobile Bottom Navigation Bar & Mobile App Bar
 * Provides a dedicated mobile app bottom tab bar, quick action launcher,
 * haptic feedback, voice instant-trigger, and mobile menu sheet.
 */

import React, { useState } from 'react';
import { 
  Home, 
  Layers, 
  LayoutGrid, 
  Search, 
  Mic, 
  MoreHorizontal, 
  QrCode, 
  Clock, 
  History, 
  Shield, 
  ShieldCheck, 
  Settings, 
  Plus, 
  Camera, 
  Volume2, 
  VolumeX, 
  X,
  ListOrdered,
  Sparkles,
  ArrowRight,
  Smartphone
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { ActiveTab } from '../types';

export const MobileBottomNav: React.FC = () => {
  const { 
    activeTab, 
    setActiveTab, 
    setIsVoiceModalOpen, 
    setIsManualAddOpen, 
    openQRScanner, 
    openAndroidInstall,
    isSecureUnlocked, 
    isSecurityConfigured, 
    summary,
    voiceResponsesEnabled,
    setVoiceResponsesEnabled,
    isCommandLogVisible,
    setIsCommandLogVisible,
    recentCommandLogs
  } = useHome();

  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);

  const triggerHaptic = (ms = 25) => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(ms);
      } catch {
        // ignore
      }
    }
  };

  const handleTabChange = (tab: ActiveTab) => {
    triggerHaptic(20);
    setActiveTab(tab);
    setIsMoreMenuOpen(false);
  };

  const handleVoicePress = () => {
    triggerHaptic(40);
    setIsVoiceModalOpen(true);
  };

  return (
    <>
      {/* =========================================================================
          MOBILE BOTTOM DOCK (Visible only on mobile/tablet below xl)
         ========================================================================= */}
      <nav 
        id="mobile-bottom-navbar"
        aria-label="Mobile Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-xl border-t border-stone-200 shadow-2xl px-3 py-2 xl:hidden select-none pb-safe"
      >
        <div className="flex items-center justify-around max-w-lg mx-auto relative">
          
          {/* 1. Home Tab */}
          <button
            id="mobile-tab-home"
            onClick={() => handleTabChange('home')}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-2xl transition-all cursor-pointer ${
              activeTab === 'home' 
                ? 'text-[#2D5A43] font-black' 
                : 'text-stone-500 hover:text-stone-800'
            }`}
          >
            <div className={`p-1.5 rounded-xl transition-transform ${activeTab === 'home' ? 'scale-110 bg-[#2D5A43]/15' : ''}`}>
              <Home className="w-6 h-6" />
            </div>
            <span className="text-xs font-bold tracking-tight mt-0.5">Home</span>
          </button>

          {/* 2. Rooms & Storage */}
          <button
            id="mobile-tab-rooms"
            onClick={() => handleTabChange('rooms')}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-2xl transition-all relative cursor-pointer ${
              activeTab === 'rooms' 
                ? 'text-[#2D5A43] font-black' 
                : 'text-stone-500 hover:text-stone-800'
            }`}
          >
            <div className={`p-1.5 rounded-xl transition-transform ${activeTab === 'rooms' ? 'scale-110 bg-[#2D5A43]/15' : ''}`}>
              <Layers className="w-6 h-6" />
            </div>
            <span className="text-xs font-bold tracking-tight mt-0.5">Rooms</span>
            {typeof summary?.roomCount === 'number' && summary.roomCount > 0 && (
              <span className="absolute top-1 right-1.5 w-5 h-4 bg-[#2D5A43] text-white text-[10px] font-black rounded-full flex items-center justify-center shadow-2xs">
                {summary.roomCount}
              </span>
            )}
          </button>

          {/* 3. Center Glowing AI Voice Button */}
          <div className="relative -top-5 flex flex-col items-center">
            <button
              id="mobile-tab-voice-ai"
              onClick={handleVoicePress}
              aria-label="Talk to AI Voice Assistant"
              className="w-14 h-14 rounded-full bg-gradient-to-tr from-[#2D5A43] via-[#234634] to-[#172E23] text-white flex items-center justify-center shadow-xl hover:shadow-2xl active:scale-95 transition-all ring-4 ring-white cursor-pointer"
            >
              <Mic className="w-7 h-7 animate-pulse text-emerald-300" />
            </button>
            <span className="text-[11px] font-black text-[#2D5A43] uppercase tracking-wider mt-1">
              Talk AI
            </span>
          </div>

          {/* 4. 2D Floor Plan */}
          <button
            id="mobile-tab-floorplan"
            onClick={() => handleTabChange('floorplan')}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-2xl transition-all cursor-pointer ${
              activeTab === 'floorplan' 
                ? 'text-[#2D5A43] font-black' 
                : 'text-stone-500 hover:text-stone-800'
            }`}
          >
            <div className={`p-1.5 rounded-xl transition-transform ${activeTab === 'floorplan' ? 'scale-110 bg-[#2D5A43]/15' : ''}`}>
              <LayoutGrid className="w-6 h-6" />
            </div>
            <span className="text-xs font-bold tracking-tight mt-0.5">2D Plan</span>
          </button>

          {/* 5. More Menu / Drawer */}
          <button
            id="mobile-tab-more"
            onClick={() => {
              triggerHaptic(20);
              setIsMoreMenuOpen(true);
            }}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-2xl transition-all cursor-pointer ${
              ['search', 'temporary', 'history', 'secure', 'qr', 'settings'].includes(activeTab) || isMoreMenuOpen
                ? 'text-[#2D5A43] font-black' 
                : 'text-stone-500 hover:text-stone-800'
            }`}
          >
            <div className={`p-1.5 rounded-xl transition-transform ${isMoreMenuOpen ? 'scale-110 bg-[#2D5A43]/15' : ''}`}>
              <MoreHorizontal className="w-6 h-6" />
            </div>
            <span className="text-xs font-bold tracking-tight mt-0.5">More</span>
          </button>

        </div>
      </nav>

      {/* =========================================================================
          MOBILE MORE / ACTION DRAWER SHEET
         ========================================================================= */}
      {isMoreMenuOpen && (
        <div 
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex flex-col justify-end md:hidden animate-in fade-in duration-200"
          onClick={() => setIsMoreMenuOpen(false)}
        >
          <div 
            className="bg-white rounded-t-3xl border-t border-[#E8E6DF] p-5 pb-8 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto animate-in slide-in-from-bottom duration-250"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sheet Header */}
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[#2D5A43] text-white flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[#22211E]">Smart Home Menu</h3>
                  <p className="text-[11px] text-stone-500">Quick tools & features</p>
                </div>
              </div>

              <button
                onClick={() => setIsMoreMenuOpen(false)}
                className="p-1.5 rounded-xl bg-stone-100 text-stone-600 hover:bg-stone-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Actions Bar */}
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => {
                  setIsMoreMenuOpen(false);
                  openQRScanner();
                }}
                className="p-3.5 bg-gradient-to-r from-indigo-50 to-purple-50 hover:from-indigo-100 hover:to-purple-100 rounded-2xl border border-indigo-200 flex items-center gap-3 text-left text-sm font-bold text-indigo-950 transition-all shadow-2xs cursor-pointer active:scale-95"
              >
                <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-extrabold text-indigo-950 text-sm">Scan QR</div>
                  <div className="text-xs text-indigo-600 font-medium">Camera sticker</div>
                </div>
              </button>

              <button
                onClick={() => {
                  setIsMoreMenuOpen(false);
                  setIsManualAddOpen(true);
                }}
                className="p-3.5 bg-gradient-to-r from-blue-50 to-sky-50 hover:from-blue-100 hover:to-sky-100 rounded-2xl border border-blue-200 flex items-center gap-3 text-left text-sm font-bold text-blue-950 transition-all shadow-2xs cursor-pointer active:scale-95"
              >
                <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-extrabold text-blue-950 text-sm">Add Item</div>
                  <div className="text-xs text-blue-600 font-medium">Direct form</div>
                </div>
              </button>
            </div>

            {/* Navigation List of secondary views */}
            <div className="space-y-2 pt-1">
              
              {/* Search */}
              <button
                onClick={() => handleTabChange('search')}
                className={`w-full p-3 rounded-2xl flex items-center justify-between text-sm font-bold transition-all border shadow-2xs ${
                  activeTab === 'search' 
                    ? 'bg-[#2D5A43] text-white border-[#2D5A43]' 
                    : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className={`p-1.5 rounded-lg ${activeTab === 'search' ? 'bg-white/20' : 'bg-blue-100 text-blue-700'}`}>
                    <Search className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-bold">Search & Filters</span>
                </div>
                <ArrowRight className="w-4 h-4 opacity-70" />
              </button>

              {/* Temporary Items */}
              <button
                onClick={() => handleTabChange('temporary')}
                className={`w-full p-3 rounded-2xl flex items-center justify-between text-sm font-bold transition-all border shadow-2xs ${
                  activeTab === 'temporary' 
                    ? 'bg-[#2D5A43] text-white border-[#2D5A43]' 
                    : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className={`p-1.5 rounded-lg ${activeTab === 'temporary' ? 'bg-white/20' : 'bg-amber-100 text-amber-700'}`}>
                    <Clock className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-bold">Moved & Permanent Items</span>
                </div>
                {typeof summary?.temporaryItemCount === 'number' && summary.temporaryItemCount > 0 && (
                  <span className="px-2.5 py-0.5 bg-amber-200 text-amber-950 rounded-full text-xs font-black">
                    {summary.temporaryItemCount} away
                  </span>
                )}
              </button>

              {/* Secure Vault */}
              <button
                onClick={() => handleTabChange('secure')}
                className={`w-full p-3 rounded-2xl flex items-center justify-between text-sm font-bold transition-all border shadow-2xs ${
                  activeTab === 'secure' 
                    ? 'bg-[#2D5A43] text-white border-[#2D5A43]' 
                    : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className={`p-1.5 rounded-lg ${activeTab === 'secure' ? 'bg-white/20' : isSecureUnlocked ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                    {isSecureUnlocked ? (
                      <ShieldCheck className="w-5 h-5" />
                    ) : (
                      <Shield className="w-5 h-5" />
                    )}
                  </div>
                  <span className="text-sm font-bold">Secure Vault (PIN Protected)</span>
                </div>
                <span className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full ${
                  isSecureUnlocked ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-700'
                }`}>
                  {isSecureUnlocked ? 'Unlocked' : 'Locked'}
                </span>
              </button>

              {/* Room QRs Manager */}
              <button
                onClick={() => handleTabChange('qr')}
                className={`w-full p-3 rounded-2xl flex items-center justify-between text-sm font-bold transition-all border shadow-2xs ${
                  activeTab === 'qr' 
                    ? 'bg-[#2D5A43] text-white border-[#2D5A43]' 
                    : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className={`p-1.5 rounded-lg ${activeTab === 'qr' ? 'bg-white/20' : 'bg-indigo-100 text-indigo-700'}`}>
                    <QrCode className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-bold">Room QR Stickers & Print</span>
                </div>
                <ArrowRight className="w-4 h-4 opacity-70" />
              </button>

              {/* Activity & History */}
              <button
                onClick={() => handleTabChange('history')}
                className={`w-full p-3 rounded-2xl flex items-center justify-between text-sm font-bold transition-all border shadow-2xs ${
                  activeTab === 'history' 
                    ? 'bg-[#2D5A43] text-white border-[#2D5A43]' 
                    : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className={`p-1.5 rounded-lg ${activeTab === 'history' ? 'bg-white/20' : 'bg-purple-100 text-purple-700'}`}>
                    <History className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-bold">Recent Activity & Logs</span>
                </div>
                <ArrowRight className="w-4 h-4 opacity-70" />
              </button>

              {/* Settings & Backups */}
              <button
                onClick={() => handleTabChange('settings')}
                className={`w-full p-3 rounded-2xl flex items-center justify-between text-sm font-bold transition-all border shadow-2xs ${
                  activeTab === 'settings' 
                    ? 'bg-[#2D5A43] text-white border-[#2D5A43]' 
                    : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className={`p-1.5 rounded-lg ${activeTab === 'settings' ? 'bg-white/20' : 'bg-stone-100 text-stone-700'}`}>
                    <Settings className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-bold">Settings & Backup</span>
                </div>
                <ArrowRight className="w-4 h-4 opacity-70" />
              </button>

              {/* Android Phone App Experience */}
              <button
                onClick={() => {
                  triggerHaptic(25);
                  setIsMoreMenuOpen(false);
                  openAndroidInstall();
                }}
                className="w-full p-3 rounded-2xl flex items-center justify-between text-sm font-extrabold transition-all bg-gradient-to-r from-emerald-50 to-teal-50 text-emerald-950 border border-emerald-300 hover:from-emerald-100 hover:to-teal-100 shadow-2xs cursor-pointer active:scale-95"
              >
                <div className="flex items-center gap-3.5">
                  <div className="p-1.5 rounded-lg bg-emerald-600 text-white">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-extrabold text-emerald-950">Install on Android Phone</span>
                </div>
                <span className="text-xs bg-emerald-300 text-emerald-950 font-black px-2.5 py-1 rounded-full">
                  PWA APP
                </span>
              </button>

            </div>

            {/* Quick Audio & Log Toggles */}
            <div className="pt-3 border-t border-stone-200 flex items-center justify-between text-sm text-stone-700">
              <button
                onClick={() => setVoiceResponsesEnabled(!voiceResponsesEnabled)}
                className="flex items-center gap-2 p-2 hover:bg-stone-100 rounded-xl font-bold cursor-pointer"
              >
                {voiceResponsesEnabled ? <Volume2 className="w-5 h-5 text-emerald-700" /> : <VolumeX className="w-5 h-5 text-stone-400" />}
                <span>Voice Audio {voiceResponsesEnabled ? 'On' : 'Muted'}</span>
              </button>

              <button
                onClick={() => {
                  setIsCommandLogVisible(!isCommandLogVisible);
                  setIsMoreMenuOpen(false);
                }}
                className="flex items-center gap-2 p-2 hover:bg-stone-100 rounded-xl text-[#2D5A43] font-extrabold cursor-pointer"
              >
                <ListOrdered className="w-5 h-5" />
                <span>{isCommandLogVisible ? 'Hide Log' : 'Voice Log'}</span>
              </button>
            </div>

          </div>
        </div>
      )}
    </>
  );
};
