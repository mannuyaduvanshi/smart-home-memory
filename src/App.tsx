/**
 * Smart Home Memory - Main Application Entry Point
 * Designed for mobile and desktop devices with full natural voice, hierarchy, secure vault, and QR systems.
 */

import React, { useEffect, useState } from 'react';
import { HomeProvider, useHome } from './context/HomeContext';
import { Header } from './components/Header';
import { HomeDashboard } from './components/HomeDashboard';
import { RoomsView } from './components/RoomsView';
import { SearchView } from './components/SearchView';
import { TemporaryItemsView } from './components/TemporaryItemsView';
import { RecentChangesView } from './components/RecentChangesView';
import { SecureAreaView } from './components/SecureAreaView';
import { QRManagerView } from './components/QRManagerView';
import { FloorPlanView } from './components/FloorPlanView';
import { SettingsView } from './components/SettingsView';
import { PermanentRelocationsView } from './components/PermanentRelocationsView';
import { CommandLogOverlay } from './components/CommandLogOverlay';
import { VoiceAssistantModal } from './components/VoiceAssistantModal';
import { VoiceHelpModal } from './components/VoiceHelpModal';
import { ItemDetailsModal } from './components/ItemDetailsModal';
import { ManualAddModal } from './components/ManualAddModal';
import { DiagnosticsSettingsModal } from './components/DiagnosticsSettingsModal';
import { QRScannerModal } from './components/QRScannerModal';
import { QRCodeModal } from './components/QRCodeModal';
import { AndroidInstallModal } from './components/AndroidInstallModal';
import { PublicRoomView } from './components/PublicRoomView';
import { PublicItemView } from './components/PublicItemView';
import { BottomNavBar } from './components/BottomNavBar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CheckCircle2, AlertCircle, Info, Mic, Layers, Shield } from 'lucide-react';

