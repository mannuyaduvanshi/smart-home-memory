/**
 * Smart Home Memory - AI Voice Assistant Interactive Modal
 * Full-featured real-time voice & natural language interface.
 * Interfaces seamlessly with HomeContext to move items between locations,
 * query home inventory, manage temporary placements, and provide spoken feedback.
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Mic, 
  MicOff,
  X, 
  Volume2, 
  Volume1, 
  VolumeX, 
  Sparkles, 
  CheckCircle2, 
  AlertCircle, 
  RotateCcw, 
  Activity,
  Send,
  HelpCircle,
  ShieldAlert,
  MessageSquareQuote,
  Loader2,
  ChevronDown,
  ChevronUp,
  Clock,
  Radio,
  CornerDownLeft,
  Square,
  AudioLines,
  CheckCheck,
  Check,
  Ban,
  MoveRight,
  MapPin,
  Package,
  Layers,
  Search,
  Undo2,
  ArrowRight,
  Eye,
  RefreshCw,
  Building2,
  SlidersHorizontal,
  History,
  Tag
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { voiceEngine } from '../services/voice';
import { VoiceState, AssistantResponse, Item, Room } from '../types';
import { cleanDisplayMessage, cleanDisplayQuery } from '../utils/textSanitizer';
import { VoiceProcessPipeline } from './VoiceProcessPipeline';

interface ConversationTurn {
  id: string;
  query: string;
  response: AssistantResponse;
  timestamp: string;
}

interface FallbackState {
  type: 'TOO_QUIET' | 'AI_FAILED';
  title: string;
  message: string;
  audiblePrompt: string;
  rawInput?: string;
  timestamp: number;
}

export const VoiceAssistantModal: React.FC = () => {
  const { 
    database,
    summary,
    refreshData,
    language,
    setLanguage,
    isVoiceModalOpen, 
    setIsVoiceModalOpen, 
    executeCommand, 
    executeAudioCommand,
    commandProcess,
    setCommandProcess,
    startListeningProcess,
    updateListeningTranscript,
    clearCommandProcess,
    voiceResponsesEnabled,
    setVoiceResponsesEnabled,
    speechVolume,
    setSpeechVolume,
    isSpeechMuted,
    setIsSpeechMuted,
    toggleSpeechMute,
    setIsDiagnosticsOpen,
    setActiveTab,
    setSelectedRoomId,
    setSelectedItemId,
    setGlobalSearchQuery,
    triggerHaptic,
    verboseMode,
    pendingConfirmation,
    confirmPendingAction,
    cancelPendingAction,
    openVoiceHelp,
    undo,
    lastUndoMessage,
    showAlert
  } = useHome();

  const [voiceState, setVoiceState] = useState<VoiceState>('IDLE');
  const [transcript, setTranscript] = useState('');
  const [interimText, setInterimText] = useState('');
  const [inputText, setInputText] = useState('');
  const [lastAskedQuery, setLastAskedQuery] = useState<string>('');
  const [volume, setVolume] = useState(0);
  const [lastResponse, setLastResponse] = useState<AssistantResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fallbackPrompt, setFallbackPrompt] = useState<FallbackState | null>(null);
  const [autoRetryEnabled, setAutoRetryEnabled] = useState<boolean>(() => {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('shm_auto_retry_voice') !== 'false';
    }
    return true;
  });
  const [retryCountdown, setRetryCountdown] = useState<number | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [history, setHistory] = useState<ConversationTurn[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [activeSuggestionCategory, setActiveSuggestionCategory] = useState<'ALL' | 'MOVE' | 'QUERY'>('ALL');
  const [isUndoing, setIsUndoing] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const activeReqIdRef = useRef<string | null>(null);
  const retryAttemptsRef = useRef<number>(0);
  const retryTimerRef = useRef<any>(null);
  const countdownIntervalRef = useRef<any>(null);

  const clearFallbackPrompt = (resetAttempts = true) => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setRetryCountdown(null);
    setFallbackPrompt(null);
    if (resetAttempts) {
      retryAttemptsRef.current = 0;
    }
  };

  const cancelAutoRetry = () => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setRetryCountdown(null);
  };

  const triggerFallback = (type: 'TOO_QUIET' | 'AI_FAILED', rawQuery?: string, errorDetail?: string) => {
    clearFallbackPrompt(false);

    let title = '';
    let message = '';
    let audiblePrompt = '';

    if (type === 'TOO_QUIET') {
      title = language === 'hi' ? 'आवाज़ धीमी थी • दोबारा बोलें' : 'Audio Was Too Quiet or Not Detected';
      message = language === 'hi' 
        ? 'माइक्रोफ़ोन को आपकी आवाज़ साफ़ सुनाई नहीं दी। कृपया थोड़ा तेज़ बोलें या पास आकर कहें।' 
        : 'We could not detect clear speech. Please speak closer to your microphone or slightly louder.';
      audiblePrompt = language === 'hi' 
        ? 'मुझे आपकी आवाज़ साफ सुनाई नहीं दी। कृपया थोड़ा तेज़ बोलें और दोबारा कहें।' 
        : 'I couldn\'t hear that clearly. Please try speaking a bit louder.';
    } else {
      title = language === 'hi' ? 'कमांड समझ नहीं आया • दोबारा प्रयास करें' : 'Could Not Interpret Command • Try Again';
      message = errorDetail || (language === 'hi' 
        ? 'AI इस निर्देश का सटीक अर्थ नहीं समझ पाया। कृपया आसान शब्दों में बोलें (जैसे: "चाबी बेडरूम में रख दो" या "स्क्रूड्राइवर कहाँ है?")।' 
        : 'The AI could not interpret this request. Try phrasing simply (e.g. "Move keys to bedroom" or "Where is screwdriver?").');
      audiblePrompt = language === 'hi' 
        ? 'मैं यह समझ नहीं पाया। कृपया दोबारा बोलें या नीचे दिए गए सुझावों में से चुनें।' 
        : 'I couldn\'t understand that command. Please try speaking again.';
    }

    setFallbackPrompt({
      type,
      title,
      message,
      audiblePrompt,
      rawInput: rawQuery,
      timestamp: Date.now()
    });

    triggerHaptic('warning');

    // Spoken audible prompt if enabled
    if (voiceResponsesEnabled) {
      voiceEngine.speak(audiblePrompt);
    }

    // Auto-restart listening if auto-retry is enabled and attempts limit not exceeded
    if (autoRetryEnabled && retryAttemptsRef.current < 2) {
      retryAttemptsRef.current += 1;
      let secondsLeft = 3;
      setRetryCountdown(secondsLeft);

      countdownIntervalRef.current = setInterval(() => {
        secondsLeft -= 1;
        if (secondsLeft > 0) {
          setRetryCountdown(secondsLeft);
        } else {
          if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
          setRetryCountdown(null);
          startMic();
        }
      }, 1000);
    }
  };

  const toggleAutoRetrySetting = () => {
    const nextVal = !autoRetryEnabled;
    setAutoRetryEnabled(nextVal);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('shm_auto_retry_voice', String(nextVal));
    }
    if (!nextVal) {
      cancelAutoRetry();
    }
  };

  // Setup Voice Engine Callbacks
  useEffect(() => {
    if (!isVoiceModalOpen) {
      clearFallbackPrompt(true);
      voiceEngine.stopAndDiscardSession();
      voiceEngine.stopSpeaking();
      return;
    }

    voiceEngine.onStateChange = (state) => {
      setVoiceState(state);
    };

    voiceEngine.onTranscript = (finalTxt, interim) => {
      setTranscript(finalTxt);
      setInterimText(interim);
      updateListeningTranscript(finalTxt, interim);
      const combined = (finalTxt + (interim ? ' ' + interim : '')).trim();
      if (combined) {
        setInputText(combined);
      }
    };

    voiceEngine.onVolumeChange = (vol) => {
      setVolume(vol);
    };

    voiceEngine.onError = (err) => {
      setErrorMessage(err);
      triggerFallback('AI_FAILED', undefined, err);
    };

    voiceEngine.onInactivityTimeout = (msg) => {
      setErrorMessage(msg);
      setVoiceState('IDLE');
      clearCommandProcess();
      triggerFallback('TOO_QUIET');
    };

    // Auto-respond when speech turn completes
    voiceEngine.onSpeechComplete = async (turn) => {
      const query = turn.transcript.trim();
      if (query) {
        setInputText(query);
        await handleExecuteQuery(query, 'VOICE', turn.requestId);
      } else if (turn.audioBlob && turn.audioBlob.size > 1000 && !turn.isTooQuiet) {
        await handleExecuteAudioTurn(turn.audioBlob, turn.mimeType || 'audio/webm', turn.requestId);
      } else {
        triggerFallback('TOO_QUIET');
      }
    };

    // Auto-start microphone when opening modal
    startMic();

    return () => {
      clearFallbackPrompt(true);
      voiceEngine.stopAndDiscardSession();
      voiceEngine.stopSpeaking();
    };
  }, [isVoiceModalOpen]);

  // Auto-scroll to latest updates
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [transcript, interimText, lastResponse, isProcessing, commandProcess]);

  const startMic = async () => {
    clearFallbackPrompt(false);
    setErrorMessage(null);
    setTranscript('');
    setInterimText('');
    startListeningProcess();
    triggerHaptic('tap');
    try {
      await voiceEngine.startListening();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not start microphone.');
      triggerFallback('AI_FAILED', undefined, err?.message || 'Could not start microphone.');
    }
  };

  const stopMicAndProcess = async () => {
    triggerHaptic('tap');
    const turn = voiceEngine.finishCurrentTurn('MANUAL_STOP');
    if (!turn) return;
    
    if (turn.transcript && turn.transcript.trim()) {
      await handleExecuteQuery(turn.transcript.trim(), 'VOICE', turn.requestId);
    } else if (turn.audioBlob && turn.audioBlob.size > 2000 && !turn.isTooQuiet) {
      await handleExecuteAudioTurn(turn.audioBlob, turn.mimeType || 'audio/webm', turn.requestId);
    } else {
      const fallbackQuery = (transcript || interimText || inputText).trim();
      if (fallbackQuery) {
        await handleExecuteQuery(fallbackQuery, 'VOICE');
      } else {
        triggerFallback('TOO_QUIET');
      }
    }
  };

  const handleExecuteAudioTurn = async (audioBlob: Blob, mimeType: string, requestId?: string) => {
    if (isProcessing) return;
    if (requestId && activeReqIdRef.current === requestId) return;
    if (requestId) activeReqIdRef.current = requestId;

    setLastAskedQuery('Listening to voice audio...');
    setIsProcessing(true);
    setVoiceState('UNDERSTANDING');
    setErrorMessage(null);

    try {
      const response = await executeAudioCommand(audioBlob, mimeType, 'VOICE');
      setLastResponse(response);
      setInputText('');
      setTranscript('');
      setInterimText('');
      if (response.intent || response.message) {
        setLastAskedQuery(response.intent ? `Intent: ${response.intent}` : response.message);
      }
      
      const newTurn: ConversationTurn = {
        id: Date.now().toString(),
        query: response.intent || 'Voice Command',
        response,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      };
      setHistory(prev => [newTurn, ...prev]);

      if (response.success) {
        triggerHaptic('success');
        clearFallbackPrompt(true);
      } else {
        triggerHaptic('warning');
        triggerFallback('AI_FAILED', undefined, response.message || response.error);
      }
    } catch (err: any) {
      const faultMsg = err.message || 'Failed to process voice audio.';
      setErrorMessage(faultMsg);
      triggerHaptic('error');
      triggerFallback('AI_FAILED', undefined, faultMsg);
      if (voiceResponsesEnabled) {
        voiceEngine.speak(faultMsg);
      }
    } finally {
      setIsProcessing(false);
      activeReqIdRef.current = null;
      if (voiceEngine.state !== 'SPEAKING') {
        setVoiceState('IDLE');
      }
    }
  };

  const handleExecuteQuery = async (query: string, source: 'VOICE' | 'TEXT', requestId?: string) => {
    if (!query.trim() || isProcessing) return;
    if (requestId && activeReqIdRef.current === requestId) return;
    if (requestId) activeReqIdRef.current = requestId;

    setLastAskedQuery(query);
    setIsProcessing(true);
    setVoiceState('UNDERSTANDING');
    setErrorMessage(null);

    try {
      const response = await executeCommand(query, source);
      setLastResponse(response);
      setInputText('');
      setTranscript('');
      setInterimText('');
      
      const newTurn: ConversationTurn = {
        id: Date.now().toString(),
        query,
        response,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      };
      setHistory(prev => [newTurn, ...prev]);

      if (response.success) {
        triggerHaptic('success');
        clearFallbackPrompt(true);
      } else {
        triggerHaptic('warning');
        triggerFallback('AI_FAILED', query, response.message || response.error);
      }
    } catch (err: any) {
      const faultMsg = err.message || 'Failed to process command.';
      setErrorMessage(faultMsg);
      triggerHaptic('error');
      triggerFallback('AI_FAILED', query, faultMsg);
      if (voiceResponsesEnabled) {
        voiceEngine.speak(faultMsg);
      }
    } finally {
      setIsProcessing(false);
      activeReqIdRef.current = null;
      if (voiceEngine.state !== 'SPEAKING') {
        setVoiceState('IDLE');
      }
    }
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isListening) {
      voiceEngine.stopListening();
    }
    handleExecuteQuery(inputText, 'TEXT');
  };

  const handleQuickCommand = async (cmd: string) => {
    triggerHaptic('tap');
    voiceEngine.stopListening();
    setInputText(cmd);
    setTranscript(cmd);
    await handleExecuteQuery(cmd, 'TEXT');
  };

  const handleUndoMove = async () => {
    try {
      setIsUndoing(true);
      triggerHaptic('tap');
      await undo();
      await refreshData();
      triggerHaptic('success');
      showAlert('success', 'Previous action was reverted successfully.');
    } catch (err: any) {
      showAlert('error', err.message || 'Failed to undo action.');
    } finally {
      setIsUndoing(false);
    }
  };

  const handleNavigateToRoom = (roomId: string) => {
    triggerHaptic('tap');
    voiceEngine.stopSpeaking();
    setSelectedRoomId(roomId);
    setActiveTab('rooms');
    setIsVoiceModalOpen(false);
  };

  const handleNavigateToItem = (itemId: string, itemName?: string) => {
    triggerHaptic('tap');
    voiceEngine.stopSpeaking();
    setSelectedItemId(itemId);
    if (itemName) {
      setGlobalSearchQuery(itemName);
    }
    setActiveTab('search');
    setIsVoiceModalOpen(false);
  };

  // Inspect executed tools from response to detect movements or inventory queries
  const executedMovement = useMemo(() => {
    if (!lastResponse || !lastResponse.executedTools) return null;
    const moveTool = lastResponse.executedTools.find(t => 
      t.name === 'move_item_location' || 
      t.name === 'restore_item_to_original' ||
      t.name === 'add_locations_and_items'
    );
    if (!moveTool) return null;

    const args = moveTool.args || {};
    const result = moveTool.result || {};
    const itemData = result.item || result.items?.[0] || lastResponse.targetItem;
    
    return {
      toolName: moveTool.name,
      itemName: args.itemName || itemData?.name || args.items?.[0]?.name || 'Item',
      targetRoomName: args.targetRoomName || args.roomName || result.room?.name || 'Room',
      targetLocationHierarchy: args.targetLocationHierarchy || args.locationHierarchy || [],
      isTemporary: Boolean(args.isTemporary || result.isTemporary || itemData?.isTemporary),
      isRestore: moveTool.name === 'restore_item_to_original',
      item: itemData,
      roomId: itemData?.roomId || result.room?.id
    };
  }, [lastResponse]);

  const executedInventoryQuery = useMemo(() => {
    if (!lastResponse || !lastResponse.executedTools) return null;
    const queryTool = lastResponse.executedTools.find(t => 
      t.name === 'search_and_find_item' || 
      t.name === 'get_room_inventory' ||
      t.name === 'get_home_summary_overview'
    );
    if (!queryTool) return null;

    const args = queryTool.args || {};
    const result = queryTool.result || {};

    if (queryTool.name === 'search_and_find_item') {
      const candidates: Item[] = result.items || (result.item ? [result.item] : []);
      // Also match in local database if available
      const localMatches = database?.items.filter(it => 
        it.name.toLowerCase().includes((args.query || '').toLowerCase()) ||
        it.aliases?.some(a => a.toLowerCase().includes((args.query || '').toLowerCase()))
      ) || [];
      const combined = candidates.length > 0 ? candidates : localMatches;

      return {
        type: 'ITEM_SEARCH' as const,
        query: args.query,
        items: combined,
        bestMatch: combined[0] || null
      };
    }

    if (queryTool.name === 'get_room_inventory') {
      const roomName = args.roomName;
      const room = database?.rooms.find(r => r.name.toLowerCase() === (roomName || '').toLowerCase());
      const roomItems = database?.items.filter(it => it.roomId === room?.id) || result.items || [];

      return {
        type: 'ROOM_INVENTORY' as const,
        roomName: roomName || room?.name || 'Room',
        room,
        items: roomItems
      };
    }

    if (queryTool.name === 'get_home_summary_overview') {
      return {
        type: 'HOME_SUMMARY' as const,
        totalItems: database?.items.length || summary?.itemCount || 0,
        totalRooms: database?.rooms.length || summary?.roomCount || 0,
        temporaryCount: database?.items.filter(i => i.isTemporary).length || summary?.temporaryItemCount || 0
      };
    }

    return null;
  }, [lastResponse, database, summary]);

  // Context-aware dynamic suggestions derived from actual home database
  const dynamicSuggestions = useMemo(() => {
    const rooms = database?.rooms || [];
    const items = database?.items || [];

    const firstItem = items[0]?.name || (language === 'hi' ? 'स्क्रूड्राइवर' : 'screwdriver');
    const secondItem = items[1]?.name || (language === 'hi' ? 'चाबी' : 'keys');
    const firstRoom = rooms[0]?.name || (language === 'hi' ? 'किचन' : 'Kitchen');
    const secondRoom = rooms[1]?.name || (language === 'hi' ? 'लिविंग रूम' : 'Living Room');
    const thirdRoom = rooms[2]?.name || (language === 'hi' ? 'बेडरूम' : 'Bedroom');

    if (language === 'hi') {
      return [
        {
          category: 'MOVE' as const,
          type: 'स्थान बदलें (Move)',
          cmd: `${firstItem} को ${secondRoom} में रख दो`,
          desc: 'स्थायी रूप से नया स्थान सेट करें'
        },
        {
          category: 'MOVE' as const,
          type: 'अस्थायी बदलाव (Temporary)',
          cmd: `${secondItem} को थोड़ी देर के लिए ${firstRoom} में रखा है`,
          desc: 'अस्थायी स्थिति दर्ज करें'
        },
        {
          category: 'MOVE' as const,
          type: 'मूल स्थान पर वापसी (Restore)',
          cmd: `${firstItem} को वापस अपनी जगह पर रख दो`,
          desc: 'मूल स्थायी पते पर लौटाएँ'
        },
        {
          category: 'QUERY' as const,
          type: 'सामान खोजें (Find Item)',
          cmd: `${firstItem} कहाँ रखा है?`,
          desc: 'सटीक कमरा और दराज ढूँढें'
        },
        {
          category: 'QUERY' as const,
          type: 'कमरे की सूची (Room Inventory)',
          cmd: `${firstRoom} में क्या-क्या सामान है?`,
          desc: 'कमरे के सभी आइटम देखें'
        },
        {
          category: 'QUERY' as const,
          type: 'घर का सारांश (Home Summary)',
          cmd: 'पूरे घर का इन्वेंटरी सारांश बताओ',
          desc: 'कमरे, सामान और अस्थायी वस्तुएँ'
        }
      ];
    }

    return [
      {
        category: 'MOVE' as const,
        type: 'Move Item',
        cmd: `Move ${firstItem} to ${secondRoom}`,
        desc: 'Permanently update item location'
      },
      {
        category: 'MOVE' as const,
        type: 'Temporary Move',
        cmd: `Temporarily shifted ${secondItem} to ${firstRoom}`,
        desc: 'Log temporary placement without losing home address'
      },
      {
        category: 'MOVE' as const,
        type: 'Restore Item',
        cmd: `Restore ${firstItem} to original place`,
        desc: 'Return item back to permanent home'
      },
      {
        category: 'QUERY' as const,
        type: 'Find Item',
        cmd: `Where is my ${firstItem}?`,
        desc: 'Find exact room and shelf path'
      },
      {
        category: 'QUERY' as const,
        type: 'Room Inventory',
        cmd: `What items are inside the ${firstRoom}?`,
        desc: 'List all items stored in this room'
      },
      {
        category: 'QUERY' as const,
        type: 'Home Overview',
        cmd: `Give me a full home inventory summary`,
        desc: 'Total items, rooms & temporary shifts'
      }
    ];
  }, [database, language]);

  const filteredSuggestions = useMemo(() => {
    if (activeSuggestionCategory === 'ALL') return dynamicSuggestions;
    return dynamicSuggestions.filter(s => s.category === activeSuggestionCategory);
  }, [dynamicSuggestions, activeSuggestionCategory]);

  if (!isVoiceModalOpen) return null;

  const isListening = voiceState === 'LISTENING' || voiceState === 'TRANSCRIBING';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-xs transition-all">
      <div 
        className="bg-[#FAF9F5] border-2 border-[#E8E6DF] rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#E8E6DF] bg-white/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#2D5A43] to-[#1F3D2E] flex items-center justify-center text-white shadow-md">
              <Sparkles className="w-5 h-5 text-emerald-300 animate-pulse" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-[#22211E] tracking-tight">
                AI Voice Assistant
              </h2>
              <p className="text-xs text-[#737168] font-medium">
                {language === 'hi' ? 'हिन्दी वॉयस असिस्टेंट • सामान स्थान व इन्वेंटरी' : 'English Voice Assistant • Move Items & Query Inventory'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Language Selector */}
            <div className="flex items-center bg-stone-100 p-1 rounded-full border border-stone-300 shadow-2xs">
              <button
                id="voice-modal-lang-hi-btn"
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  voiceEngine.stopSpeaking();
                  setLanguage('hi');
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  language === 'hi'
                    ? 'bg-[#2D5A43] text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
                title="Hindi (hi-IN) - Default"
              >
                <span>🇮🇳</span>
                <span>Hindi</span>
              </button>
              <button
                id="voice-modal-lang-en-btn"
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  voiceEngine.stopSpeaking();
                  setLanguage('en');
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  language === 'en'
                    ? 'bg-[#2D5A43] text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
                title="English (en-GB)"
              >
                <span>🇬🇧</span>
                <span>English</span>
              </button>
            </div>

            {/* Voice Commands Guide / Reference Button */}
            <button
              id="voice-modal-help-guide-btn"
              onClick={() => {
                triggerHaptic('tap');
                openVoiceHelp();
              }}
              className="px-3 py-2 rounded-xl border border-stone-200 hover:border-emerald-300 bg-stone-50 hover:bg-emerald-50 text-stone-700 hover:text-[#2D5A43] flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer shadow-2xs"
              title="View Voice Commands Guide"
            >
              <HelpCircle className="w-4 h-4 text-emerald-700" />
              <span className="hidden sm:inline">Commands Help</span>
            </button>

            {/* Audio & Mute Toggle */}
            <button
              onClick={() => {
                triggerHaptic('tap');
                toggleSpeechMute();
              }}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                !isSpeechMuted && voiceResponsesEnabled
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300' 
                  : 'bg-red-50 text-red-600 border-red-200'
              }`}
              title={!isSpeechMuted && voiceResponsesEnabled ? `Voice Output: ON (${Math.round(speechVolume * 100)}%) - Click to Mute` : 'Voice Output: MUTED - Click to Unmute'}
            >
              {!isSpeechMuted && voiceResponsesEnabled ? (
                speechVolume > 0.5 ? <Volume2 className="w-5 h-5 text-emerald-700" /> : <Volume1 className="w-5 h-5 text-emerald-700" />
              ) : (
                <VolumeX className="w-5 h-5 text-red-600" />
              )}
            </button>

            {/* Close Button */}
            <button
              onClick={() => {
                triggerHaptic('tap');
                setIsVoiceModalOpen(false);
              }}
              className="w-10 h-10 flex items-center justify-center text-stone-400 hover:text-stone-800 hover:bg-stone-100 rounded-xl transition-all cursor-pointer"
              title="Close Voice Assistant"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">

          {/* Large Interactive Microphone Centerpiece */}
          <div className="flex flex-col items-center justify-center py-2 text-center">
            
            {/* Visualizer Rings */}
            <div className="relative flex items-center justify-center">
              {/* Listening Ripple Waves */}
              {isListening && (
                <>
                  <div 
                    className="absolute w-40 h-40 rounded-full bg-emerald-500/20 animate-ping"
                    style={{ animationDuration: '1.8s' }}
                  />
                  <div 
                    className="absolute rounded-full bg-[#2D5A43]/20 transition-all duration-75"
                    style={{ 
                      width: `${110 + volume * 1.3}px`, 
                      height: `${110 + volume * 1.3}px` 
                    }}
                  />
                </>
              )}

              {/* Visual Speaking Waveform Aura */}
              {voiceState === 'SPEAKING' && (
                <>
                  <div className="absolute w-44 h-44 rounded-full bg-teal-400/20 animate-sound-ring pointer-events-none" />
                  <div className="absolute w-36 h-36 rounded-full bg-blue-500/25 animate-speaking-aura pointer-events-none" />
                  <div className="absolute w-32 h-32 rounded-full bg-teal-300/30 animate-ping pointer-events-none" style={{ animationDuration: '2.5s' }} />
                </>
              )}

              <button
                id="voice-modal-mic-toggle-btn"
                onClick={() => {
                  if (voiceState === 'SPEAKING') {
                    triggerHaptic('tap');
                    voiceEngine.stopSpeaking();
                    setVoiceState('IDLE');
                  } else if (isListening) {
                    stopMicAndProcess();
                  } else {
                    startMic();
                  }
                }}
                disabled={isProcessing}
                className={`relative z-10 w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center text-white shadow-2xl transition-all cursor-pointer active:scale-95 ${
                  isListening
                    ? 'bg-red-600 hover:bg-red-700 ring-8 ring-red-200 animate-pulse'
                    : voiceState === 'SPEAKING'
                    ? 'bg-teal-600 hover:bg-teal-700 ring-8 ring-teal-200 shadow-teal-500/40'
                    : isProcessing
                    ? 'bg-amber-600 cursor-wait'
                    : 'bg-[#2D5A43] hover:bg-[#234634] ring-8 ring-emerald-100'
                }`}
                title={
                  voiceState === 'SPEAKING'
                    ? 'Speaking response - Tap to Stop Audio'
                    : isListening
                    ? 'Tap to finish speaking & process'
                    : 'Tap to start speaking'
                }
              >
                {isListening ? (
                  <MicOff className="w-12 h-12" />
                ) : voiceState === 'SPEAKING' ? (
                  <div className="flex flex-col items-center justify-center">
                    <Volume2 className="w-10 h-10 animate-bounce" />
                    <span className="text-[10px] font-black uppercase tracking-wider mt-0.5">Stop</span>
                  </div>
                ) : isProcessing ? (
                  <Loader2 className="w-12 h-12 animate-spin" />
                ) : (
                  <Mic className="w-12 h-12" />
                )}
              </button>
            </div>

            {/* Status Pill */}
            <div className="mt-4">
              <span className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold uppercase tracking-wide border shadow-2xs ${
                voiceState === 'LISTENING' || voiceState === 'TRANSCRIBING'
                  ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                  : voiceState === 'PROCESSING_INPUT' || voiceState === 'UNDERSTANDING' || voiceState === 'THINKING' || voiceState === 'TOOL_EXECUTION' || voiceState === 'EXECUTING'
                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                  : voiceState === 'SPEAKING'
                  ? 'bg-teal-100 text-teal-950 border-teal-300 shadow-teal-500/10'
                  : voiceState === 'REQUESTING_PERMISSION' || voiceState === 'CONNECTING'
                  ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                  : voiceState === 'ERROR'
                  ? 'bg-red-100 text-red-900 border-red-300'
                  : 'bg-white text-stone-700 border-stone-300'
              }`}>
                {voiceState === 'SPEAKING' ? (
                  <AudioLines className="w-4 h-4 text-teal-700 animate-pulse" />
                ) : (
                  <span className="w-2.5 h-2.5 rounded-full bg-current animate-pulse" />
                )}
                {voiceState === 'REQUESTING_PERMISSION' ? 'Requesting Microphone...' :
                 voiceState === 'CONNECTING' ? 'Connecting Audio Stream...' :
                 voiceState === 'LISTENING' ? 'Listening to your voice...' :
                 voiceState === 'TRANSCRIBING' ? 'Transcribing words...' :
                 voiceState === 'PROCESSING_INPUT' ? 'Finalizing speech input...' :
                 voiceState === 'UNDERSTANDING' || voiceState === 'THINKING' ? 'AI Understanding Intent...' :
                 voiceState === 'TOOL_EXECUTION' || voiceState === 'EXECUTING' ? 'Executing Database Actions...' :
                 voiceState === 'SPEAKING' ? 'AI is speaking response...' :
                 voiceState === 'ERROR' ? 'Microphone Alert' : 'Tap Big Mic to Speak'}
              </span>
            </div>

            {/* Visual Live Audio Equalizer Display */}
            {voiceState === 'SPEAKING' && (
              <div className="w-full max-w-sm mt-3.5 px-4 py-3 bg-gradient-to-r from-teal-50 via-emerald-50 to-teal-50 rounded-2xl border-2 border-teal-300 shadow-sm flex flex-col items-center gap-2 animate-in fade-in zoom-in-95">
                <div className="flex items-center justify-between w-full text-xs font-black text-teal-900">
                  <span className="flex items-center gap-1.5">
                    <AudioLines className="w-4 h-4 text-teal-700 animate-pulse" />
                    <span>AUDIO OUTPUT WAVEFORM</span>
                  </span>
                  <span className="text-[11px] font-bold text-teal-700 bg-teal-100/90 px-2 py-0.5 rounded-full">
                    {language === 'hi' ? 'हिन्दी आवाज़' : 'English Voice'}
                  </span>
                </div>

                <div className="flex items-end justify-center gap-1 h-9 py-1 px-3 w-full">
                  <span className="w-1.5 bg-teal-500 rounded-full h-full animate-sound-wave-1" />
                  <span className="w-1.5 bg-teal-600 rounded-full h-full animate-sound-wave-2" />
                  <span className="w-1.5 bg-emerald-500 rounded-full h-full animate-sound-wave-3" />
                  <span className="w-1.5 bg-teal-500 rounded-full h-full animate-sound-wave-4" />
                  <span className="w-1.5 bg-teal-700 rounded-full h-full animate-sound-wave-5" />
                  <span className="w-1.5 bg-emerald-600 rounded-full h-full animate-sound-wave-6" />
                  <span className="w-1.5 bg-teal-600 rounded-full h-full animate-sound-wave-7" />
                  <span className="w-1.5 bg-emerald-500 rounded-full h-full animate-sound-wave-3" />
                  <span className="w-1.5 bg-teal-700 rounded-full h-full animate-sound-wave-5" />
                  <span className="w-1.5 bg-teal-500 rounded-full h-full animate-sound-wave-4" />
                  <span className="w-1.5 bg-emerald-600 rounded-full h-full animate-sound-wave-6" />
                  <span className="w-1.5 bg-teal-600 rounded-full h-full animate-sound-wave-2" />
                  <span className="w-1.5 bg-teal-500 rounded-full h-full animate-sound-wave-1" />
                </div>
              </div>
            )}

            {/* Done Speaking Action Button */}
            {isListening && (
              <button
                onClick={stopMicAndProcess}
                className="mt-3 px-6 py-2.5 bg-[#2D5A43] hover:bg-[#234634] text-white text-xs sm:text-sm font-black rounded-2xl shadow-md flex items-center gap-2 transition-all cursor-pointer active:scale-95"
              >
                <span>Done Speaking • Process Now</span>
                <Send className="w-4 h-4" />
              </button>
            )}

            {/* Volume Slider & Mute Toggle Bar */}
            <div className="w-full max-w-md mx-auto mt-4 px-4 py-2.5 bg-stone-100/90 rounded-2xl border border-stone-200/90 flex items-center justify-between gap-3 shadow-2xs">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  toggleSpeechMute();
                }}
                className={`p-2 rounded-xl flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer ${
                  isSpeechMuted
                    ? 'bg-red-100 text-red-700 hover:bg-red-200'
                    : 'bg-white text-stone-700 hover:bg-emerald-50 hover:text-[#2D5A43] border border-stone-200'
                }`}
                title={isSpeechMuted ? 'Unmute Voice Synthesis' : 'Mute Voice Synthesis'}
              >
                {isSpeechMuted ? (
                  <>
                    <VolumeX className="w-4 h-4 text-red-600" />
                    <span>Muted</span>
                  </>
                ) : (
                  <>
                    {speechVolume > 0.5 ? (
                      <Volume2 className="w-4 h-4 text-[#2D5A43]" />
                    ) : (
                      <Volume1 className="w-4 h-4 text-[#2D5A43]" />
                    )}
                    <span>Voice ON</span>
                  </>
                )}
              </button>

              <div className="flex-1 flex items-center gap-2">
                <input
                  id="voice-synthesis-volume-slider"
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isSpeechMuted ? 0 : speechVolume}
                  onChange={(e) => {
                    const newVol = parseFloat(e.target.value);
                    if (isSpeechMuted && newVol > 0) {
                      setIsSpeechMuted(false);
                    }
                    setSpeechVolume(newVol);
                  }}
                  className="w-full h-1.5 bg-stone-300 rounded-lg appearance-none cursor-pointer accent-[#2D5A43]"
                  title={`Voice Output Volume: ${Math.round((isSpeechMuted ? 0 : speechVolume) * 100)}%`}
                />
                <span className="text-[11px] font-bold text-stone-600 w-9 text-right tabular-nums">
                  {isSpeechMuted ? '0%' : `${Math.round(speechVolume * 100)}%`}
                </span>
              </div>

              {voiceState === 'SPEAKING' && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    voiceEngine.stopSpeaking();
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black flex items-center gap-1 shadow-xs transition-all cursor-pointer"
                  title="Stop audio playback now"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              )}
            </div>
          </div>

          {/* Direct Text Fallback Form */}
          <form 
            onSubmit={handleTextSubmit}
            className="flex items-center bg-white rounded-2xl border-2 border-stone-300 focus-within:border-[#2D5A43] focus-within:ring-4 focus-within:ring-[#2D5A43]/15 shadow-2xs transition-all overflow-hidden"
          >
            <input
              ref={inputRef}
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={language === 'hi' ? 'यहाँ लिखें: जैसे "स्क्रूड्राइवर किचन में रख दो" या "चाबी कहाँ है?"' : 'Or type natural command: e.g. "Move screwdriver to kitchen cabinet"'}
              className="w-full py-3.5 pl-4 pr-2 text-sm sm:text-base font-semibold text-black placeholder:text-stone-400 bg-white outline-none"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || isProcessing}
              className={`p-3.5 m-1 rounded-xl font-bold flex items-center justify-center transition-all ${
                inputText.trim() && !isProcessing
                  ? 'bg-[#2D5A43] hover:bg-[#234634] text-white cursor-pointer shadow-xs active:scale-95'
                  : 'bg-stone-100 text-stone-400 cursor-not-allowed'
              }`}
              title="Send command"
            >
              <Send className="w-5 h-5" />
            </button>
          </form>

          {/* Interactive Fallback & 'Try Again' Prompt Banner */}
          {fallbackPrompt && !isListening && !isProcessing && (
            <div 
              id="voice-fallback-card"
              className={`rounded-2xl p-4 sm:p-5 border-2 shadow-md space-y-4 animate-in fade-in zoom-in-95 transition-all ${
                fallbackPrompt.type === 'TOO_QUIET'
                  ? 'bg-gradient-to-r from-amber-50 via-orange-50/70 to-amber-50 border-amber-300'
                  : 'bg-gradient-to-r from-rose-50 via-amber-50/60 to-rose-50 border-rose-300'
              }`}
            >
              {/* Header & Badges */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shadow-xs shrink-0 mt-0.5 ${
                    fallbackPrompt.type === 'TOO_QUIET' ? 'bg-amber-600' : 'bg-rose-600'
                  }`}>
                    {fallbackPrompt.type === 'TOO_QUIET' ? (
                      <Volume1 className="w-5 h-5" />
                    ) : (
                      <AlertCircle className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm sm:text-base font-black text-stone-900">
                        {fallbackPrompt.title}
                      </h3>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        fallbackPrompt.type === 'TOO_QUIET'
                          ? 'bg-amber-200/90 text-amber-900 border border-amber-400'
                          : 'bg-rose-200/90 text-rose-900 border border-rose-400'
                      }`}>
                        {fallbackPrompt.type === 'TOO_QUIET'
                          ? (language === 'hi' ? 'धीमी आवाज़' : 'Low Speech')
                          : (language === 'hi' ? 'अस्पष्ट निर्देश' : 'Unclear Request')}
                      </span>
                    </div>
                    <p className="text-xs text-stone-700 font-semibold mt-1 leading-relaxed">
                      {fallbackPrompt.message}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => clearFallbackPrompt(true)}
                  className="p-1 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 transition-colors cursor-pointer"
                  title="Dismiss prompt"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Auto-restart Listening Countdown Progress Pill (if countdown active) */}
              {retryCountdown !== null && (
                <div className="flex items-center justify-between bg-white/90 px-3.5 py-2.5 rounded-xl border border-amber-300/80 shadow-2xs">
                  <div className="flex items-center gap-2.5">
                    <span className="relative flex h-3 w-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
                    </span>
                    <span className="text-xs font-black text-emerald-950">
                      {language === 'hi'
                        ? `माइक्रोफ़ोन ${retryCountdown} सेकंड में स्वतः चालू होगा...`
                        : `Auto-restarting microphone in ${retryCountdown}s...`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={cancelAutoRetry}
                    className="px-2.5 py-1 text-xs font-bold text-stone-700 hover:text-stone-900 bg-stone-100 hover:bg-stone-200 rounded-lg border border-stone-300 transition-colors cursor-pointer"
                  >
                    {language === 'hi' ? 'रोकें' : 'Pause'}
                  </button>
                </div>
              )}

              {/* Action Buttons: Try Again (Speak) + Type Instead + Voice Replay */}
              <div className="flex items-center gap-2 sm:gap-3 flex-wrap pt-1">
                <button
                  type="button"
                  onClick={startMic}
                  className="flex-1 min-w-[140px] py-2.5 px-4 rounded-xl font-black text-xs sm:text-sm bg-[#2D5A43] hover:bg-[#234634] text-white flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer active:scale-95"
                >
                  <Mic className="w-4 h-4 animate-pulse" />
                  <span>{language === 'hi' ? 'दोबारा बोलें (Speak Again)' : 'Try Again Now'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    cancelAutoRetry();
                    if (fallbackPrompt.rawInput) {
                      setInputText(fallbackPrompt.rawInput);
                    }
                    inputRef.current?.focus();
                  }}
                  className="py-2.5 px-3.5 rounded-xl font-bold text-xs sm:text-sm bg-white hover:bg-stone-50 text-stone-800 border-2 border-stone-300 flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                >
                  <Send className="w-3.5 h-3.5 text-stone-500" />
                  <span>{language === 'hi' ? 'टाइप करें' : 'Type Instead'}</span>
                </button>

                {fallbackPrompt.audiblePrompt && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      voiceEngine.speak(fallbackPrompt.audiblePrompt, true);
                    }}
                    className="p-2.5 rounded-xl text-stone-700 bg-white hover:bg-stone-100 border border-stone-300 transition-all cursor-pointer shadow-2xs"
                    title="Replay audible prompt"
                  >
                    <Volume2 className="w-4 h-4 text-[#2D5A43]" />
                  </button>
                )}
              </div>

              {/* Suggested Quick Fallback Chips & Auto-Retry Toggle */}
              <div className="pt-2 border-t border-amber-200/80 flex items-center justify-between flex-wrap gap-2 text-xs">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-bold text-stone-600 text-[11px]">
                    {language === 'hi' ? 'या यह कहें:' : 'Suggested phrases:'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleQuickCommand(language === 'hi' ? 'स्क्रूड्राइवर कहाँ है?' : 'Where is screwdriver?')}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-100/60 text-stone-800 border border-amber-300 text-[11px] font-semibold transition-colors cursor-pointer shadow-2xs"
                  >
                    "{language === 'hi' ? 'स्क्रूड्राइवर कहाँ है?' : 'Where is screwdriver?'}"
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickCommand(language === 'hi' ? 'चाबी बेडरूम में रख दो' : 'Move keys to bedroom')}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-100/60 text-stone-800 border border-amber-300 text-[11px] font-semibold transition-colors cursor-pointer shadow-2xs"
                  >
                    "{language === 'hi' ? 'चाबी बेडरूम में रख दो' : 'Move keys to bedroom'}"
                  </button>
                </div>

                {/* Auto-retry listening toggle switch */}
                <label className="inline-flex items-center gap-1.5 cursor-pointer ml-auto select-none">
                  <input
                    type="checkbox"
                    checked={autoRetryEnabled}
                    onChange={toggleAutoRetrySetting}
                    className="sr-only peer"
                  />
                  <div className="w-7 h-4 bg-stone-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-[#2D5A43] relative" />
                  <span className="text-[11px] font-bold text-stone-600">
                    {language === 'hi' ? 'स्वतः पुनःप्रयास (Auto-Retry)' : 'Auto-Retry on Silence'}
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* Real-time Voice Process Lifecycle Pipeline */}
          <VoiceProcessPipeline 
            processState={commandProcess}
            currentSpeechTranscript={transcript || interimText}
            isListening={isListening}
            onConfirmPending={confirmPendingAction}
            onCancelPending={cancelPendingAction}
            onRetry={startMic}
          />

          {/* 1. INTERACTIVE ITEM MOVEMENT CONFIRMATION CARD */}
          {executedMovement && (
            <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 rounded-2xl p-4 sm:p-5 border-2 border-emerald-300 shadow-md space-y-3.5 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-[#2D5A43] text-white flex items-center justify-center shadow-xs">
                    <MoveRight className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-emerald-950 uppercase tracking-wider">
                      {executedMovement.isRestore 
                        ? (language === 'hi' ? 'आइटम मूल स्थान पर बहाल' : 'Item Restored to Permanent Home')
                        : executedMovement.isTemporary 
                        ? (language === 'hi' ? 'अस्थायी स्थान बदलाव' : 'Temporary Relocation')
                        : (language === 'hi' ? 'आइटम का स्थान बदला गया' : 'Item Relocated Successfully')}
                    </h3>
                    <p className="text-xs text-emerald-800 font-semibold">
                      {executedMovement.itemName}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-black border ${
                    executedMovement.isTemporary
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-emerald-100 text-emerald-950 border-emerald-300'
                  }`}>
                    {executedMovement.isTemporary ? 'Temporary Shift' : 'Permanent Placement'}
                  </span>
                </div>
              </div>

              {/* Source -> Destination Visual Path */}
              <div className="flex items-center gap-3 p-3 bg-white/90 rounded-xl border border-emerald-200">
                <div className="flex-1 min-w-0">
                  <span className="text-[10px] font-black uppercase tracking-wider text-stone-500 block">
                    Item
                  </span>
                  <div className="flex items-center gap-1.5 font-bold text-stone-900 text-sm truncate">
                    <Package className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>{executedMovement.itemName}</span>
                  </div>
                </div>

                <ArrowRight className="w-5 h-5 text-emerald-600 shrink-0" />

                <div className="flex-1 min-w-0">
                  <span className="text-[10px] font-black uppercase tracking-wider text-stone-500 block">
                    Destination Location
                  </span>
                  <div className="flex items-center gap-1.5 font-black text-[#2D5A43] text-sm truncate">
                    <MapPin className="w-4 h-4 text-[#2D5A43] shrink-0" />
                    <span>
                      {executedMovement.targetRoomName}
                      {executedMovement.targetLocationHierarchy.length > 0 && ` > ${executedMovement.targetLocationHierarchy.join(' > ')}`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons: View in Room, View Item, Undo */}
              <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
                <div className="flex items-center gap-2">
                  {executedMovement.roomId && (
                    <button
                      type="button"
                      onClick={() => handleNavigateToRoom(executedMovement.roomId!)}
                      className="px-3 py-1.5 bg-[#2D5A43] hover:bg-[#234634] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
                      title="View room in app"
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      <span>View in {executedMovement.targetRoomName}</span>
                    </button>
                  )}

                  {executedMovement.item?.id && (
                    <button
                      type="button"
                      onClick={() => handleNavigateToItem(executedMovement.item!.id, executedMovement.itemName)}
                      className="px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-900 border border-emerald-300 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer"
                      title="Open search view for this item"
                    >
                      <Eye className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Item Details</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleUndoMove}
                  disabled={isUndoing}
                  className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold rounded-xl flex items-center gap-1.5 border border-stone-300 transition-all cursor-pointer"
                  title="Revert previous action"
                >
                  <Undo2 className="w-3.5 h-3.5 text-stone-700" />
                  <span>{isUndoing ? 'Undoing...' : 'Undo Move'}</span>
                </button>
              </div>
            </div>
          )}

          {/* 2. INTERACTIVE INVENTORY QUERY RESULTS CARD */}
          {executedInventoryQuery && (
            <div className="bg-white rounded-2xl p-4 sm:p-5 border-2 border-indigo-200 shadow-md space-y-3.5 animate-in fade-in">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                    <Search className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-indigo-950 uppercase tracking-wider">
                      {executedInventoryQuery.type === 'ROOM_INVENTORY'
                        ? `${executedInventoryQuery.roomName} Inventory`
                        : executedInventoryQuery.type === 'ITEM_SEARCH'
                        ? `Found "${executedInventoryQuery.query || 'Items'}"`
                        : 'Home Inventory Overview'}
                    </h3>
                    <p className="text-xs text-indigo-700 font-medium">
                      {executedInventoryQuery.type === 'ROOM_INVENTORY'
                        ? `${executedInventoryQuery.items.length} items recorded in room`
                        : executedInventoryQuery.type === 'ITEM_SEARCH'
                        ? `${executedInventoryQuery.items.length} matching location(s) identified`
                        : 'Current household storage status'}
                    </p>
                  </div>
                </div>

                {executedInventoryQuery.type === 'ROOM_INVENTORY' && executedInventoryQuery.room && (
                  <button
                    type="button"
                    onClick={() => handleNavigateToRoom(executedInventoryQuery.room!.id)}
                    className="px-3 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>Open Room View</span>
                  </button>
                )}
              </div>

              {/* Items List */}
              {executedInventoryQuery.items && executedInventoryQuery.items.length > 0 && (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {executedInventoryQuery.items.map((item, idx) => {
                    const roomName = database?.rooms.find(r => r.id === item.roomId)?.name || 'Home';
                    const pathStr = item.locationPath && item.locationPath.length > 0 ? item.locationPath.join(' > ') : roomName;

                    return (
                      <div 
                        key={item.id || idx}
                        className="flex items-center justify-between p-2.5 rounded-xl border border-stone-200 hover:border-indigo-300 bg-stone-50/70 hover:bg-indigo-50/40 transition-all gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-white border border-stone-200 flex items-center justify-center text-stone-700 shrink-0 shadow-2xs">
                            <Package className="w-3.5 h-3.5 text-indigo-700" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-black text-stone-900 truncate">
                                {item.name}
                              </span>
                              {item.quantity && item.quantity > 1 && (
                                <span className="px-1.5 py-0.2 bg-stone-200 text-stone-800 rounded-md text-[10px] font-bold">
                                  x{item.quantity}
                                </span>
                              )}
                              {item.isTemporary && (
                                <span className="px-1.5 py-0.2 bg-amber-100 text-amber-900 border border-amber-300 rounded-md text-[10px] font-bold">
                                  Temp
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 text-[11px] text-stone-500 truncate">
                              <MapPin className="w-3 h-3 text-[#2D5A43] shrink-0" />
                              <span>{pathStr}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic('tap');
                              setInputText(`Move ${item.name} to `);
                              inputRef.current?.focus();
                            }}
                            className="px-2 py-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-all cursor-pointer"
                            title="Move this item"
                          >
                            Move
                          </button>
                          <button
                            type="button"
                            onClick={() => handleNavigateToItem(item.id, item.name)}
                            className="p-1 text-stone-500 hover:text-stone-900 hover:bg-stone-200 rounded-lg transition-all cursor-pointer"
                            title="View details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 3. AI INTERPRETED ANSWER CARD */}
          {lastResponse && !isProcessing && !commandProcess && (
            <div className={`bg-white rounded-2xl p-5 border-2 transition-all space-y-3.5 animate-in fade-in ${
              voiceState === 'SPEAKING' 
                ? 'border-teal-400 shadow-md ring-4 ring-teal-100' 
                : 'border-[#2D5A43]/30 shadow-md'
            }`}>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <div className={`w-7 h-7 rounded-xl text-white flex items-center justify-center shadow-xs transition-colors ${
                    voiceState === 'SPEAKING' ? 'bg-teal-600' : 'bg-[#2D5A43]'
                  }`}>
                    {voiceState === 'SPEAKING' ? (
                      <AudioLines className="w-4 h-4 text-teal-100 animate-pulse" />
                    ) : (
                      <Sparkles className="w-4 h-4 text-emerald-300" />
                    )}
                  </div>
                  <span className="text-xs sm:text-sm font-black text-[#2D5A43] uppercase tracking-wider">
                    AI Memory Answer
                  </span>

                  {voiceState === 'SPEAKING' && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-teal-100 text-teal-950 border border-teal-300 shadow-2xs">
                      <span className="flex items-end gap-0.5 h-3">
                        <span className="w-1 bg-teal-600 rounded-full h-full animate-sound-wave-1" />
                        <span className="w-1 bg-teal-700 rounded-full h-full animate-sound-wave-3" />
                        <span className="w-1 bg-teal-600 rounded-full h-full animate-sound-wave-5" />
                      </span>
                      <span>Speaking</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {voiceState === 'SPEAKING' ? (
                    <button
                      onClick={() => {
                        triggerHaptic('tap');
                        voiceEngine.stopSpeaking();
                        setVoiceState('IDLE');
                      }}
                      className="px-3 py-1.5 text-white bg-red-600 hover:bg-red-700 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                      title="Stop speech playback"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop Audio</span>
                    </button>
                  ) : (lastResponse.spokenText || lastResponse.message) ? (
                    <button
                      onClick={() => {
                        triggerHaptic('tap');
                        const text = lastResponse.spokenText || lastResponse.message;
                        if (text) {
                          voiceEngine.speak(cleanDisplayMessage(text), true);
                        }
                      }}
                      className="px-3 py-1.5 text-stone-700 hover:text-stone-900 rounded-xl hover:bg-stone-100 text-xs font-bold flex items-center gap-1.5 border border-stone-200 transition-all shadow-2xs cursor-pointer"
                      title="Play voice response again"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-[#2D5A43]" />
                      <span>Listen Again</span>
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="text-base sm:text-lg font-bold text-[#22211E] whitespace-pre-wrap leading-relaxed bg-emerald-50/40 p-4 rounded-xl border border-emerald-100 pl-4 border-l-4 border-l-[#2D5A43]">
                {cleanDisplayMessage(lastResponse.message)}
              </div>

              {lastResponse.executedTools && lastResponse.executedTools.length > 0 && (
                <div className="pt-2 border-t border-stone-100">
                  <span className="text-xs font-black text-stone-500 block mb-1.5 uppercase tracking-wider">
                    Verified Database Actions:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {lastResponse.executedTools.map((tool, idx) => (
                      <span 
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-extrabold bg-emerald-100 text-emerald-950 border border-emerald-300"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                        <span>{tool.name.replace(/_/g, ' ')}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Duplicate Item Disambiguation & Quick Rename Suggestions */}
              {lastResponse.executedTools?.some(t => t.name === 'search_and_find_item' && t.result?.hasMultipleSameName && t.result?.renameSuggestions?.length > 0) && (
                <div className="pt-3 border-t border-stone-200/80 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-700 shrink-0" />
                    <span className="text-xs font-black text-amber-950 uppercase tracking-wider">
                      {language === 'hi' || language === 'hinglish' ? 'नाम बदलने के त्वरित सुझाव (Quick Rename):' : 'Suggested Name Updates:'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {lastResponse.executedTools
                      .find(t => t.name === 'search_and_find_item')
                      ?.result?.renameSuggestions?.map((sug: any, idx: number) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            triggerHaptic('tap');
                            const cmd = language === 'hi' || language === 'hinglish'
                              ? `${sug.room} वाली ${sug.currentName} का नाम ${sug.suggestedName} कर दो`
                              : `Rename ${sug.room} ${sug.currentName} to ${sug.suggestedName}`;
                            handleQuickCommand(cmd);
                          }}
                          className="flex items-center justify-between p-3 bg-amber-50 hover:bg-amber-100/80 border-2 border-amber-300 rounded-xl transition-all text-left cursor-pointer shadow-2xs group"
                        >
                          <div className="min-w-0 pr-2">
                            <span className="text-xs font-black text-stone-900 block truncate group-hover:text-amber-950">
                              Rename in {sug.room} → "{sug.suggestedName}"
                            </span>
                            <span className="text-[11px] text-stone-600 truncate block mt-0.5">
                              Location: {sug.location}
                            </span>
                          </div>
                          <ArrowRight className="w-4 h-4 text-amber-700 shrink-0 group-hover:translate-x-1 transition-transform" />
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4. VERBOSE MODE ACTION CONFIRMATION CARD */}
          {pendingConfirmation && (
            <div className="bg-amber-50/90 rounded-2xl p-5 border-2 border-amber-300 shadow-md space-y-4 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-600 text-white flex items-center justify-center shadow-xs">
                    <CheckCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-amber-950 uppercase tracking-wider">
                      Confirmation Required (Verbose Mode)
                    </h3>
                    <p className="text-xs text-amber-800 font-medium">
                      Please confirm identified details before database update
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-amber-200 text-amber-950 text-xs font-black border border-amber-400">
                  Pending Approval
                </span>
              </div>

              {/* Identified Item and Location Badges */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-white/90 p-3.5 rounded-xl border border-amber-200">
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">
                    Identified Item
                  </span>
                  <span className="text-sm font-black text-stone-900 bg-amber-100/70 px-2.5 py-1 rounded-lg inline-block border border-amber-200">
                    {pendingConfirmation.itemName || 'Item'}
                  </span>
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">
                    Target Location
                  </span>
                  <span className="text-sm font-black text-[#2D5A43] bg-emerald-100/80 px-2.5 py-1 rounded-lg inline-block border border-emerald-300">
                    {pendingConfirmation.locationName || 'Home'}
                  </span>
                </div>
              </div>

              <p className="text-xs sm:text-sm font-bold text-amber-950 bg-amber-100/50 p-2.5 rounded-lg border border-amber-200">
                {pendingConfirmation.summary || 'Would you like to execute this action?'}
              </p>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    triggerHaptic('tap');
                    await confirmPendingAction();
                  }}
                  disabled={isProcessing}
                  className="flex-1 py-3 px-4 bg-[#2D5A43] hover:bg-[#234634] text-white rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer active:scale-95"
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
                  disabled={isProcessing}
                  className="py-3 px-4 bg-stone-200 hover:bg-stone-300 text-stone-800 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Ban className="w-4 h-4 text-stone-600" />
                  <span>Cancel</span>
                </button>
              </div>

              <div className="text-center text-[11px] font-bold text-amber-800 flex items-center justify-center gap-1.5">
                <Mic className="w-3.5 h-3.5 text-amber-700 animate-pulse" />
                <span>Or simply speak: <em>"Yes / Confirm / Haan"</em> or <em>"No / Cancel"</em></span>
              </div>
            </div>
          )}

          {/* Error Banner */}
          {errorMessage && (
            <div className="bg-red-50 border-2 border-red-200 rounded-2xl p-4 text-xs sm:text-sm text-red-900 flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
              <div className="flex-1">
                <p className="font-bold">{errorMessage}</p>
                <p className="text-red-700 text-xs mt-1">Please try speaking again or click one of the suggested commands below.</p>
              </div>
            </div>
          )}

          {/* Security Notice */}
          {lastResponse?.requiresSecurityUnlock && (
            <div className="bg-amber-50 border-2 border-amber-200 rounded-2xl p-4 text-xs sm:text-sm text-amber-950 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
                <div>
                  <p className="font-black">Secure Area Authorization Required</p>
                  <p className="text-xs mt-0.5">This action or item (Gold/Silver/Jewellery/Documents) is protected.</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsVoiceModalOpen(false);
                  setActiveTab('secure');
                }}
                className="px-4 py-2 bg-amber-600 text-white rounded-xl font-black text-xs hover:bg-amber-700 transition-all shrink-0 cursor-pointer shadow-xs"
              >
                Unlock Vault
              </button>
            </div>
          )}

          {/* Dynamic Natural Language Shortcuts (Move & Query Prompts) */}
          <div className="space-y-2.5 pt-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-black text-stone-700 flex items-center gap-1.5">
                <HelpCircle className="w-4 h-4 text-[#2D5A43]" />
                <span>
                  {language === 'hi' 
                    ? 'त्वरित वॉयस कमांड सुझाव:' 
                    : 'Smart Voice Command Shortcuts:'}
                </span>
              </span>

              {/* Category Filter Pills */}
              <div className="flex items-center gap-1 bg-stone-100 p-0.5 rounded-lg border border-stone-200 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setActiveSuggestionCategory('ALL')}
                  className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                    activeSuggestionCategory === 'ALL'
                      ? 'bg-white text-stone-900 shadow-2xs font-black'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSuggestionCategory('MOVE')}
                  className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                    activeSuggestionCategory === 'MOVE'
                      ? 'bg-[#2D5A43] text-white shadow-2xs font-black'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  Move
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSuggestionCategory('QUERY')}
                  className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                    activeSuggestionCategory === 'QUERY'
                      ? 'bg-indigo-600 text-white shadow-2xs font-black'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  Query
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {filteredSuggestions.map((ex, i) => (
                <button
                  key={i}
                  onClick={() => handleQuickCommand(ex.cmd)}
                  disabled={isProcessing}
                  className="text-left p-3 rounded-xl border-2 border-stone-200 bg-white hover:bg-emerald-50 hover:border-[#2D5A43] transition-all text-xs group cursor-pointer active:scale-98 shadow-2xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className={`text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded ${
                        ex.category === 'MOVE' 
                          ? 'bg-emerald-100 text-emerald-900' 
                          : 'bg-indigo-100 text-indigo-900'
                      }`}>
                        {ex.type}
                      </span>
                    </div>
                    <p className="font-bold text-[#22211E] group-hover:text-[#2D5A43] transition-colors line-clamp-2">
                      "{ex.cmd}"
                    </p>
                  </div>
                  <p className="text-[11px] text-stone-500 mt-1">{ex.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Conversation Turns History Accordion */}
          {history.length > 0 && (
            <div className="border-t border-stone-200 pt-3">
              <button
                type="button"
                onClick={() => setShowHistory(!showHistory)}
                className="w-full flex items-center justify-between p-2 rounded-xl text-xs font-bold text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <History className="w-4 h-4 text-stone-500" />
                  <span>Session History ({history.length} commands)</span>
                </span>
                {showHistory ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {showHistory && (
                <div className="mt-2 space-y-2 max-h-48 overflow-y-auto pr-1">
                  {history.map((turn) => (
                    <div key={turn.id} className="p-3 bg-stone-50 rounded-xl border border-stone-200 text-xs space-y-1">
                      <div className="flex items-center justify-between font-bold text-stone-700">
                        <span className="text-stone-900">"{turn.query}"</span>
                        <span className="text-[10px] text-stone-400">{turn.timestamp}</span>
                      </div>
                      <p className="text-stone-600 line-clamp-2">
                        {turn.response.message}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-[#E8E6DF] bg-white/80 flex items-center justify-between text-xs text-[#737168]">
          <span className="font-semibold hidden sm:inline">
            English (en-GB) & Hindi (hi-IN) voice commands supported
          </span>
          <button
            onClick={() => {
              triggerHaptic('tap');
              setIsVoiceModalOpen(false);
            }}
            className="px-5 py-2 rounded-xl bg-stone-200 hover:bg-stone-300 text-stone-800 font-extrabold transition-all cursor-pointer ml-auto"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};
