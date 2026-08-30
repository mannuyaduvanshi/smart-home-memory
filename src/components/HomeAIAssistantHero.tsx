/**
 * Smart Home Memory - Voice Assistant & Search Console
 * Replaces old complex hero section with a clean, focused, tactile voice & search interface:
 * - Dedicated Record / Mic Button with live volume visualizer and pulsing rings
 * - Real-time live speech interpretation and typing into the text box
 * - Prominent Search / Submit button below to execute and process query
 * - Instant result generation card with natural spoken audio feedback and room jump actions
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Mic, 
  MicOff, 
  Search, 
  Volume2, 
  Volume1,
  VolumeX, 
  RotateCcw, 
  CheckCircle2, 
  AlertCircle, 
  Sparkles,
  Loader2, 
  ArrowRight,
  X,
  Radio,
  Clock,
  Layers,
  MapPin,
  Send,
  Languages,
  Globe,
  HelpCircle
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { voiceEngine } from '../services/voice';
import { VoiceState, AssistantResponse, LanguageMode } from '../types';
import { cleanDisplayMessage, cleanDisplayQuery } from '../utils/textSanitizer';
import { VoiceProcessPipeline } from './VoiceProcessPipeline';

export const HomeAIAssistantHero: React.FC = () => {
  const { 
    language,
    setLanguage,
    executeCommand, 
    executeAudioCommand,
    voiceResponsesEnabled, 
    setVoiceResponsesEnabled,
    speechVolume,
    setSpeechVolume,
    isSpeechMuted,
    setIsSpeechMuted,
    toggleSpeechMute,
    setActiveTab,
    setSelectedRoomId,
    triggerHaptic,
    recentCommandLogs,
    commandProcess,
    startListeningProcess,
    updateListeningTranscript,
    pendingConfirmation,
    confirmPendingAction,
    cancelPendingAction,
    openVoiceHelp
  } = useHome();

  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [voiceState, setVoiceState] = useState<VoiceState>('IDLE');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [volume, setVolume] = useState(0);
  const [silenceCountdownMs, setSilenceCountdownMs] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [latestResponse, setLatestResponse] = useState<AssistantResponse | null>(() => {
    if (recentCommandLogs && recentCommandLogs.length > 0) {
      return recentCommandLogs[0].response;
    }
    return null;
  });
  const [lastExecutedQuery, setLastExecutedQuery] = useState<string>(() => {
    if (recentCommandLogs && recentCommandLogs.length > 0) {
      return recentCommandLogs[0].query;
    }
    return '';
  });

  const inputRef = useRef<HTMLInputElement>(null);

  const activeTurnReqIdRef = useRef<string | null>(null);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (isListening) {
        voiceEngine.stopAndDiscardSession();
        voiceEngine.stopSpeaking();
      }
    };
  }, [isListening]);

  // Start voice listening
  const handleToggleListening = async () => {
    triggerHaptic('tap');
    if (isListening) {
      // User tapped to stop recording and submit immediately
      await handleStopAndSubmit();
    } else {
      await handleStartListening();
    }
  };

  const handleStartListening = async () => {
    setErrorMessage(null);
    setInterimTranscript('');
    setFinalTranscript('');
    setSilenceCountdownMs(0);
    voiceEngine.stopSpeaking();
    startListeningProcess();

    voiceEngine.onStateChange = (state) => {
      setVoiceState(state);
    };

    voiceEngine.onTranscript = (finalTxt, interim) => {
      setFinalTranscript(finalTxt);
      setInterimTranscript(interim);
      updateListeningTranscript(finalTxt, interim);
      const combined = (finalTxt + (interim ? ' ' + interim : '')).trim();
      if (combined) {
        setInputText(combined);
      }
    };

    voiceEngine.onVolumeChange = (vol) => {
      setVolume(vol);
    };

    voiceEngine.onSilenceCountdown = (remainingMs) => {
      setSilenceCountdownMs(remainingMs);
    };

    voiceEngine.onInactivityTimeout = (msg) => {
      setIsListening(false);
      setSilenceCountdownMs(0);
      setErrorMessage(msg);
      setVoiceState('IDLE');
    };

    // Auto-respond as soon as user finishes speaking
    voiceEngine.onSpeechComplete = async (turn) => {
      setIsListening(false);
      setSilenceCountdownMs(0);
      const query = turn.transcript.trim();
      if (query) {
        setInputText(query);
        await handleExecuteSearch(query, 'VOICE', turn.requestId);
      } else if (turn.audioBlob && turn.audioBlob.size > 1000) {
        await handleExecuteAudioTurn(turn.audioBlob, turn.mimeType || 'audio/webm', turn.requestId);
      }
    };

    voiceEngine.onError = (err) => {
      setErrorMessage(err);
      setIsListening(false);
      setSilenceCountdownMs(0);
    };

    try {
      setIsListening(true);
      await voiceEngine.startListening();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not access microphone.');
      setIsListening(false);
    }
  };

  const handleStopAndSubmit = async () => {
    setIsListening(false);
    setSilenceCountdownMs(0);
    // Safely finalize all speech chunks without losing the last words
    const turn = voiceEngine.finishCurrentTurn('MANUAL_STOP');
    if (!turn) return;

    if (turn.transcript && turn.transcript.trim()) {
      setInputText(turn.transcript.trim());
      await handleExecuteSearch(turn.transcript.trim(), 'VOICE', turn.requestId);
    } else if (turn.audioBlob && turn.audioBlob.size > 2000) {
      await handleExecuteAudioTurn(turn.audioBlob, turn.mimeType || 'audio/webm', turn.requestId);
    } else {
      const fallbackSpeechQuery = (finalTranscript || interimTranscript || inputText).trim();
      if (fallbackSpeechQuery) {
        setInputText(fallbackSpeechQuery);
        await handleExecuteSearch(fallbackSpeechQuery, 'VOICE');
      }
    }
  };

  const handleExecuteAudioTurn = async (audioBlob: Blob, mimeType: string, requestId?: string) => {
    if (isProcessing) return;
    if (requestId && activeTurnReqIdRef.current === requestId) return;
    if (requestId) activeTurnReqIdRef.current = requestId;

    triggerHaptic('tap');
    if (isListening) {
      setIsListening(false);
      setSilenceCountdownMs(0);
      voiceEngine.stopAndDiscardSession();
    }

    setIsProcessing(true);
    setVoiceState('UNDERSTANDING');
    setErrorMessage(null);
    setLastExecutedQuery('Voice command...');

    try {
      const res = await executeAudioCommand(audioBlob, mimeType, 'VOICE');
      setLatestResponse(res);
      setInterimTranscript('');
      setFinalTranscript('');
      if (res.intent) {
        setInputText(res.intent);
        setLastExecutedQuery(res.intent);
      } else if (res.message) {
        setLastExecutedQuery(res.message);
      }
    } catch (err: any) {
      const faultMsg = err?.message || 'Failed to process voice command. Please try again.';
      setErrorMessage(faultMsg);
      voiceEngine.speak(faultMsg, true);
    } finally {
      setIsProcessing(false);
      activeTurnReqIdRef.current = null;
      setVoiceState('IDLE');
    }
  };

  const handleExecuteSearch = async (queryToRun?: string, source: 'TEXT' | 'VOICE' = 'TEXT', requestId?: string) => {
    const query = (queryToRun !== undefined ? queryToRun : inputText).trim();
    if (!query || isProcessing) return;
    if (requestId && activeTurnReqIdRef.current === requestId) return; // Prevent duplicate execution
    if (requestId) activeTurnReqIdRef.current = requestId;

    triggerHaptic('tap');
    
    // If currently listening, stop first
    if (isListening) {
      setIsListening(false);
      setSilenceCountdownMs(0);
      voiceEngine.stopAndDiscardSession();
    }

    setIsProcessing(true);
    setVoiceState('UNDERSTANDING');
    setErrorMessage(null);
    setLastExecutedQuery(query);

    try {
      const res = await executeCommand(query, source);
      setLatestResponse(res);
      setInterimTranscript('');
      setFinalTranscript('');
      
    } catch (err: any) {
      const faultMsg = err?.message || 'Failed to process command. Please try again.';
      setErrorMessage(faultMsg);
      voiceEngine.speak(faultMsg, true);
    } finally {
      setIsProcessing(false);
      activeTurnReqIdRef.current = null;
      setVoiceState('IDLE');
    }
  };

  const handleClear = () => {
    triggerHaptic('tap');
    setInputText('');
    setInterimTranscript('');
    setFinalTranscript('');
    setErrorMessage(null);
    if (isListening) {
      voiceEngine.stopListening();
      setIsListening(false);
    }
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  const handleReplayVoice = () => {
    const textToSpeak = latestResponse?.spokenText || latestResponse?.message;
    if (textToSpeak) {
      triggerHaptic('tap');
      voiceEngine.speak(textToSpeak, true);
    }
  };

  const samplePrompts = language === 'hi' ? [
    { label: 'स्क्रूड्राइवर कहाँ है?', text: 'स्क्रूड्राइवर कहाँ है?' },
    { label: 'किचन में क्या क्या है?', text: 'किचन में क्या क्या है?' },
    { label: 'चाबी बेडरूम में रख दो', text: 'चाबी बेडरूम में टेबल ड्रावर में रख दो' },
    { label: 'घर का सारांश', text: 'घर का सारांश और कुल सामान' }
  ] : language === 'hinglish' ? [
    { label: 'Screwdriver kidhar hai?', text: 'Screwdriver kidhar hai?' },
    { label: 'Kitchen me kya kya hai?', text: 'Kitchen me kya kya hai?' },
    { label: 'Keys bedroom me add karo', text: 'Keys bedroom table drawer me add karo' },
    { label: 'Home Summary', text: 'Home summary overview' }
  ] : [
    { label: 'Where is Screwdriver?', text: 'Where is screwdriver?' },
    { label: 'Add Keys to Bedroom', text: 'Add keys in bedroom table drawer' },
    { label: 'Kitchen Inventory', text: 'What is in the kitchen?' },
    { label: 'Home Summary', text: 'Home summary overview' }
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Primary Voice & Search Console Box */}
      <div className="bg-white dark:bg-[#1B1E24] rounded-3xl border border-[#E8E6DF] dark:border-[#2D3544] p-6 sm:p-8 shadow-sm transition-all">
        
        {/* Top Control Bar: Language Switcher, Audio Feedback Toggle & Status */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-100 dark:border-[#2D3544]">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs font-bold uppercase tracking-wider text-[#737168] dark:text-[#A0A7B5]">
              {isListening ? 'Microphone Active' : isProcessing ? 'Processing AI' : 'Voice Assistant Ready'}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Segmented Language Selector (Hindi-In Default | English) */}
            <div className="flex items-center bg-stone-100 dark:bg-[#252A34] p-0.5 rounded-full border border-stone-200 dark:border-[#353D4E]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setLanguage('hi');
                }}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  language === 'hi'
                    ? 'bg-[#2D5A43] text-white shadow-xs'
                    : 'text-[#737168] dark:text-[#8E96A4] hover:text-[#22211E] dark:hover:text-white'
                }`}
                title="Voice and answers in Hindi-In (Default)"
              >
                Hindi-In
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setLanguage('en');
                }}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  language === 'en'
                    ? 'bg-[#2D5A43] text-white shadow-xs'
                    : 'text-[#737168] dark:text-[#8E96A4] hover:text-[#22211E] dark:hover:text-white'
                }`}
                title="Voice and answers in English"
              >
                English
              </button>
            </div>

            {/* Commands Guide Modal Trigger Button */}
            <button
              id="hero-open-commands-guide-btn"
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                openVoiceHelp();
              }}
              className="px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border bg-stone-100 hover:bg-emerald-50 dark:bg-[#252A34] dark:hover:bg-emerald-950/40 text-stone-700 hover:text-[#2D5A43] dark:text-stone-300 dark:hover:text-emerald-300 border-stone-200 dark:border-[#353D4E] hover:border-emerald-300 shadow-2xs"
              title="View Voice Commands Guide"
            >
              <HelpCircle className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>Commands Guide</span>
            </button>

            {/* Voice Audio Reply Toggle & Mute */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                toggleSpeechMute();
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border ${
                !isSpeechMuted && voiceResponsesEnabled 
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800' 
                  : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
              }`}
              title={!isSpeechMuted && voiceResponsesEnabled ? `Voice Audio: ON (${Math.round(speechVolume * 100)}%) - Click to Mute` : 'Voice Audio: MUTED - Click to Unmute'}
            >
              {!isSpeechMuted && voiceResponsesEnabled ? (
                speechVolume > 0.5 ? <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Volume1 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-red-500" />
              )}
              <span>Voice: {!isSpeechMuted && voiceResponsesEnabled ? `${Math.round(speechVolume * 100)}%` : 'MUTED'}</span>
            </button>
          </div>
        </div>

        {/* =========================================================================
            CENTER: RECORD / MIC BUTTON
            ========================================================================= */}
        <div className="flex flex-col items-center justify-center py-6 sm:py-8 space-y-3">
          <div className="relative flex items-center justify-center">
            
            {/* Animated Volume / Listening Ripples */}
            {isListening && (
              <>
                <div 
                  className="absolute rounded-full bg-red-500/20 dark:bg-red-500/30 animate-ping"
                  style={{ 
                    width: `${Math.max(90, 80 + volume * 1.2)}px`, 
                    height: `${Math.max(90, 80 + volume * 1.2)}px` 
                  }} 
                />
                <div 
                  className="absolute rounded-full border-2 border-red-500/40 dark:border-red-400/50 transition-all duration-75"
                  style={{ 
                    width: `${Math.max(100, 90 + volume * 1.5)}px`, 
                    height: `${Math.max(100, 90 + volume * 1.5)}px` 
                  }} 
                />
              </>
            )}

            {/* Main Record / Mic Button */}
            <button
              id="main-record-mic-btn"
              type="button"
              onClick={handleToggleListening}
              disabled={isProcessing}
              className={`relative z-10 w-24 h-24 sm:w-28 sm:h-28 rounded-full flex flex-col items-center justify-center shadow-lg transition-all duration-200 cursor-pointer select-none active:scale-95 ${
                isListening 
                  ? 'bg-red-600 hover:bg-red-700 text-white ring-4 ring-red-400/40 shadow-red-500/30 animate-pulse' 
                  : isProcessing
                  ? 'bg-amber-600 text-white cursor-wait'
                  : 'bg-gradient-to-tr from-[#2D5A43] to-[#3B7557] hover:from-[#244A37] hover:to-[#2D5A43] text-white ring-4 ring-emerald-500/20 shadow-emerald-900/20 hover:shadow-xl hover:scale-105'
              }`}
              title={isListening ? 'Click to Stop and Process' : 'Click to Speak'}
            >
              {isProcessing ? (
                <Loader2 className="w-10 h-10 animate-spin text-white" />
              ) : isListening ? (
                <MicOff className="w-10 h-10 text-white animate-bounce" />
              ) : (
                <Mic className="w-10 h-10 text-white" />
              )}
            </button>
          </div>

          {/* Dynamic Status Text */}
          <div className="text-center space-y-1">
            <p className="text-sm sm:text-base font-bold text-[#22211E] dark:text-[#F7F8F9]">
              {isListening 
                ? (silenceCountdownMs > 0 && inputText.trim() 
                    ? `⚡ Responding in ${(silenceCountdownMs / 1000).toFixed(1)}s... (or tap to send now)` 
                    : '🔴 Recording... (Speak naturally now)') 
                : isProcessing 
                ? '🧠 Interpreting & Reasoning...' 
                : 'Tap the Mic to Speak'}
            </p>
            <p className="text-xs text-[#737168] dark:text-[#A0A7B5]">
              {isListening 
                ? 'Speaks in English, Hindi, or Hinglish. Automatically responds when you finish talking.'
                : 'Supports voice queries like "Where is screwdriver?", "Kitchen me kya kya hai?", or "Keys add karo"'}
            </p>
          </div>
        </div>

        {/* =========================================================================
            LIVE TEXT TRANSCRIPT & INTERPRETER BOX
            ========================================================================= */}
        <div className="space-y-3">
          <div className="relative flex items-center">
            <input
              ref={inputRef}
              id="voice-live-text-input"
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleExecuteSearch();
                }
              }}
              placeholder={isListening ? 'Listening live to your voice...' : 'Speak with mic or type your command here...'}
              className={`w-full py-4 pl-4 pr-12 rounded-2xl border-2 text-sm sm:text-base font-semibold transition-all focus:outline-hidden text-black ${
                isListening
                  ? 'bg-red-50/80 border-red-400 text-black placeholder-red-500 ring-2 ring-red-400/20'
                  : 'bg-white border-stone-300 text-black placeholder-stone-400 focus:border-[#2D5A43] focus:bg-white'
              }`}
            />

            {/* Clear Button */}
            {inputText && (
              <button
                type="button"
                onClick={handleClear}
                className="absolute right-3.5 p-1.5 rounded-full text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700 transition-colors cursor-pointer"
                title="Clear text"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Live Auto-Responding Progress or Live Hearing Indicator */}
          {isListening && (
            <div className="flex items-center justify-between px-2 text-xs font-medium">
              {interimTranscript ? (
                <div className="flex items-center gap-2 text-red-700 dark:text-red-300 animate-pulse">
                  <Radio className="w-3.5 h-3.5 shrink-0" />
                  <span>Hearing: <em>"{interimTranscript}"</em></span>
                </div>
              ) : (
                <span className="text-stone-500 dark:text-stone-400">Listening for your command...</span>
              )}

              {silenceCountdownMs > 0 && inputText.trim() && (
                <span className="text-emerald-700 dark:text-emerald-300 font-bold bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 rounded-md">
                  Auto-answering in {(silenceCountdownMs / 1000).toFixed(1)}s
                </span>
              )}
            </div>
          )}

          {/* =========================================================================
              BELOW: SEARCH / QUERY SUBMIT BUTTON
              ========================================================================= */}
          <button
            id="voice-search-execute-btn"
            type="button"
            onClick={() => handleExecuteSearch()}
            disabled={isProcessing || !inputText.trim()}
            className={`w-full py-4 px-6 rounded-2xl font-extrabold text-sm sm:text-base flex items-center justify-center gap-2.5 transition-all shadow-md active:scale-98 cursor-pointer ${
              !inputText.trim() || isProcessing
                ? 'bg-stone-200 dark:bg-[#272E3B] text-stone-400 dark:text-[#5E687A] cursor-not-allowed shadow-none'
                : 'bg-[#2D5A43] hover:bg-[#234835] dark:bg-[#388E5E] dark:hover:bg-[#2F7950] text-white hover:shadow-lg ring-2 ring-emerald-500/30'
            }`}
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Processing AI Query...</span>
              </>
            ) : (
              <>
                <Search className="w-5 h-5" />
                <span>Query here</span>
                <ArrowRight className="w-4 h-4 ml-1" />
              </>
            )}
          </button>
        </div>

        {/* Quick Sample Query Pills */}
        {!inputText && !isListening && (
          <div className="pt-4 mt-4 border-t border-stone-100 dark:border-[#2D3544] flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-[#737168] dark:text-[#8E96A4] uppercase tracking-wider">Try quick query:</span>
            {samplePrompts.map((p, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setInputText(p.text);
                  handleExecuteSearch(p.text, 'TEXT');
                }}
                className="text-xs px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-[#252A34] hover:bg-stone-200 dark:hover:bg-[#2F3644] text-[#55524A] dark:text-[#D1D5DB] font-medium transition-colors cursor-pointer border border-stone-200/60 dark:border-[#353D4E]"
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        {/* Error Notification */}
        {errorMessage && (
          <div className="mt-4 p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 flex items-center justify-between text-xs text-red-800 dark:text-red-300">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
              <span>{errorMessage}</span>
            </div>
            <button
              onClick={() => setErrorMessage(null)}
              className="p-1 text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

      </div>

      {/* Real-time Voice Process Lifecycle Pipeline (Listening -> Interpreting -> Processing -> Result) */}
      {commandProcess && (
        <div className="w-full">
          <VoiceProcessPipeline 
            processState={commandProcess}
            currentSpeechTranscript={finalTranscript || interimTranscript || inputText}
            isListening={isListening}
            onConfirmPending={confirmPendingAction}
            onCancelPending={cancelPendingAction}
            onRetry={handleToggleListening}
          />
        </div>
      )}

      {/* =========================================================================
          LIVE GENERATED RESULT CARD
          ========================================================================= */}
      {latestResponse && (
        <div className={`bg-white dark:bg-[#1B1E24] rounded-3xl border-2 p-6 shadow-md animate-in fade-in slide-in-from-top-2 duration-300 space-y-4 ${
          latestResponse.success === false
            ? 'border-amber-500/40 dark:border-amber-500/50'
            : 'border-emerald-500/30 dark:border-emerald-500/40'
        }`}>
          
          <div className="flex items-center justify-between border-b border-stone-100 dark:border-[#2D3544] pb-3">
            <div className="flex items-center gap-2.5">
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                latestResponse.success === false
                  ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                  : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
              }`}>
                {latestResponse.success === false ? (
                  <AlertCircle className="w-4 h-4" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
              </div>
              <div>
                <span className={`text-xs font-extrabold uppercase tracking-wider ${
                  latestResponse.success === false
                    ? 'text-amber-800 dark:text-amber-400'
                    : 'text-emerald-800 dark:text-emerald-400'
                }`}>
                  {latestResponse.success === false ? 'Action / Search Fault' : 'AI Action Completed'}
                </span>
                {lastExecutedQuery && (
                  <p className="text-xs text-[#737168] dark:text-[#A0A7B5] italic">
                    Query: "{cleanDisplayQuery(lastExecutedQuery)}"
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {(latestResponse.spokenText || latestResponse.message) && (
                <button
                  type="button"
                  onClick={handleReplayVoice}
                  className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 transition-colors flex items-center gap-1.5 text-xs font-bold cursor-pointer border border-emerald-200 dark:border-emerald-800"
                  title="Listen again"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Listen Again</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setLatestResponse(null)}
                className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                title="Dismiss result"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* AI Result Message Body */}
          <div className="text-sm sm:text-base text-[#22211E] dark:text-[#F7F8F9] leading-relaxed font-medium">
            {cleanDisplayMessage(latestResponse.message)}
          </div>

          {/* If protected item requires PIN */}
          {latestResponse.requiresSecurityUnlock && (
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-center justify-between text-xs text-amber-900 dark:text-amber-200">
              <span>This area or item is protected by your master PIN.</span>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setActiveTab('secure');
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-600 text-white font-bold text-xs hover:bg-amber-700 transition-colors"
              >
                Unlock Vault
              </button>
            </div>
          )}

          {/* Duplicate Item Disambiguation & Quick Rename Suggestions */}
          {latestResponse.executedTools?.some(t => t.name === 'search_and_find_item' && t.result?.hasMultipleSameName && t.result?.renameSuggestions?.length > 0) && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 space-y-2.5">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <span className="text-xs font-black text-amber-950 dark:text-amber-200 uppercase tracking-wider">
                  {language === 'hi' || language === 'hinglish' ? 'नाम बदलने के त्वरित सुझाव (Quick Rename):' : 'Suggested Name Updates:'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {latestResponse.executedTools
                  .find(t => t.name === 'search_and_find_item')
                  ?.result?.renameSuggestions?.map((sug: any, idx: number) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap');
                        const cmd = language === 'hi' || language === 'hinglish'
                          ? `${sug.room} वाली ${sug.currentName} का नाम ${sug.suggestedName} कर do`
                          : `Rename ${sug.room} ${sug.currentName} to ${sug.suggestedName}`;
                        handleExecuteSearch(cmd, 'TEXT');
                      }}
                      className="flex items-center justify-between p-3 bg-white dark:bg-[#252A34] hover:bg-amber-100/60 dark:hover:bg-amber-900/30 border border-amber-300/80 dark:border-amber-700/80 rounded-xl transition-all text-left cursor-pointer shadow-2xs group"
                    >
                      <div className="min-w-0 pr-2">
                        <span className="text-xs font-black text-stone-900 dark:text-white block truncate group-hover:text-amber-950 dark:group-hover:text-amber-200">
                          Rename in {sug.room} → "{sug.suggestedName}"
                        </span>
                        <span className="text-[11px] text-stone-600 dark:text-stone-400 truncate block mt-0.5">
                          Location: {sug.location}
                        </span>
                      </div>
                      <ArrowRight className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 group-hover:translate-x-1 transition-transform" />
                    </button>
                  ))}
              </div>
            </div>
          )}

          {/* Actions & Shortcut Badges */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            {latestResponse.executedTools?.map((tool, idx) => {
              if (tool.name === 'add_locations_and_items' && tool.args?.roomName) {
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      setActiveTab('rooms');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 text-xs font-bold flex items-center gap-1.5 hover:bg-emerald-100 transition-all cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    <span>View in {tool.args.roomName}</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                );
              }
              if (tool.name === 'search_and_find_item') {
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      setActiveTab('search');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 border border-blue-200 dark:border-blue-800 text-xs font-bold flex items-center gap-1.5 hover:bg-blue-100 transition-all cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                    <span>Open in Search View</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                );
              }
              return null;
            })}
          </div>

        </div>
      )}

    </div>
  );
};