const AppContent: React.FC = () => {
  const { 
    activeTab, 
    setActiveTab,
    activeAlert, 
    isInitialLoading, 
    setIsDiagnosticsOpen,
    isAndroidModalOpen,
    setIsAndroidModalOpen,
    setIsVoiceModalOpen,
    setIsManualAddOpen,
    openQRScanner
  } = useHome();

  // Handle Android PWA shortcuts launched from app icon / query params
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    const tab = params.get('tab');

    if (action === 'voice') {
      setIsVoiceModalOpen(true);
    } else if (action === 'scan') {
      openQRScanner();
    } else if (action === 'add') {
      setIsManualAddOpen(true);
    }

    if (tab && ['home', 'rooms', 'floorplan', 'search', 'temporary', 'history', 'secure', 'qr', 'settings'].includes(tab)) {
      setActiveTab(tab as any);
    }
  }, []);

  if (isInitialLoading) {
    return (
      <div className="min-h-screen bg-[#FAF9F5] dark:bg-[#121418] flex flex-col items-center justify-center p-4">
        <div className="w-14 h-14 rounded-2xl bg-[#2D5A43] dark:bg-[#388E5E] text-white flex items-center justify-center animate-pulse mb-4 shadow-sm">
          <Layers className="w-7 h-7" />
        </div>
        <p className="text-sm font-bold text-[#22211E] dark:text-[#F7F8F9] tracking-tight">SMART HOME MEMORY</p>
        <p className="text-xs text-[#737168] dark:text-[#8E96A4] mt-1">Initializing AI home database...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF9F5] dark:bg-[#121418] text-[#22211E] dark:text-[#F7F8F9] flex flex-col antialiased selection:bg-[#2D5A43] selection:text-white transition-colors">
      
      {/* Top Sticky Header & Navigation */}
      <Header />

      {/* Global Alert Notification Toast */}
      {activeAlert && (
        <div className="fixed bottom-5 right-5 z-50 animate-in fade-in slide-in-from-bottom-3 duration-200">
          <div className={`px-4 py-3 rounded-2xl shadow-xl border text-xs font-semibold flex items-center gap-2.5 max-w-sm ${
            activeAlert.type === 'success' ? 'bg-emerald-800 text-white border-emerald-700' :
            activeAlert.type === 'error' ? 'bg-red-800 text-white border-red-700' :
            'bg-stone-900 text-white border-stone-800'
          }`}>
            {activeAlert.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />}
            {activeAlert.type === 'error' && <AlertCircle className="w-4 h-4 text-red-300 shrink-0" />}
            {activeAlert.type === 'info' && <Info className="w-4 h-4 text-blue-300 shrink-0" />}
            <span>{activeAlert.message}</span>
          </div>
        </div>
      )}

      {/* Main View Container (Section-wise wrapped - No vertical endless scrolling!) */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6">
        {activeTab === 'moved' && (
          <PermanentRelocationsView initialMode="MOVED" initialFilter="CHANGED_LOCATION" />
        )}
        {activeTab === 'at_home' && (
          <PermanentRelocationsView initialMode="PERMANENT_MAP" initialFilter="AT_HOME" />
        )}
        {activeTab === 'temporary' && (
          <PermanentRelocationsView initialMode="MOVED" initialFilter="TEMPORARY" />
        )}
        {activeTab === 'analytics' && (
          <PermanentRelocationsView initialMode="ANALYTICS" />
        )}
        {activeTab === 'rooms' && <RoomsView />}
        {activeTab === 'floorplan' && <FloorPlanView />}
        {activeTab === 'search' && <SearchView />}
        {activeTab === 'history' && <RecentChangesView />}
        {activeTab === 'secure' && <SecureAreaView />}
        {activeTab === 'qr' && <QRManagerView />}
        {activeTab === 'settings' && <SettingsView />}
        {activeTab === 'home' && <HomeDashboard />}
      </main>

      {/* Interactive Global Modals */}
      <VoiceAssistantModal />
      <VoiceHelpModal />
      <ItemDetailsModal />
      <ManualAddModal />
      <QRScannerModal />
      <QRCodeModal />
      <AndroidInstallModal isOpen={isAndroidModalOpen} onClose={() => setIsAndroidModalOpen(false)} />
      <DiagnosticsSettingsModal />

      {/* Persistent Live Command Log Overlay */}
      <CommandLogOverlay />

      {/* Fixed Bottom Navigation Bar */}
      <BottomNavBar />

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-[#1E2532] py-4 pb-20 text-center text-xs text-slate-400 dark:text-slate-500 bg-white/40 dark:bg-[#0B0E14]/40 transition-colors">
        <p className="font-semibold">SMART HOME MEMORY • Voice Location Tracking & 2D Floor Plan Storage</p>
      </footer>
    </div>
  );
};

export default function App() {
  const [publicRoomToken, setPublicRoomToken] = useState<string | null>(null);
  const [publicItemId, setPublicItemId] = useState<string | null>(null);

  useEffect(() => {
    // 1. Check path matches
    const path = window.location.pathname;
    const roomMatch = path.match(/\/public\/room\/([a-zA-Z0-9_-]+)/);
    if (roomMatch && roomMatch[1]) {
      setPublicRoomToken(roomMatch[1]);
      return;
    }

    const itemMatch = path.match(/\/public\/item\/([a-zA-Z0-9_-]+)/);
    if (itemMatch && itemMatch[1]) {
      setPublicItemId(itemMatch[1]);
      return;
    }

    // 2. Check query params fallback
    const urlParams = new URLSearchParams(window.location.search);
    const qRoom = urlParams.get('publicRoom');
    if (qRoom) {
      setPublicRoomToken(qRoom);
      return;
    }
    const qItem = urlParams.get('publicItem');
    if (qItem) {
      setPublicItemId(qItem);
      return;
    }

    // 3. Check hash fallback
    const hash = window.location.hash;
    const hashRoomMatch = hash.match(/#\/?public\/room\/([a-zA-Z0-9_-]+)/);
    if (hashRoomMatch && hashRoomMatch[1]) {
      setPublicRoomToken(hashRoomMatch[1]);
      return;
    }
    const hashItemMatch = hash.match(/#\/?public\/item\/([a-zA-Z0-9_-]+)/);
    if (hashItemMatch && hashItemMatch[1]) {
      setPublicItemId(hashItemMatch[1]);
      return;
    }
  }, []);

  if (publicRoomToken) {
    return (
      <ErrorBoundary>
        <PublicRoomView token={publicRoomToken} />
      </ErrorBoundary>
    );
  }

  if (publicItemId) {
    return (
      <ErrorBoundary>
        <PublicItemView itemId={publicItemId} />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <HomeProvider>
        <AppContent />
      </HomeProvider>
    </ErrorBoundary>
  );
}
