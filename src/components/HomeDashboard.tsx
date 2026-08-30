/**
 * Smart Home Memory - Home Dashboard Component
 * Matches the user-provided design mockup with enhanced features:
 * - Dynamic Time Greeting ("Good evening 👋", "What are you looking for?")
 * - In-Page Live Voice Interpreter (Concentric Teal Sphere with live transcription & audio, NO MODAL POPUP)
 * - Highlighted AI Result Card ("Keys bedroom mein hain.", "Found in Bedroom • Drawer • Top left")
 * - Search Bar ("Search items, rooms or actions")
 * - 2x2 Quick Action Grid: [Scan QR Code, Add Room / Item, Room QR, Room Overview]
 * - 4-Column Stats Bar: [Rooms, Items, Changes Today, Vault Items]
 * - Recent Activity List with quick detail inspection
 * - Bottom Section for Currently Misplaced Items with "Total Items Unplaced" button,
 *   detailed list of current vs permanent locations, and 1-click "Replace at Permanent Location" actions.
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Mic, 
  MicOff,
  Sparkles, 
  Search, 
  Camera, 
  Plus, 
  QrCode, 
  Home, 
  Package, 
  RotateCcw, 
  Lock, 
  ArrowRight, 
  ChevronRight, 
  ChevronDown,
  ChevronUp,
  Key, 
  Wrench, 
  FileText, 
  X,
  MapPin,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Volume2,
  VolumeX,
  Send,
  HelpCircle,
  FolderTree,
  CheckCheck,
  Check,
  Ban
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { voiceEngine, VoiceTurnData } from '../services/voice';
import { api } from '../services/api';
import { VoiceState, AssistantResponse, Item } from '../types';
import { cleanDisplayMessage, cleanDisplayQuery } from '../utils/textSanitizer';
import { VoiceProcessPipeline } from './VoiceProcessPipeline';

export const HomeDashboard: React.FC = () => {
  const { 
    database, 
    summary, 
    setActiveTab, 
    setIsManualAddOpen, 
    openQRScanner, 
    setSelectedItemId, 
    executeCommand, 
    executeAudioCommand,
    triggerHaptic,
    recentCommandLogs,
    showAlert,
    refreshData,
    language,
    setLanguage,
    commandProcess,
    startListeningProcess,
    updateListeningTranscript,
    pendingConfirmation,
    confirmPendingAction,
    cancelPendingAction
  } = useHome();

  // Search input state
  const [searchInput, setSearchInput] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  // In-Page Voice Interpreter States (Interprets in same page without opening modal!)
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [voiceState, setVoiceState] = useState<VoiceState>('IDLE');
  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [voiceVolume, setVoiceVolume] = useState(0);
  const [isVoiceProcessing, setIsVoiceProcessing] = useState(false);
  const [latestVoiceResult, setLatestVoiceResult] = useState<{
    query: string;
    message: string;
    targetItem?: Item | null;
    timestamp: number;
  } | null>(null);

  // Misplaced items section expand state
  const [isMisplacedExpanded, setIsMisplacedExpanded] = useState(true);
  const [restoringItemId, setRestoringItemId] = useState<string | null>(null);
  const [isRestoringAll, setIsRestoringAll] = useState(false);

  const items = database?.items || [];
  const rooms = database?.rooms || [];
  const history = database?.history || [];

  // Dynamic greeting based on current local hour
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }, []);

  // Compute all currently misplaced / changed location / unplaced items
  const misplacedItems = useMemo(() => {
    return items.filter(item => {
      // 1. Unplaced items
      if (item.status === 'UNPLACED' || !item.locationPath || item.locationPath.length === 0) {
        return true;
      }
      // 2. Temporary location items
      if (item.isTemporary) {
        return true;
      }
      // 3. Moved from permanent spot
      if (item.permanentLocationPath && item.permanentLocationPath.length > 0) {
        const currentStr = item.locationPath.join(' > ').trim().toLowerCase();
        const permStr = item.permanentLocationPath.join(' > ').trim().toLowerCase();
        return currentStr !== permStr;
      }
      return false;
    }).map(item => {
      // Calculate time away
      const moveTime = item.lastMovedAt ? new Date(item.lastMovedAt).getTime() : new Date(item.updatedAt).getTime();
      const diffMs = Math.max(0, Date.now() - moveTime);
      const diffMinutes = Math.floor(diffMs / (1000 * 60));
      const diffHours = Math.floor(diffMinutes / 60);
      const diffDays = Math.floor(diffHours / 24);

      let durationAwayStr = 'Just moved';
      if (diffDays > 0) {
        durationAwayStr = `${diffDays}d ${diffHours % 24}h away`;
      } else if (diffHours > 0) {
        durationAwayStr = `${diffHours}h ${diffMinutes % 60}m away`;
      } else if (diffMinutes > 0) {
        durationAwayStr = `${diffMinutes}m away`;
      }

      const roomObj = rooms.find(r => r.id === item.roomId);
      const permStr = item.permanentLocationPath && item.permanentLocationPath.length > 0
        ? item.permanentLocationPath.join(' › ')
        : (roomObj ? `${roomObj.name} (Designated)` : 'Permanent Spot Not Set');

      const currentStr = item.locationPath && item.locationPath.length > 0
        ? item.locationPath.join(' › ')
        : 'Unplaced (No Room)';

      return {
        ...item,
        durationAwayStr,
        permStr,
        currentStr
      };
    });
  }, [items]);

  // Compute changes today count
  const changesTodayCount = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTimestamp = today.getTime();
    return history.filter(h => {
      const ts = new Date(h.timestamp).getTime();
      return ts >= todayTimestamp;
    }).length || history.length || 0;
  }, [history]);

  const transcriptRef = useRef('');
  const interimTextRef = useRef('');

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    interimTextRef.current = interimText;
  }, [interimText]);

  // Voice Engine Callbacks Setup for in-page interpretation
  useEffect(() => {
    voiceEngine.onStateChange = (state: VoiceState) => {
      setVoiceState(state);
      if (state === 'IDLE') {
        setVoiceVolume(0);
        setIsVoiceActive(false);
      } else if (state === 'LISTENING') {
        setIsVoiceActive(true);
      }
    };

    voiceEngine.onVolumeChange = (vol: number) => {
      setVoiceVolume(vol);
    };

    voiceEngine.onTranscript = (finalText: string, interim: string) => {
      setTranscript(finalText);
      setInterimText(interim);
      updateListeningTranscript(finalText, interim);
      transcriptRef.current = finalText;
      interimTextRef.current = interim;
    };

    voiceEngine.onSpeechComplete = async (turn: VoiceTurnData) => {
      const query = (turn.transcript || transcriptRef.current || interimTextRef.current).trim();
      if (!query && (!turn.audioBlob || turn.audioBlob.size < 1000)) {
        setVoiceState('IDLE');
        setIsVoiceActive(false);
        return;
      }

      setIsVoiceProcessing(true);
      setVoiceState('THINKING');
      try {
        let response;
        if (query) {
          response = await executeCommand(query, 'VOICE');
        } else if (turn.audioBlob) {
          response = await executeAudioCommand(turn.audioBlob, turn.mimeType || 'audio/webm', 'VOICE');
        }
        if (response) {
          const cleanMsg = cleanDisplayMessage(response.message);
          setLatestVoiceResult({
            query: cleanDisplayQuery(query || 'Spoken Audio Command'),
            message: cleanMsg,
            targetItem: (response as any).targetItem || null,
            timestamp: Date.now()
          });
        }
      } catch (err: any) {
        console.error('In-page voice processing error:', err);
        showAlert('error', err.message || 'Could not interpret voice command.');
      } finally {
        setIsVoiceProcessing(false);
        setTranscript('');
        setInterimText('');
        transcriptRef.current = '';
        interimTextRef.current = '';
      }
    };

    voiceEngine.onError = (err: string) => {
      console.warn('Voice engine error:', err);
      setIsVoiceActive(false);
      setVoiceState('IDLE');
    };

    return () => {
      // Only clean up listeners on unmount
    };
  }, [executeCommand, showAlert]);

  // Toggle in-page voice recording
  const handleToggleVoice = async () => {
    triggerHaptic('tap');
    if (isVoiceActive || voiceState === 'LISTENING') {
      // Stop listening and finalize turn
      voiceEngine.stopListening();
    } else if (voiceState === 'SPEAKING') {
      // Stop TTS
      voiceEngine.stopSpeaking();
      setVoiceState('IDLE');
    } else {
      // Start in-page speech recognition
      setTranscript('');
      setInterimText('');
      startListeningProcess();
      setIsVoiceActive(true);
      try {
        voiceEngine.setLanguageMode(language);
        await voiceEngine.startListening();
      } catch (err: any) {
        console.error('Failed to start in-page listening:', err);
        showAlert('error', 'Microphone access denied or not supported.');
        setIsVoiceActive(false);
      }
    }
  };

  // Restore single item back to permanent location
  const handleRestoreItem = async (itemId: string, itemName: string) => {
    triggerHaptic('tap');
    setRestoringItemId(itemId);
    try {
      await api.restoreItem(itemId);
      showAlert('success', `Restored "${itemName}" back to its permanent location.`);
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to restore item.');
    } finally {
      setRestoringItemId(null);
    }
  };

  // Restore all misplaced items at once
  const handleRestoreAllMisplaced = async () => {
    if (misplacedItems.length === 0) return;
    triggerHaptic('success');
    setIsRestoringAll(true);
    try {
      const res = await api.returnAllMisplacedItems();
      showAlert('success', res.message || `Returned all ${misplacedItems.length} items to their permanent locations.`);
      await refreshData();
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to return misplaced items.');
    } finally {
      setIsRestoringAll(false);
    }
  };

  // Featured AI Result / Memory Announcement (Updates in real-time on voice command)
  const featuredAnnouncement = useMemo(() => {
    if (latestVoiceResult) {
      return {
        title: latestVoiceResult.message,
        subtitle: `Query: "${latestVoiceResult.query}"`,
        itemId: latestVoiceResult.targetItem?.id || null,
        spokenText: (latestVoiceResult as any).spokenText || latestVoiceResult.message
      };
    }

    if (recentCommandLogs && recentCommandLogs.length > 0) {
      const latestLog = recentCommandLogs[0];
      if (latestLog.response?.message) {
        return {
          title: latestLog.response.message,
          subtitle: `Query: "${latestLog.query}"`,
          itemId: null,
          spokenText: (latestLog.response as any).spokenText || latestLog.response.message
        };
      }
    }

    // Find any recently moved or temporary item
    const movedItem = misplacedItems[0];
    if (movedItem) {
      const msg = `${movedItem.name} currently in ${movedItem.locationPath[0] || 'unplaced'}.`;
      return {
        title: msg,
        subtitle: `Permanent spot: ${movedItem.permStr}`,
        itemId: movedItem.id,
        spokenText: msg
      };
    }

    // Default keys memory card matching the mockup
    return {
      title: 'Keys bedroom mein hain.',
      subtitle: 'Found in Bedroom • Drawer • Top left',
      itemId: null,
      spokenText: 'Keys bedroom mein hain. Found in Bedroom drawer top left.'
    };
  }, [latestVoiceResult, recentCommandLogs, misplacedItems]);

  // Recent activity list
  const recentActivities = useMemo(() => {
    if (history.length === 0) {
      return [
        {
          id: 'mock-1',
          title: 'Keys moved to Bedroom',
          timeStr: '2 min ago',
          iconType: 'key',
          iconColor: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
          itemId: null
        },
        {
          id: 'mock-2',
          title: 'Screwdriver added to Kitchen',
          timeStr: '15 min ago',
          iconType: 'tool',
          iconColor: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
          itemId: null
        },
        {
          id: 'mock-3',
          title: 'Property Documents updated',
          timeStr: '1 hour ago',
          iconType: 'file',
          iconColor: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
          itemId: null
        }
      ];
    }

    return history.slice(0, 4).map((h) => {
      const itemTimestamp = new Date(h.timestamp).getTime();
      const diffMs = Date.now() - (isNaN(itemTimestamp) ? Date.now() : itemTimestamp);
      const diffMin = Math.floor(diffMs / (1000 * 60));
      const diffHrs = Math.floor(diffMin / 60);
      const timeStr = diffMin < 1 ? 'Just now' : diffMin < 60 ? `${diffMin} min ago` : `${diffHrs}h ago`;

      let iconType = 'file';
      let iconColor = 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';

      const descLower = `${h.itemName} ${h.changeType} ${h.details || ''}`.toLowerCase();
      if (descLower.includes('key') || descLower.includes('move')) {
        iconType = 'key';
        iconColor = 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300';
      } else if (descLower.includes('add') || descLower.includes('tool') || descLower.includes('box')) {
        iconType = 'tool';
        iconColor = 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300';
      }

      const displayTitle = h.details 
        ? h.details 
        : h.changeType === 'MOVED' 
          ? `${h.itemName} moved to ${h.newLocationPath ? h.newLocationPath.join(' › ') : 'new spot'}`
          : `${h.itemName} (${h.changeType.toLowerCase()})`;

      return {
        id: h.id,
        title: displayTitle,
        timeStr,
        itemId: h.itemId,
        iconType,
        iconColor
      };
    });
  }, [history]);

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const query = searchInput.trim();
    if (!query) return;
    setIsSearching(true);
    try {
      const res = await executeCommand(query, 'TEXT');
      if (res) {
        setLatestVoiceResult({
          query,
          message: res.message,
          targetItem: (res as any).targetItem || null,
          timestamp: Date.now()
        });
      }
      setSearchInput('');
    } catch (err) {
      console.error(err);
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="max-w-md sm:max-w-xl mx-auto space-y-4 sm:space-y-5 pb-24">
      
      {/* SECTION 1: Greeting & In-Page Interactive Voice Console (No Modal Window!) */}
      <div className="text-center pt-1 space-y-3">
        
        {/* Dynamic Greeting & Language Switch Capsule */}
        <div className="flex items-center justify-between px-1">
          <div className="text-left">
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              <span>{greeting}</span>
              <span className="text-2xl sm:text-3xl">👋</span>
            </h2>
            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
              What are you looking for?
            </p>
          </div>

          {/* Quick Language Toggle Pill */}
          <div className="flex items-center bg-white dark:bg-[#151922] p-1 rounded-2xl border border-slate-200 dark:border-[#242D3D] shadow-2xs">
            <button
              id="dash-lang-hi"
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setLanguage('hi');
              }}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1 ${
                language === 'hi'
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Set speech and text language to Hindi"
            >
              <span>🇮🇳</span>
              <span>हिन्दी</span>
            </button>
            <button
              id="dash-lang-en"
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setLanguage('en');
              }}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1 ${
                language === 'en'
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Set speech and text language to English"
            >
              <span>🇬🇧</span>
              <span>English</span>
            </button>
          </div>
        </div>

        {/* Concentric Teal Voice Sphere Button - Direct In-Page Voice Recognition */}
        <div className="flex flex-col items-center justify-center py-2">
          <button
            id="voice-console-sphere-btn"
            onClick={handleToggleVoice}
            className={`group relative flex items-center justify-center cursor-pointer transition-transform active:scale-95 focus:outline-none ${
              isVoiceActive ? 'scale-105' : ''
            }`}
            title={isVoiceActive ? 'Tap to finish speaking' : 'Ask Home Memory (In-Page Voice)'}
          >
            {/* Outer Ripple 1 with dynamic speech volume scale */}
            <div 
              style={{
                transform: isVoiceActive ? `scale(${1 + Math.min(0.35, voiceVolume / 150)})` : undefined
              }}
              className={`w-32 h-32 sm:w-36 sm:h-36 rounded-full flex items-center justify-center transition-all duration-150 ${
                isVoiceActive 
                  ? 'bg-teal-200/80 dark:bg-teal-900/60 shadow-lg shadow-teal-500/20 animate-pulse' 
                  : 'bg-teal-100/60 dark:bg-teal-950/40 group-hover:scale-105'
              }`}
            >
              {/* Outer Ripple 2 */}
              <div className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center transition-all ${
                isVoiceActive 
                  ? 'bg-teal-300/80 dark:bg-teal-800/70' 
                  : 'bg-teal-200/70 dark:bg-teal-900/50'
              }`}>
                {/* Center Solid White/Teal Button */}
                <div className={`w-16 h-16 sm:w-18 sm:h-18 rounded-full shadow-md border-2 flex items-center justify-center transition-all ${
                  isVoiceActive
                    ? 'bg-teal-600 border-teal-400 text-white shadow-teal-500/40'
                    : 'bg-white dark:bg-[#1A2230] border-teal-500 text-teal-600 dark:text-teal-400 group-hover:bg-teal-50 dark:group-hover:bg-[#202B3C]'
                }`}>
                  {isVoiceProcessing ? (
                    <Loader2 className="w-7 h-7 sm:w-8 sm:h-8 animate-spin" />
                  ) : isVoiceActive ? (
                    <Mic className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.4] animate-bounce" />
                  ) : voiceState === 'SPEAKING' ? (
                    <Volume2 className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.4] text-teal-500 animate-pulse" />
                  ) : (
                    <Mic className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.4]" />
                  )}
                </div>
              </div>
            </div>
          </button>

          {/* Voice Prompt & Dynamic Internal Status Indicator */}
          <div className="mt-1 flex flex-col items-center gap-1.5 w-full max-w-sm">
            <span 
              onClick={handleToggleVoice}
              className={`text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                isVoiceActive 
                  ? 'text-teal-600 dark:text-teal-400 animate-pulse' 
                  : isVoiceProcessing
                    ? 'text-amber-600 dark:text-amber-400 animate-pulse'
                    : voiceState === 'SPEAKING'
                      ? 'text-emerald-600 dark:text-emerald-400 font-extrabold'
                      : 'text-teal-700 dark:text-teal-400 hover:underline'
              }`}
            >
              {isVoiceProcessing 
                ? '🧠 Processing with Home AI...' 
                : isVoiceActive 
                  ? (language === 'hi' ? '🔴 सुन रहे हैं... बोलने के बाद टैप करें' : '🔴 Listening now... Tap when done')
                  : voiceState === 'SPEAKING'
                    ? (language === 'hi' ? '🔊 जवाब बोल रहे हैं...' : '🔊 Speaking response...')
                    : (language === 'hi' ? 'माइक पर टैप करके पूछें (जैसे: Screwdriver kahan hai)' : 'Tap mic to ask (e.g. Where is screwdriver?)')}
            </span>

            {/* Live in-page speech transcription card */}
            {(isVoiceActive || isVoiceProcessing || transcript || interimText) && (
              <div className="w-full max-w-sm bg-teal-50/90 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-2xl p-2.5 px-3.5 shadow-sm text-xs font-semibold text-teal-900 dark:text-teal-200 flex items-center justify-between gap-2 animate-in fade-in zoom-in-95 duration-150">
                <div className="flex items-center gap-2 truncate">
                  <span className="w-2 h-2 rounded-full bg-teal-500 animate-ping shrink-0" />
                  <span className="truncate italic">
                    "{transcript || interimText || (language === 'hi' ? 'बोलिए... सुन रहे हैं' : 'Listening... speak now')}"
                  </span>
                </div>
                <button
                  onClick={() => voiceEngine.stopListening()}
                  className="px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-[10px] font-black shrink-0 cursor-pointer shadow-xs"
                >
                  {language === 'hi' ? 'पूरा हुआ' : 'Done'}
                </button>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Real-time Voice Process Lifecycle Pipeline (Listening -> Interpreting -> Processing -> Result) */}
      {commandProcess && (
        <div className="w-full max-w-xl mx-auto">
          <VoiceProcessPipeline 
            processState={commandProcess}
            currentSpeechTranscript={transcript || interimText}
            isListening={isVoiceActive}
            onConfirmPending={confirmPendingAction}
            onCancelPending={cancelPendingAction}
            onRetry={handleToggleVoice}
          />
        </div>
      )}

      {/* PENDING ACTION CONFIRMATION CARD (VERBOSE MODE) */}
      {pendingConfirmation && !commandProcess && (
        <div className="bg-amber-50 dark:bg-amber-950/40 rounded-2xl p-4 sm:p-5 border-2 border-amber-300 dark:border-amber-700 shadow-md space-y-3.5 animate-in fade-in zoom-in-95">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-600 text-white flex items-center justify-center shadow-xs">
                <CheckCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-black text-amber-950 dark:text-amber-200 uppercase tracking-wider">
                  Confirmation Required (Verbose Mode)
                </h3>
                <p className="text-xs text-amber-800 dark:text-amber-300 font-medium">
                  Please verify identified details before database update
                </p>
              </div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-200 dark:bg-amber-900 text-amber-950 dark:text-amber-100 text-[11px] font-black border border-amber-400">
              Pending
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-white/90 dark:bg-[#141822] p-3 rounded-xl border border-amber-200 dark:border-amber-800">
            <div className="space-y-0.5">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                Identified Item
              </span>
              <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white bg-amber-100/70 dark:bg-amber-900/60 px-2 py-0.5 rounded-md inline-block border border-amber-200 dark:border-amber-700">
                {pendingConfirmation.itemName || 'Item'}
              </span>
            </div>
            <div className="space-y-0.5">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                Target Location
              </span>
              <span className="text-xs sm:text-sm font-black text-teal-800 dark:text-teal-300 bg-teal-100/80 dark:bg-teal-950 px-2 py-0.5 rounded-md inline-block border border-teal-300 dark:border-teal-700">
                {pendingConfirmation.locationName || 'Home'}
              </span>
            </div>
          </div>

          <p className="text-xs font-bold text-amber-950 dark:text-amber-200 bg-amber-100/50 dark:bg-amber-900/30 p-2.5 rounded-lg border border-amber-200/80 dark:border-amber-800">
            {pendingConfirmation.summary || 'Would you like to execute this action?'}
          </p>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={async () => {
                triggerHaptic('tap');
                await confirmPendingAction();
              }}
              className="flex-1 py-2.5 px-3 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-95"
            >
              <Check className="w-4 h-4" />
              <span>Yes, Confirm & Update</span>
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                cancelPendingAction();
              }}
              className="py-2.5 px-3 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer"
            >
              <Ban className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
              <span>Cancel</span>
            </button>
          </div>
        </div>
      )}

      {/* SECTION 2: Highlighted Result / Memory Announcement Card (Organized Voice + Text Dual Output) */}
      <div 
        id="home-featured-announcement-card"
        className="bg-white dark:bg-[#141822] rounded-2xl p-4 border-2 border-teal-100 dark:border-teal-950/80 shadow-sm hover:border-teal-300 dark:hover:border-teal-700 transition-all group relative overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3">
          <div 
            className="flex items-start gap-3.5 min-w-0 cursor-pointer flex-1"
            onClick={() => {
              triggerHaptic('tap');
              if (featuredAnnouncement.itemId) {
                setSelectedItemId(featuredAnnouncement.itemId);
              } else {
                handleToggleVoice();
              }
            }}
          >
            {/* Sparkle Icon Circle with Voice Waveform when speaking */}
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-xs transition-all ${
              voiceState === 'SPEAKING'
                ? 'bg-emerald-600 text-white animate-pulse ring-4 ring-emerald-500/20'
                : 'bg-teal-700 text-white'
            }`}>
              {voiceState === 'SPEAKING' ? (
                <Volume2 className="w-5 h-5 animate-bounce" />
              ) : (
                <Sparkles className="w-5 h-5" />
              )}
            </div>

            {/* Text Info (Organized Structured Result) */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 border border-teal-200 dark:border-teal-800">
                  {latestVoiceResult ? 'AI Memory Result' : 'Home Memory Status'}
                </span>
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <span>💬 Text</span>
                  <span>+</span>
                  <span>🔊 Voice</span>
                </span>
              </div>

              {/* Main Answer Headline */}
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-1.5 leading-snug group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors">
                {featuredAnnouncement.title}
              </h3>

              {/* Detailed Location Path Subtitle */}
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mt-1 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                <span>{featuredAnnouncement.subtitle}</span>
              </p>

              {/* Quick Item Actions if matching item found */}
              {featuredAnnouncement.itemId && (
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerHaptic('tap');
                      setSelectedItemId(featuredAnnouncement.itemId);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 transition-all"
                  >
                    <span>Open Item Details</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Actions: Replay Voice Button & Accent */}
          <div className="flex flex-col items-center gap-1.5 shrink-0">
            <button
              id="replay-voice-result-btn"
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                triggerHaptic('tap');
                const textToSpeak = featuredAnnouncement.spokenText || featuredAnnouncement.title;
                if (textToSpeak) {
                  voiceEngine.speak(textToSpeak, true);
                }
              }}
              title="Speak answer aloud again (Voice Output)"
              className={`p-2 sm:px-3 py-2 rounded-xl border flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer active:scale-95 shadow-2xs ${
                voiceState === 'SPEAKING'
                  ? 'bg-teal-600 text-white border-teal-600 animate-pulse'
                  : 'bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900 border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300'
              }`}
            >
              <Volume2 className={`w-4 h-4 ${voiceState === 'SPEAKING' ? 'text-white animate-bounce' : 'text-teal-600 dark:text-teal-400'}`} />
              <span>{voiceState === 'SPEAKING' ? 'Speaking...' : 'Listen Again'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 3: Search Bar with Dedicated Click-to-Search Button & Quick AI Prompts */}
      <div className="space-y-2">
        <form 
          onSubmit={handleSearch}
          className="relative flex items-center bg-white dark:bg-[#141822] rounded-2xl border border-slate-200 dark:border-[#242D3D] shadow-2xs focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-500/20 transition-all overflow-hidden p-1"
        >
          <div className="pl-3 text-slate-400">
            <Search className="w-5 h-5" />
          </div>
          <input 
            id="home-search-input"
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={language === 'hi' ? 'यहाँ पूछें: Screwdriver kahan hai, Keys kidhar hain...' : 'Query here: e.g. Where is screwdriver, What is in kitchen...'}
            className="w-full py-2.5 pl-2 pr-2 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 outline-none bg-transparent"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer mr-1"
              title="Clear text"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {/* DEDICATED SEARCH / QUERY BUTTON */}
          <button
            id="home-search-submit-btn"
            type="submit"
            disabled={isSearching || !searchInput.trim()}
            className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer active:scale-95 shrink-0"
            title="Click to submit query and process with AI"
          >
            {isSearching ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>{isSearching ? 'Querying...' : (language === 'hi' ? 'यहाँ पूछें' : 'Query here')}</span>
          </button>
        </form>

        {/* Quick Suggestion Chips for Instant 1-Click Search */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 px-1 text-[11px] font-bold">
          <span className="text-slate-400 shrink-0">Try asking:</span>
          <button
            type="button"
            onClick={() => {
              setSearchInput('Where is screwdriver');
              executeCommand('Where is screwdriver', 'TEXT').then(res => {
                if (res) {
                  setLatestVoiceResult({
                    query: 'Where is screwdriver',
                    message: res.message,
                    targetItem: (res as any).targetItem || null,
                    timestamp: Date.now()
                  });
                }
              });
            }}
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#151922] border border-slate-200 dark:border-[#242D3D] hover:border-teal-400 text-slate-700 dark:text-slate-300 shrink-0 cursor-pointer transition-colors"
          >
            🔧 Where is screwdriver?
          </button>
          <button
            type="button"
            onClick={() => {
              const q = language === 'hi' ? 'Keys kidhar hain' : 'Where are my keys';
              setSearchInput(q);
              executeCommand(q, 'TEXT').then(res => {
                if (res) {
                  setLatestVoiceResult({
                    query: q,
                    message: res.message,
                    targetItem: (res as any).targetItem || null,
                    timestamp: Date.now()
                  });
                }
              });
            }}
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#151922] border border-slate-200 dark:border-[#242D3D] hover:border-teal-400 text-slate-700 dark:text-slate-300 shrink-0 cursor-pointer transition-colors"
          >
            🔑 Keys kidhar hain?
          </button>
          <button
            type="button"
            onClick={() => {
              const q = language === 'hi' ? 'Kitchen me kya kya hai' : 'What is in Kitchen';
              setSearchInput(q);
              executeCommand(q, 'TEXT').then(res => {
                if (res) {
                  setLatestVoiceResult({
                    query: q,
                    message: res.message,
                    targetItem: (res as any).targetItem || null,
                    timestamp: Date.now()
                  });
                }
              });
            }}
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#151922] border border-slate-200 dark:border-[#242D3D] hover:border-teal-400 text-slate-700 dark:text-slate-300 shrink-0 cursor-pointer transition-colors"
          >
            🏠 What is in Kitchen?
          </button>
        </div>
      </div>

      {/* SECTION 4: 2x2 Quick Action Grid */}
      <div className="grid grid-cols-2 gap-3">
        
        {/* Button 1: Scan QR Code */}
        <button
          id="action-scan-qr"
          onClick={() => {
            triggerHaptic('tap');
            openQRScanner();
          }}
          className="bg-white dark:bg-[#141822] hover:bg-slate-50 dark:hover:bg-[#1C2230] p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-[#242D3D] shadow-2xs flex items-center gap-3 cursor-pointer transition-all active:scale-98 text-left group"
        >
          <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
            <Camera className="w-5 h-5" />
          </div>
          <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
            Scan QR Code
          </span>
        </button>

        {/* Button 2: Add Room / Item */}
        <button
          id="action-add-item-room"
          onClick={() => {
            triggerHaptic('tap');
            setIsManualAddOpen(true);
          }}
          className="bg-white dark:bg-[#141822] hover:bg-slate-50 dark:hover:bg-[#1C2230] p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-[#242D3D] shadow-2xs flex items-center gap-3 cursor-pointer transition-all active:scale-98 text-left group"
        >
          <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
            <Plus className="w-5 h-5 stroke-[2.5]" />
          </div>
          <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
            Add Room / Item
          </span>
        </button>

        {/* Button 3: Room QR */}
        <button
          id="action-room-qr"
          onClick={() => {
            triggerHaptic('tap');
            setActiveTab('qr');
          }}
          className="bg-white dark:bg-[#141822] hover:bg-slate-50 dark:hover:bg-[#1C2230] p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-[#242D3D] shadow-2xs flex items-center gap-3 cursor-pointer transition-all active:scale-98 text-left group"
        >
          <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
            <QrCode className="w-5 h-5" />
          </div>
          <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
            Room QR
          </span>
        </button>

        {/* Button 4: Room Overview */}
        <button
          id="action-room-overview"
          onClick={() => {
            triggerHaptic('tap');
            setActiveTab('rooms');
          }}
          className="bg-white dark:bg-[#141822] hover:bg-slate-50 dark:hover:bg-[#1C2230] p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-[#242D3D] shadow-2xs flex items-center gap-3 cursor-pointer transition-all active:scale-98 text-left group"
        >
          <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
            <Home className="w-5 h-5" />
          </div>
          <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
            Room Overview
          </span>
        </button>

      </div>

      {/* SECTION 5: 4-Column Stats Row with Divider Lines */}
      <div className="bg-white dark:bg-[#141822] rounded-2xl border border-slate-200 dark:border-[#242D3D] shadow-2xs p-3 grid grid-cols-4 divide-x divide-slate-200 dark:divide-[#242D3D] text-center">
        
        {/* Column 1: Rooms */}
        <div 
          onClick={() => {
            triggerHaptic('tap');
            setActiveTab('rooms');
          }}
          className="px-1.5 cursor-pointer hover:opacity-80 transition-opacity"
        >
          <div className="flex items-center justify-center gap-1 text-slate-900 dark:text-white font-black text-sm sm:text-base">
            <Home className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
            <span>{summary?.roomCount ?? rooms.length}</span>
          </div>
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mt-0.5">
            Rooms
          </span>
        </div>

        {/* Column 2: Items */}
        <div 
          onClick={() => {
            triggerHaptic('tap');
            setActiveTab('rooms');
          }}
          className="px-1.5 cursor-pointer hover:opacity-80 transition-opacity"
        >
          <div className="flex items-center justify-center gap-1 text-slate-900 dark:text-white font-black text-sm sm:text-base">
            <Package className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
            <span>{summary?.itemCount ?? items.length}</span>
          </div>
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mt-0.5">
            Items
          </span>
        </div>

        {/* Column 3: Changes Today */}
        <div 
          onClick={() => {
            triggerHaptic('tap');
            setActiveTab('history');
          }}
          className="px-1.5 cursor-pointer hover:opacity-80 transition-opacity"
        >
          <div className="flex items-center justify-center gap-1 text-slate-900 dark:text-white font-black text-sm sm:text-base">
            <RotateCcw className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
            <span>{changesTodayCount}</span>
          </div>
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mt-0.5">
            Changes Today
          </span>
        </div>

        {/* Column 4: Vault Items */}
        <div 
          onClick={() => {
            triggerHaptic('tap');
            setActiveTab('secure');
          }}
          className="px-1.5 cursor-pointer hover:opacity-80 transition-opacity"
        >
          <div className="flex items-center justify-center gap-1 text-slate-900 dark:text-white font-black text-sm sm:text-base">
            <Lock className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
            <span>{summary?.sensitiveItemCount ?? 0}</span>
          </div>
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block mt-0.5">
            Vault Items
          </span>
        </div>

      </div>

      {/* SECTION 6: Recent Activity Section */}
      <div className="bg-white dark:bg-[#141822] rounded-2xl border border-slate-200 dark:border-[#242D3D] shadow-2xs p-4 space-y-3">
        
        {/* Header: Title & View All */}
        <div className="flex items-center justify-between">
          <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
            Recent Activity
          </h3>
          <button
            onClick={() => {
              triggerHaptic('tap');
              setActiveTab('history');
            }}
            className="text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 cursor-pointer"
          >
            <span>View All Activity</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Activity Items List */}
        <div className="divide-y divide-slate-100 dark:divide-[#242D3D]">
          {recentActivities.map((act) => (
            <div
              key={act.id}
              onClick={() => {
                triggerHaptic('tap');
                if (act.itemId) {
                  setSelectedItemId(act.itemId);
                } else {
                  setActiveTab('history');
                }
              }}
              className="py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-[#1A202C] px-2 rounded-xl transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 font-bold ${act.iconColor}`}>
                  {act.iconType === 'key' ? (
                    <Key className="w-4 h-4" />
                  ) : act.iconType === 'tool' ? (
                    <Wrench className="w-4 h-4" />
                  ) : (
                    <FileText className="w-4 h-4" />
                  )}
                </div>

                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                    {act.title}
                  </p>
                  <p className="text-[11px] text-slate-400 font-semibold">
                    {act.timeStr}
                  </p>
                </div>
              </div>

              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </div>
          ))}
        </div>

      </div>

      {/* SECTION 7: DEDICATED BOTTOM SECTION FOR CURRENTLY MISPLACED / UNPLACED ITEMS */}
      <div className="bg-white dark:bg-[#141822] rounded-2xl border-2 border-amber-200 dark:border-amber-900/60 shadow-md p-4 space-y-4 transition-all">
        
        {/* Section Header & "Total Items Unplaced" Action Button */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold shrink-0 ${
              misplacedItems.length > 0
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'bg-emerald-500 text-white shadow-md'
            }`}>
              {misplacedItems.length > 0 ? (
                <AlertTriangle className="w-5 h-5 stroke-[2.5]" />
              ) : (
                <CheckCircle2 className="w-5 h-5 stroke-[2.5]" />
              )}
            </div>

            <div>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                <span>Currently Misplaced Items</span>
                {misplacedItems.length > 0 && (
                  <span className="text-[11px] uppercase font-black px-2 py-0.5 bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-300 rounded-full border border-amber-300 dark:border-amber-700">
                    Needs Return
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                {misplacedItems.length > 0 
                  ? `${misplacedItems.length} items moved away from permanent location` 
                  : 'All items are currently in their permanent home spot'}
              </p>
            </div>
          </div>

          {/* Primary Action Button: "Total Items Unplaced / Misplaced" */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              id="total-unplaced-items-btn"
              onClick={() => {
                triggerHaptic('tap');
                setIsMisplacedExpanded(!isMisplacedExpanded);
              }}
              className={`px-4 py-2.5 rounded-xl font-black text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer shadow-sm active:scale-95 ${
                misplacedItems.length > 0
                  ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 border border-amber-400'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <span>Total Unplaced: {misplacedItems.length}</span>
              {isMisplacedExpanded ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {misplacedItems.length > 0 && (
              <button
                id="restore-all-misplaced-bottom-btn"
                onClick={handleRestoreAllMisplaced}
                disabled={isRestoringAll}
                className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-95 disabled:opacity-50 shrink-0"
                title="Replace all items back to permanent spots"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${isRestoringAll ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Replace All</span>
              </button>
            )}
          </div>
        </div>

        {/* Detailed Expandable List of Changed Locations & Replace Options */}
        {isMisplacedExpanded && (
          <div className="space-y-3 pt-1 border-t border-slate-100 dark:border-[#242D3D]">
            {misplacedItems.length === 0 ? (
              <div className="bg-emerald-50/70 dark:bg-emerald-950/30 rounded-xl p-4 text-center border border-emerald-200 dark:border-emerald-800 space-y-1">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 mx-auto" />
                <p className="text-xs sm:text-sm font-bold text-emerald-900 dark:text-emerald-200">
                  Zero items misplaced! Everything is in its right place.
                </p>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  When any item is kept in a different room or drawer, it will show up here with a 1-click restore button.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {misplacedItems.map((item) => (
                  <div
                    key={item.id}
                    className="bg-amber-50/40 dark:bg-[#191D26] rounded-xl p-3.5 border border-amber-200 dark:border-amber-900/50 shadow-2xs space-y-2.5 transition-all hover:shadow-xs"
                  >
                    {/* Item Name & Replace Button */}
                    <div className="flex items-center justify-between gap-2">
                      <div 
                        onClick={() => setSelectedItemId(item.id)}
                        className="flex items-center gap-2 cursor-pointer group min-w-0"
                      >
                        <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 flex items-center justify-center font-bold shrink-0">
                          <Package className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate group-hover:text-amber-600 transition-colors">
                            {item.name}
                          </h4>
                          <span className="text-[10px] text-amber-700 dark:text-amber-400 font-bold flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {item.durationAwayStr}
                          </span>
                        </div>
                      </div>

                      {/* 1-Click "Replace at Permanent Location" Button */}
                      <button
                        id={`restore-item-btn-${item.id}`}
                        onClick={() => handleRestoreItem(item.id, item.name)}
                        disabled={restoringItemId === item.id}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-black flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95 transition-all shrink-0"
                        title="Replace at permanent location"
                      >
                        <RotateCcw className={`w-3.5 h-3.5 ${restoringItemId === item.id ? 'animate-spin' : ''}`} />
                        <span>Replace at Home</span>
                      </button>
                    </div>

                    {/* Dual Breadcrumbs: Current Location vs Permanent Location */}
                    <div className="bg-white/80 dark:bg-[#12151C] rounded-lg p-2.5 border border-slate-200/80 dark:border-[#242D3D] grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      
                      {/* Current (Changed) Location */}
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase font-extrabold text-amber-700 dark:text-amber-400 block tracking-wider">
                          CURRENT LOCATION
                        </span>
                        <div className="font-bold text-slate-800 dark:text-slate-200 truncate flex items-center gap-1.5 mt-0.5">
                          <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span className="truncate">{item.currentStr}</span>
                        </div>
                      </div>

                      {/* Permanent Home Spot */}
                      <div className="min-w-0 sm:border-l sm:border-slate-200 dark:sm:border-[#242D3D] sm:pl-2.5">
                        <span className="text-[10px] uppercase font-extrabold text-emerald-700 dark:text-emerald-400 block tracking-wider">
                          PERMANENT LOCATION
                        </span>
                        <div className="font-bold text-slate-800 dark:text-slate-200 truncate flex items-center gap-1.5 mt-0.5">
                          <Home className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="truncate">{item.permStr}</span>
                        </div>
                      </div>

                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </div>

    </div>
  );
};
