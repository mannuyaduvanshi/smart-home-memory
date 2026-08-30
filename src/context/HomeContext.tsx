/**
 * Smart Home Memory - Global React State & Context
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { 
  HomeDatabaseSchema, 
  HomeSummary, 
  ActiveTab, 
  AssistantResponse, 
  PendingActionPayload,
  Room, 
  Item, 
  HistoryRecord, 
  QRCodeRecord,
  CommandLogEntry,
  ThemeMode,
  LanguageMode,
  CommandProcessState
} from '../types';
import { api, setSessionToken, getSessionToken } from '../services/api';
import { voiceEngine } from '../services/voice';

interface AlertState {
  type: 'success' | 'error' | 'info';
  message: string;
}

interface HomeContextType {
  database: HomeDatabaseSchema | null;
  summary: HomeSummary | null;
  isLoading: boolean;
  isInitialLoading: boolean;
  error: string | null;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  refreshData: () => Promise<void>;
  
  // Theme Management
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;

  // Security
  isSecureUnlocked: boolean;
  isSecurityConfigured: boolean;
  unlockSecureArea: (pin: string) => Promise<boolean>;
  setupSecureArea: (pin: string, timeoutMinutes?: number) => Promise<boolean>;
  lockSecureArea: () => Promise<void>;

  // AI & Voice
  language: LanguageMode;
  setLanguage: (lang: LanguageMode) => void;
  voiceLocale: 'hi-IN' | 'en-GB';
  setVoiceLocale: (locale: 'hi-IN' | 'en-GB') => void;
  executeCommand: (prompt: string, source?: 'VOICE' | 'TEXT') => Promise<AssistantResponse>;
  executeAudioCommand: (audioBlob: Blob, mimeType?: string, source?: 'VOICE') => Promise<AssistantResponse>;
  commandProcess: CommandProcessState | null;
  setCommandProcess: React.Dispatch<React.SetStateAction<CommandProcessState | null>>;
  startListeningProcess: (initialTranscript?: string) => void;
  updateListeningTranscript: (transcript: string, interim?: string) => void;
  clearCommandProcess: () => void;
  isVoiceModalOpen: boolean;
  setIsVoiceModalOpen: (open: boolean) => void;
  isVoiceHelpOpen: boolean;
  setIsVoiceHelpOpen: (open: boolean) => void;
  openVoiceHelp: () => void;
  voiceResponsesEnabled: boolean;
  setVoiceResponsesEnabled: (enabled: boolean) => void;
  speechVolume: number;
  setSpeechVolume: (volume: number) => void;
  isSpeechMuted: boolean;
  setIsSpeechMuted: (muted: boolean) => void;
  toggleSpeechMute: () => void;
  silenceTimeoutMs: number;
  setSilenceTimeoutMs: (ms: number) => void;
  verboseMode: boolean;
  setVerboseMode: (enabled: boolean) => void;
  pendingConfirmation: PendingActionPayload | null;
  setPendingConfirmation: (p: PendingActionPayload | null) => void;
  confirmPendingAction: () => Promise<AssistantResponse | undefined>;
  cancelPendingAction: () => void;
  globalSearchQuery: string;
  setGlobalSearchQuery: (query: string) => void;

  // Modals & Navigation Selection
  selectedRoomId: string | null;
  setSelectedRoomId: (id: string | null) => void;
  selectedItemId: string | null;
  setSelectedItemId: (id: string | null) => void;
  isManualAddOpen: boolean;
  setIsManualAddOpen: (open: boolean) => void;
  manualAddPrefilledRoom: string | null;
  manualAddPrefilledType: 'ITEM' | 'ROOM';
  openManualAdd: (roomName?: string, type?: 'ITEM' | 'ROOM') => void;
  isQRScannerOpen: boolean;
  setIsQRScannerOpen: (open: boolean) => void;
  openQRScanner: () => void;
  selectedQRTarget: { type: 'ROOM' | 'ITEM'; room?: Room; item?: Item; roomId?: string; itemId?: string } | null;
  openQRModal: (target: { type: 'ROOM' | 'ITEM'; room?: Room; item?: Item; roomId?: string; itemId?: string }) => void;
  closeQRModal: () => void;
  isDiagnosticsOpen: boolean;
  setIsDiagnosticsOpen: (open: boolean) => void;

  // Android & Mobile Integration
  isAndroidModalOpen: boolean;
  setIsAndroidModalOpen: (open: boolean) => void;
  openAndroidInstall: () => void;
  triggerHaptic: (type?: 'tap' | 'success' | 'warning' | 'error' | number) => void;

  // Undo & Alerts
  undo: () => Promise<void>;
  lastUndoMessage: string | null;
  activeAlert: AlertState | null;
  showAlert: (type: 'success' | 'error' | 'info', message: string) => void;

  // Command Log Overlay
  recentCommandLogs: CommandLogEntry[];
  isCommandLogVisible: boolean;
  setIsCommandLogVisible: (visible: boolean) => void;
  clearCommandLogs: () => void;
}

const HomeContext = createContext<HomeContextType | undefined>(undefined);

export const HomeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [database, setDatabase] = useState<HomeDatabaseSchema | null>(null);
  const [summary, setSummary] = useState<HomeSummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [globalSearchQuery, setGlobalSearchQuery] = useState<string>('');

  // Global Theme Mode State
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('home_memory_theme') as ThemeMode | null;
      if (saved && (saved === 'light' || saved === 'dark' || saved === 'system')) {
        return saved;
      }
    }
    return 'system';
  });

  const [systemIsDark, setSystemIsDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  // Track system dark mode changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      setSystemIsDark(e.matches);
    };

    setSystemIsDark(mediaQuery.matches);
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    } else if (mediaQuery.addListener) {
      mediaQuery.addListener(handleChange);
      return () => mediaQuery.removeListener(handleChange);
    }
  }, []);

  const resolvedTheme: 'light' | 'dark' = theme === 'system' 
    ? (systemIsDark ? 'dark' : 'light') 
    : theme;

  const setTheme = useCallback((newTheme: ThemeMode) => {
    setThemeState(newTheme);
    if (typeof window !== 'undefined') {
      localStorage.setItem('home_memory_theme', newTheme);
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(next);
  }, [resolvedTheme, setTheme]);

  // Apply theme to DOM and mobile status bar
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }

    // Update mobile theme-color meta tag for high contrast status bar
    let metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (!metaThemeColor) {
      metaThemeColor = document.createElement('meta');
      metaThemeColor.setAttribute('name', 'theme-color');
      document.head.appendChild(metaThemeColor);
    }
    metaThemeColor.setAttribute('content', resolvedTheme === 'dark' ? '#121418' : '#FAF9F5');
  }, [resolvedTheme]);

  // Security
  const [isSecureUnlocked, setIsSecureUnlocked] = useState(Boolean(getSessionToken()));
  const [isSecurityConfigured, setIsSecurityConfigured] = useState(false);

  // Modals
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [isVoiceHelpOpen, setIsVoiceHelpOpen] = useState(false);
  const [isManualAddOpen, setIsManualAddOpen] = useState(false);
  const [manualAddPrefilledRoom, setManualAddPrefilledRoom] = useState<string | null>(null);
  const [manualAddPrefilledType, setManualAddPrefilledType] = useState<'ITEM' | 'ROOM'>('ITEM');
  const [isQRScannerOpen, setIsQRScannerOpen] = useState(false);
  const [selectedQRTarget, setSelectedQRTarget] = useState<{ type: 'ROOM' | 'ITEM'; room?: Room; item?: Item; roomId?: string; itemId?: string } | null>(null);
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState(false);
  const [isAndroidModalOpen, setIsAndroidModalOpen] = useState(false);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  const openVoiceHelp = useCallback(() => {
    setIsVoiceHelpOpen(true);
  }, []);

  const openAndroidInstall = useCallback(() => {
    setIsAndroidModalOpen(true);
  }, []);

  // Android / Mobile Haptic Vibration Engine using Navigator.vibrate()
  const triggerHaptic = useCallback((type: 'tap' | 'success' | 'warning' | 'error' | 'listening_start' | 'listening_stop' | 'processing_start' | 'processing_finish' | number = 'tap') => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        if (typeof type === 'number') {
          navigator.vibrate(type);
        } else if (type === 'tap') {
          navigator.vibrate(15);
        } else if (type === 'listening_start') {
          navigator.vibrate([35, 40, 25]);
        } else if (type === 'listening_stop') {
          navigator.vibrate(20);
        } else if (type === 'processing_start') {
          navigator.vibrate(25);
        } else if (type === 'processing_finish' || type === 'success') {
          navigator.vibrate([30, 50, 30]);
        } else if (type === 'warning') {
          navigator.vibrate([30, 50, 30]);
        } else if (type === 'error') {
          navigator.vibrate([40, 60, 40, 60, 40]);
        }
      } catch {
        // ignore
      }
    }
  }, []);

  // Android Hardware Back Button / Popstate Support
  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      // If any modal is open, prevent navigating away and close the modal instead
      if (isVoiceModalOpen) {
        setIsVoiceModalOpen(false);
      } else if (isVoiceHelpOpen) {
        setIsVoiceHelpOpen(false);
      } else if (isAndroidModalOpen) {
        setIsAndroidModalOpen(false);
      } else if (isQRScannerOpen) {
        setIsQRScannerOpen(false);
      } else if (selectedQRTarget) {
        setSelectedQRTarget(null);
      } else if (isManualAddOpen) {
        setIsManualAddOpen(false);
      } else if (isDiagnosticsOpen) {
        setIsDiagnosticsOpen(false);
      } else if (selectedItemId) {
        setSelectedItemId(null);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [
    isVoiceModalOpen,
    isVoiceHelpOpen,
    isAndroidModalOpen,
    isQRScannerOpen,
    selectedQRTarget,
    isManualAddOpen,
    isDiagnosticsOpen,
    selectedItemId
  ]);

  const openQRModal = useCallback((target: { type: 'ROOM' | 'ITEM'; room?: Room; item?: Item; roomId?: string; itemId?: string }) => {
    setSelectedQRTarget(target);
  }, []);

  const closeQRModal = useCallback(() => {
    setSelectedQRTarget(null);
  }, []);

  // Command Log Overlay State
  const [isCommandLogVisible, setIsCommandLogVisible] = useState<boolean>(() => {
    const saved = localStorage.getItem('smart_home_cmd_log_visible');
    return saved !== null ? saved === 'true' : true;
  });

  const [recentCommandLogs, setRecentCommandLogs] = useState<CommandLogEntry[]>(() => {
    try {
      const saved = localStorage.getItem('smart_home_recent_voice_cmd_logs');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    // Initial default seed commands for immediate visual verification
    return [
      {
        id: 'seed-cmd-3',
        query: 'Bedroom me left almira ke 2nd drawer me screwdriver add karo',
        response: {
          success: true,
          message: 'Saved Screwdriver in Bedroom > Left Almira > 2nd Drawer.',
          spokenText: 'Screwdriver has been added to Bedroom, Left Almira, 2nd Drawer.',
          executedTools: [{ name: 'add_item', args: { name: 'Screwdriver', room: 'Bedroom' }, result: { success: true } }]
        },
        timestamp: '10:45 AM',
        source: 'VOICE'
      },
      {
        id: 'seed-cmd-2',
        query: 'Kitchen me kya kya hai?',
        response: {
          success: true,
          message: 'Kitchen currently contains: Chai Patti, Masala Box, Cooking Oil, Coffee Mugs.',
          spokenText: 'Found 4 items in Kitchen.',
          executedTools: [{ name: 'query_room_contents', args: { room: 'Kitchen' }, result: { count: 4 } }]
        },
        timestamp: '10:52 AM',
        source: 'VOICE'
      },
      {
        id: 'seed-cmd-1',
        query: 'Screwdriver temporary living room me rakha hai',
        response: {
          success: true,
          message: 'Marked Screwdriver as temporary in Living Room (Home location: Bedroom > Left Almira).',
          spokenText: 'Screwdriver is now marked temporary in Living Room.',
          executedTools: [{ name: 'move_temporary', args: { name: 'Screwdriver', tempRoom: 'Living Room' }, result: { success: true } }]
        },
        timestamp: '11:00 AM',
        source: 'VOICE'
      }
    ];
  });

  useEffect(() => {
    localStorage.setItem('smart_home_cmd_log_visible', String(isCommandLogVisible));
  }, [isCommandLogVisible]);

  useEffect(() => {
    try {
      localStorage.setItem('smart_home_recent_voice_cmd_logs', JSON.stringify(recentCommandLogs.slice(0, 10)));
    } catch {
      // ignore
    }
  }, [recentCommandLogs]);

  const clearCommandLogs = useCallback(() => {
    setRecentCommandLogs([]);
    try {
      localStorage.removeItem('smart_home_recent_voice_cmd_logs');
    } catch {
      // ignore
    }
  }, []);

  const openManualAdd = useCallback((roomName?: string, type: 'ITEM' | 'ROOM' = 'ITEM') => {
    setManualAddPrefilledRoom(roomName || null);
    setManualAddPrefilledType(type);
    setIsManualAddOpen(true);
  }, []);

  const openQRScanner = useCallback(() => {
    setIsQRScannerOpen(true);
  }, []);

  const [language, setLanguageState] = useState<LanguageMode>(() => {
    if (typeof window !== 'undefined') {
      const savedLocale = localStorage.getItem('smart_home_voice_locale');
      if (savedLocale === 'en-GB') return 'en';
      if (savedLocale === 'hi-IN') return 'hi';
      const saved = localStorage.getItem('smart_home_voice_language') as LanguageMode | null;
      if (saved && (saved === 'en' || saved === 'hi' || saved === 'hinglish')) {
        return saved === 'hinglish' ? 'hi' : saved;
      }
    }
    return 'hi'; // Default Hindi-In
  });

  const [voiceLocale, setVoiceLocaleState] = useState<'hi-IN' | 'en-GB'>(() => {
    if (typeof window !== 'undefined') {
      const savedLocale = localStorage.getItem('smart_home_voice_locale') as 'hi-IN' | 'en-GB' | null;
      if (savedLocale === 'en-GB' || savedLocale === 'hi-IN') return savedLocale;
      const savedLang = localStorage.getItem('smart_home_voice_language');
      if (savedLang === 'en') return 'en-GB';
    }
    return 'hi-IN';
  });

  const setLanguage = useCallback((newLang: LanguageMode) => {
    setLanguageState(newLang);
    const locale: 'hi-IN' | 'en-GB' = newLang === 'en' ? 'en-GB' : 'hi-IN';
    setVoiceLocaleState(locale);
    voiceEngine.setSystemVoice(locale);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('smart_home_voice_language', newLang);
      localStorage.setItem('smart_home_voice_locale', locale);
    }
  }, []);

  const setVoiceLocale = useCallback((newLocale: 'hi-IN' | 'en-GB') => {
    setVoiceLocaleState(newLocale);
    const langMode: LanguageMode = newLocale === 'en-GB' ? 'en' : 'hi';
    setLanguageState(langMode);
    voiceEngine.setSystemVoice(newLocale);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('smart_home_voice_language', langMode);
      localStorage.setItem('smart_home_voice_locale', newLocale);
    }
  }, []);

  // Live Command Process Pipeline State (Listening -> Interpreting -> Processing -> Result)
  const [commandProcess, setCommandProcess] = useState<CommandProcessState | null>(null);

  const startListeningProcess = useCallback((initialTranscript?: string) => {
    setCommandProcess({
      stage: 'LISTENING',
      query: initialTranscript || '',
      language,
      stageMessage: language === 'hi' ? 'आवाज़ सुनी जा रही है... बोलिए...' : 'Listening to voice command...',
      startedAt: Date.now()
    });
  }, [language]);

  const updateListeningTranscript = useCallback((transcript: string, interim?: string) => {
    setCommandProcess(prev => {
      const fullQuery = interim ? `${transcript} ${interim}`.trim() : transcript;
      return {
        stage: 'LISTENING',
        query: fullQuery || (prev?.query || ''),
        language,
        stageMessage: language === 'hi' ? 'आवाज़ रिकॉर्ड हो रही है...' : 'Recording speech input...',
        startedAt: prev?.startedAt || Date.now()
      };
    });
  }, [language]);

  const clearCommandProcess = useCallback(() => {
    setCommandProcess(null);
  }, []);

  // Alerts & Undo
  const [activeAlert, setActiveAlert] = useState<AlertState | null>(null);
  const [lastUndoMessage, setLastUndoMessage] = useState<string | null>(null);

  const showAlert = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    setActiveAlert({ type, message });
    setTimeout(() => {
      setActiveAlert(curr => curr?.message === message ? null : curr);
    }, 4000);
  }, []);

  // Voice & Audio Output Settings
  const [voiceResponsesEnabled, setVoiceResponsesEnabledState] = useState(true);
  const [speechVolume, setSpeechVolumeState] = useState<number>(() => voiceEngine.speechVolume);
  const [isSpeechMuted, setIsSpeechMutedState] = useState<boolean>(() => voiceEngine.isMuted);
  const [silenceTimeoutMs, setSilenceTimeoutMsState] = useState<number>(() => voiceEngine.getSilenceTimeout());

  const refreshData = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      const [dbData, sumData, secStatus] = await Promise.all([
        api.getDatabase(),
        api.getSummary(),
        api.getSecurityStatus(),
      ]);

      setDatabase(dbData);
      setSummary(sumData);
      setIsSecureUnlocked(secStatus.isUnlocked);
      setIsSecurityConfigured(secStatus.isConfigured);
    } catch (err: any) {
      console.error('Failed to fetch home data:', err);
      setError(err.message || 'Failed to load home data');
    } finally {
      setIsLoading(false);
      setIsInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Verbose Mode State (Read back item and location for explicit confirmation before database mutations)
  const [verboseMode, setVerboseModeState] = useState<boolean>(() => {
    try {
      return localStorage.getItem('smart_home_verbose_mode') === 'true';
    } catch {
      return false;
    }
  });

  const setVerboseMode = useCallback((enabled: boolean) => {
    setVerboseModeState(enabled);
    try {
      localStorage.setItem('smart_home_verbose_mode', String(enabled));
    } catch {
      // ignore
    }
  }, []);

  // Pending Confirmation State for Verbose Mode
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingActionPayload | null>(null);

  const confirmPendingAction = useCallback(async (): Promise<AssistantResponse | undefined> => {
    if (!pendingConfirmation) return undefined;
    try {
      setIsLoading(true);
      const res = await api.confirmAction(
        { toolName: pendingConfirmation.toolName, args: pendingConfirmation.args },
        'VOICE',
        language
      );

      setPendingConfirmation(null);
      await refreshData();
      triggerHaptic('processing_finish');

      if (res.spokenText || res.message) {
        voiceEngine.speak(res.spokenText || res.message, true);
      }

      showAlert('success', res.message || 'Database updated successfully.');
      return res;
    } catch (err: any) {
      triggerHaptic('error');
      const failMsg = err.message || 'Failed to execute confirmed action.';
      showAlert('error', failMsg);
      if (voiceResponsesEnabled) {
        voiceEngine.speak('Action failed. Please try again.');
      }
      return { success: false, message: failMsg, error: failMsg };
    } finally {
      setIsLoading(false);
    }
  }, [pendingConfirmation, language, refreshData, voiceResponsesEnabled, showAlert, triggerHaptic]);

  const cancelPendingAction = useCallback(() => {
    if (!pendingConfirmation) return;
    setPendingConfirmation(null);
    triggerHaptic('warning');
    const cancelMsg = language === 'hi' 
      ? 'Karya radd kar diya gaya hai. Database me koi badlav nahi hua.' 
      : 'Action cancelled. Database was not changed.';
    showAlert('info', cancelMsg);
    if (voiceResponsesEnabled) {
      voiceEngine.speak(cancelMsg);
    }
  }, [pendingConfirmation, language, voiceResponsesEnabled, showAlert, triggerHaptic]);

  const setSilenceTimeoutMs = useCallback((ms: number) => {
    setSilenceTimeoutMsState(ms);
    voiceEngine.setSilenceTimeout(ms);
  }, []);

  const setVoiceResponsesEnabled = useCallback((enabled: boolean) => {
    setVoiceResponsesEnabledState(enabled);
    voiceEngine.voiceResponsesEnabled = enabled;
  }, []);

  const setSpeechVolume = useCallback((volume: number) => {
    setSpeechVolumeState(volume);
    voiceEngine.setSpeechVolume(volume);
  }, []);

  const setIsSpeechMuted = useCallback((muted: boolean) => {
    setIsSpeechMutedState(muted);
    voiceEngine.setMuted(muted);
  }, []);

  const toggleSpeechMute = useCallback(() => {
    const nextMuted = voiceEngine.toggleMute();
    setIsSpeechMutedState(nextMuted);
  }, []);

  // Listen to external voiceEngine volume/mute updates
  useEffect(() => {
    voiceEngine.onAudioSettingsChange = (vol, muted) => {
      setSpeechVolumeState(vol);
      setIsSpeechMutedState(muted);
    };
  }, []);

  // Security actions
  const unlockSecureArea = async (pin: string): Promise<boolean> => {
    try {
      const res = await api.unlockSecureArea(pin);
      if (res.success && res.sessionToken) {
        setIsSecureUnlocked(true);
        showAlert('success', 'Secure Area unlocked.');
        await refreshData();
        return true;
      }
      return false;
    } catch (err: any) {
      showAlert('error', err.message || 'Incorrect PIN');
      return false;
    }
  };

  const setupSecureArea = async (pin: string, timeoutMinutes = 5): Promise<boolean> => {
    try {
      const res = await api.setupSecurityPIN(pin, timeoutMinutes);
      if (res.success) {
        setIsSecurityConfigured(true);
        setIsSecureUnlocked(true);
        showAlert('success', 'Security PIN configured and Secure Area unlocked.');
        await refreshData();
        return true;
      }
      return false;
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to setup PIN');
      return false;
    }
  };

  const lockSecureArea = async () => {
    try {
      await api.lockSecureArea();
      setIsSecureUnlocked(false);
      showAlert('info', 'Secure Area locked.');
      await refreshData();
    } catch (err: any) {
      console.error('Lock error:', err);
    }
  };

  // AI Command Execution
  const executeCommand = async (prompt: string, source: 'VOICE' | 'TEXT' = 'TEXT'): Promise<AssistantResponse> => {
    try {
      const cleanPrompt = prompt.trim().toLowerCase();

      // Check if user is confirming or cancelling an active pending action
      if (pendingConfirmation) {
        const isConfirm = /^(yes|yeah|yep|confirm|haan|ha|kardo|kar do|save karo|theek hai|sahi hai|sure|proceed|ok|okay|do it)$/i.test(cleanPrompt) ||
          cleanPrompt.includes('confirm') ||
          cleanPrompt.includes('haan') ||
          cleanPrompt.includes('kardo') ||
          cleanPrompt.includes('kar do') ||
          cleanPrompt.includes('yes');

        const isCancel = /^(no|nah|nope|cancel|radd|mat karo|nahi|na|abort|stop|dont|don't)$/i.test(cleanPrompt) ||
          cleanPrompt.includes('cancel') ||
          cleanPrompt.includes('radd') ||
          cleanPrompt.includes('mat karo') ||
          cleanPrompt.includes('nahi') ||
          cleanPrompt.includes('no');

        if (isConfirm) {
          const confRes = await confirmPendingAction();
          return confRes || { success: true, message: 'Action confirmed.' };
        } else if (isCancel) {
          cancelPendingAction();
          return { success: true, message: 'Action cancelled.' };
        }
      }

      // Step 1: Interpreting stage
      setCommandProcess({
        stage: 'INTERPRETING',
        query: prompt,
        language,
        stageMessage: language === 'hi' ? 'आवाज़ और शब्दों का अर्थ समझा जा रहा है...' : 'Interpreting voice intent & extracting household entities...',
        startedAt: Date.now()
      });

      setTimeout(() => {
        setCommandProcess(prev => prev && prev.stage === 'INTERPRETING' ? {
          ...prev,
          stage: 'PROCESSING',
          stageMessage: language === 'hi' ? 'डेटाबेस में बदलाव और कमरों की स्थिति जाँची जा रही है...' : 'Processing database mutations and verifying locations...'
        } : prev);
      }, 350);

      const res = await api.sendAICommand(prompt, source, language, verboseMode);
      
      // Auto-refresh DB if changes occurred
      if (res.success && res.executedTools && res.executedTools.length > 0) {
        await refreshData();
      }

      // Check if action requires confirmation (Verbose Mode Readback)
      if (res.requiresConfirmation && res.pendingAction) {
        setPendingConfirmation(res.pendingAction);
        triggerHaptic('warning');
      } else {
        setPendingConfirmation(null);
        // Physical Haptic Feedback: AI Finished Processing
        triggerHaptic(res.success ? 'processing_finish' : 'warning');
      }

      // Step 3: Result stage
      setCommandProcess({
        stage: 'RESULT',
        query: prompt,
        language,
        detectedIntent: res.intent,
        entities: res.entities,
        response: res,
        stageMessage: res.success 
          ? (language === 'hi' ? 'सफलतापूर्वक पूरा हुआ।' : 'Completed successfully.') 
          : (language === 'hi' ? 'पूरा नहीं हो सका।' : 'Could not complete.'),
        startedAt: Date.now(),
        completedAt: Date.now()
      });

      // Record to persistent command logs
      const logEntry: CommandLogEntry = {
        id: `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        query: prompt,
        response: res,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        source
      };
      setRecentCommandLogs(prev => [logEntry, ...prev.slice(0, 9)]);

      if (res.requiresSecurityUnlock) {
        showAlert('info', 'Secure area unlock required for this action.');
        const unlockPrompt = language === 'hi' 
          ? 'Is action ke liye security PIN unlock zaroori hai.' 
          : 'Secure area unlock is required for this action.';
        voiceEngine.speak(unlockPrompt, true);
      } else {
        // Always speak the result at least one time upon execution
        const textToSpeak = res.spokenText || res.message;
        if (textToSpeak) {
          voiceEngine.speak(textToSpeak, true);
        }
      }

      return res;
    } catch (err: any) {
      triggerHaptic('error');
      const failMsg = err.message || 'Failed to execute command.';
      showAlert('error', failMsg);

      const errResponse: AssistantResponse = {
        success: false,
        message: failMsg,
        error: failMsg
      };

      setCommandProcess({
        stage: 'ERROR',
        query: prompt,
        language,
        response: errResponse,
        stageMessage: failMsg,
        startedAt: Date.now(),
        completedAt: Date.now()
      });

      const logEntry: CommandLogEntry = {
        id: `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        query: prompt,
        response: errResponse,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        source
      };
      setRecentCommandLogs(prev => [logEntry, ...prev.slice(0, 9)]);

      return errResponse;
    }
  };

  // AI Direct Audio Command Execution (Multimodal Gemini Fallback)
  const executeAudioCommand = async (audioBlob: Blob, mimeType: string = 'audio/webm', source: 'VOICE' = 'VOICE'): Promise<AssistantResponse> => {
    try {
      setCommandProcess({
        stage: 'INTERPRETING',
        query: 'Processing Voice Audio...',
        language,
        stageMessage: language === 'hi' ? 'ऑडियो आवाज़ का विश्लेषण किया जा रहा है...' : 'Analyzing multimodal voice audio stream...',
        startedAt: Date.now()
      });

      setTimeout(() => {
        setCommandProcess(prev => prev && prev.stage === 'INTERPRETING' ? {
          ...prev,
          stage: 'PROCESSING',
          stageMessage: language === 'hi' ? 'डेटाबेस में बदलाव और कमरों की स्थिति जाँची जा रही है...' : 'Processing database mutations and verifying locations...'
        } : prev);
      }, 350);

      const res = await api.sendAudioCommand(audioBlob, mimeType, source, language, verboseMode);
      
      // Auto-refresh DB if changes occurred
      if (res.success && res.executedTools && res.executedTools.length > 0) {
        await refreshData();
      }

      // Check if action requires confirmation (Verbose Mode Readback)
      if (res.requiresConfirmation && res.pendingAction) {
        setPendingConfirmation(res.pendingAction);
        triggerHaptic('warning');
      } else {
        setPendingConfirmation(null);
        // Physical Haptic Feedback: AI Finished Processing
        triggerHaptic(res.success ? 'processing_finish' : 'warning');
      }

      setCommandProcess({
        stage: 'RESULT',
        query: res.intent ? `Voice: ${res.intent}` : (res.message || 'Spoken Voice Command'),
        language,
        detectedIntent: res.intent,
        entities: res.entities,
        response: res,
        stageMessage: res.success 
          ? (language === 'hi' ? 'सफलतापूर्वक पूरा हुआ।' : 'Completed successfully.') 
          : (language === 'hi' ? 'पूरा नहीं हो सका।' : 'Could not complete.'),
        startedAt: Date.now(),
        completedAt: Date.now()
      });

      // Record to persistent command logs
      const logEntry: CommandLogEntry = {
        id: `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        query: res.intent ? `Voice: ${res.intent}` : (res.message || 'Spoken Voice Command'),
        response: res,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        source
      };
      setRecentCommandLogs(prev => [logEntry, ...prev.slice(0, 9)]);

      if (res.requiresSecurityUnlock) {
        showAlert('info', 'Secure area unlock required for this action.');
        const unlockPrompt = language === 'hi' 
          ? 'Is action ke liye security PIN unlock zaroori hai.' 
          : 'Secure area unlock is required for this action.';
        voiceEngine.speak(unlockPrompt, true);
      } else {
        const textToSpeak = res.spokenText || res.message;
        if (textToSpeak) {
          voiceEngine.speak(textToSpeak, true);
        }
      }

      return res;
    } catch (err: any) {
      triggerHaptic('error');
      const failMsg = err.message || 'Failed to execute voice audio command.';
      showAlert('error', failMsg);

      const errResponse: AssistantResponse = {
        success: false,
        message: failMsg,
        error: failMsg
      };

      setCommandProcess({
        stage: 'ERROR',
        query: 'Voice Command',
        language,
        response: errResponse,
        stageMessage: failMsg,
        startedAt: Date.now(),
        completedAt: Date.now()
      });

      const logEntry: CommandLogEntry = {
        id: `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        query: 'Spoken Voice Command',
        response: errResponse,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        source
      };
      setRecentCommandLogs(prev => [logEntry, ...prev.slice(0, 9)]);

      return errResponse;
    }
  };

  const undo = async () => {
    try {
      const res = await api.undo();
      if (res.success) {
        setLastUndoMessage(res.message);
        showAlert('success', res.message);
        await refreshData();
      }
    } catch (err: any) {
      showAlert('error', err.message || 'Cannot undo');
    }
  };

  return (
    <HomeContext.Provider
      value={{
        database,
        summary,
        isLoading,
        isInitialLoading,
        error,
        activeTab,
        setActiveTab,
        refreshData,
        theme,
        resolvedTheme,
        setTheme,
        toggleTheme,
        isSecureUnlocked,
        isSecurityConfigured,
        unlockSecureArea,
        setupSecureArea,
        lockSecureArea,
        language,
        setLanguage,
        voiceLocale,
        setVoiceLocale,
        executeCommand,
        executeAudioCommand,
        commandProcess,
        setCommandProcess,
        startListeningProcess,
        updateListeningTranscript,
        clearCommandProcess,
        isVoiceModalOpen,
        setIsVoiceModalOpen,
        isVoiceHelpOpen,
        setIsVoiceHelpOpen,
        openVoiceHelp,
        voiceResponsesEnabled,
        setVoiceResponsesEnabled,
        speechVolume,
        setSpeechVolume,
        isSpeechMuted,
        setIsSpeechMuted,
        toggleSpeechMute,
        silenceTimeoutMs,
        setSilenceTimeoutMs,
        verboseMode,
        setVerboseMode,
        pendingConfirmation,
        setPendingConfirmation,
        confirmPendingAction,
        cancelPendingAction,
        globalSearchQuery,
        setGlobalSearchQuery,
        selectedRoomId,
        setSelectedRoomId,
        selectedItemId,
        setSelectedItemId,
        isManualAddOpen,
        setIsManualAddOpen,
        manualAddPrefilledRoom,
        manualAddPrefilledType,
        openManualAdd,
        isQRScannerOpen,
        setIsQRScannerOpen,
        openQRScanner,
        selectedQRTarget,
        openQRModal,
        closeQRModal,
        isDiagnosticsOpen,
        setIsDiagnosticsOpen,
        isAndroidModalOpen,
        setIsAndroidModalOpen,
        openAndroidInstall,
        triggerHaptic,
        undo,
        lastUndoMessage,
        activeAlert,
        showAlert,
        recentCommandLogs,
        isCommandLogVisible,
        setIsCommandLogVisible,
        clearCommandLogs
      }}
    >
      {children}
    </HomeContext.Provider>
  );
};

export function useHome() {
  const context = useContext(HomeContext);
  if (!context) {
    throw new Error('useHome must be used within a HomeProvider');
  }
  return context;
}
