/**
 * Smart Home Memory - Persistent 'Command Log' Overlay
 * Displays the last 3 user voice commands and the AI's interpreted response text
 * to confirm successful processing in real time across the entire application.
 */

import React, { useState } from 'react';
import { 
  Mic, 
  Sparkles, 
  CheckCircle2, 
  AlertCircle, 
  RotateCcw, 
  ChevronDown, 
  ChevronUp, 
  X, 
  Trash2, 
  Clock, 
  ShieldAlert, 
  Volume2, 
  MessageSquareQuote,
  Layers,
  ArrowRight
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { voiceEngine } from '../services/voice';

export const CommandLogOverlay: React.FC = () => {
  const { 
    recentCommandLogs, 
    isCommandLogVisible, 
    setIsCommandLogVisible, 
    clearCommandLogs,
    setIsVoiceModalOpen,
    executeCommand
  } = useHome();

  const [isMinimized, setIsMinimized] = useState(false);

  // If user explicitly closed the overlay, show a small floating activator pill
  if (!isCommandLogVisible) {
    return (
      <aside 
        aria-label="Command Log Trigger" 
        className="fixed bottom-4 right-4 z-40"
      >
        <button
          id="show-command-log-btn"
          onClick={() => setIsCommandLogVisible(true)}
          className="flex items-center gap-2 px-3.5 py-2 bg-stone-900/90 hover:bg-stone-900 text-white rounded-full text-xs font-semibold shadow-lg backdrop-blur-md border border-stone-700/60 hover:scale-105 active:scale-95 transition-all cursor-pointer"
          title="Show Live Voice Command Log"
        >
          <Mic className="w-3.5 h-3.5 text-emerald-400" />
          <span>Voice Log ({recentCommandLogs.length > 3 ? 3 : recentCommandLogs.length})</span>
        </button>
      </aside>
    );
  }

  // Get the last 3 voice commands (or recent commands)
  const displayLogs = recentCommandLogs.slice(0, 3);

  return (
    <aside 
      aria-label="Voice Command Log Overlay" 
      className="fixed bottom-4 right-4 z-40 w-full max-w-sm sm:max-w-md pointer-events-auto transition-all animate-in fade-in slide-in-from-bottom-4 duration-200"
    >
      <div className="bg-white/95 backdrop-blur-md rounded-2xl border border-[#E8E6DF] shadow-2xl overflow-hidden flex flex-col">
        
        {/* Header Bar */}
        <div className="px-4 py-3 bg-[#FAF9F5] border-b border-[#E8E6DF] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-[#2D5A43] text-white flex items-center justify-center shadow-2xs">
              <Mic className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-xs text-[#22211E] tracking-tight">Voice Command Log</span>
                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800">
                  Last 3
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {/* Quick Voice Launch */}
            <button
              id="cmd-log-launch-mic-btn"
              onClick={() => setIsVoiceModalOpen(true)}
              className="p-1.5 text-stone-600 hover:text-stone-900 hover:bg-stone-200/60 rounded-lg transition-colors cursor-pointer"
              title="Speak a new voice command"
            >
              <Mic className="w-3.5 h-3.5 text-[#2D5A43]" />
            </button>

            {/* Minimize / Expand Toggle */}
            <button
              id="cmd-log-minimize-btn"
              onClick={() => setIsMinimized(!isMinimized)}
              className="p-1.5 text-stone-500 hover:text-stone-800 hover:bg-stone-200/60 rounded-lg transition-colors cursor-pointer"
              title={isMinimized ? 'Expand Log' : 'Minimize Log'}
            >
              {isMinimized ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {/* Close / Hide Button */}
            <button
              id="cmd-log-close-btn"
              onClick={() => setIsCommandLogVisible(false)}
              className="p-1.5 text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 rounded-lg transition-colors cursor-pointer"
              title="Hide overlay"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Minimized View Header Pill */}
        {isMinimized ? (
          <div 
            onClick={() => setIsMinimized(false)}
            className="p-3 bg-white hover:bg-stone-50 transition-colors cursor-pointer flex items-center justify-between text-xs"
          >
            <div className="flex items-center gap-2 truncate pr-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <span className="font-semibold text-stone-700 truncate">
                {displayLogs[0] ? `"${displayLogs[0].query}"` : 'No recent voice commands'}
              </span>
            </div>
            <span className="text-[11px] font-bold text-[#2D5A43] shrink-0">
              Expand ({displayLogs.length})
            </span>
          </div>
        ) : (
          /* Expanded Body: Last 3 Voice Commands + Interpreted Responses */
          <div className="p-3.5 space-y-3 max-h-96 overflow-y-auto divide-y divide-stone-100">
            {displayLogs.length === 0 ? (
              <div className="text-center py-6 px-4 space-y-2">
                <p className="text-xs text-stone-500 font-medium">No voice commands recorded yet.</p>
                <button
                  onClick={() => setIsVoiceModalOpen(true)}
                  className="px-3.5 py-1.5 bg-[#2D5A43] hover:bg-[#234634] text-white rounded-lg text-xs font-bold transition-all shadow-2xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Try Voice Assistant</span>
                </button>
              </div>
            ) : (
              displayLogs.map((log, index) => {
                const isSuccess = log.response.success;
                const isSensitiveUnlock = log.response.requiresSecurityUnlock;

                return (
                  <div key={log.id} className={index > 0 ? 'pt-3 space-y-2' : 'space-y-2'}>
                    
                    {/* User Command Row */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-1.5 flex-1 min-w-0">
                        <MessageSquareQuote className="w-3.5 h-3.5 text-[#2D5A43] shrink-0 mt-0.5" />
                        <p className="text-xs font-bold text-[#22211E] leading-snug break-words">
                          "{log.query}"
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[10px] text-stone-400 flex items-center gap-0.5">
                          <Clock className="w-3 h-3" />
                          <span>{log.timestamp}</span>
                        </span>
                      </div>
                    </div>

                    {/* AI's Interpreted Response Box */}
                    <div className={`p-2.5 rounded-xl border text-xs space-y-1.5 ${
                      isSensitiveUnlock
                        ? 'bg-amber-50/80 border-amber-200 text-amber-900'
                        : isSuccess
                        ? 'bg-stone-50/80 border-stone-200/80 text-stone-800'
                        : 'bg-red-50/80 border-red-200 text-red-900'
                    }`}>
                      
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <Sparkles className="w-3 h-3 text-[#2D5A43]" />
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#2D5A43]">
                            AI Interpretation
                          </span>
                        </div>

                        {/* Confirmation Badge */}
                        <div className="flex items-center gap-1">
                          {isSensitiveUnlock ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-amber-200/70 text-amber-900 text-[10px] font-bold">
                              <ShieldAlert className="w-3 h-3" />
                              <span>Vault Locked</span>
                            </span>
                          ) : isSuccess ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Processed</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-red-100 text-red-800 text-[10px] font-bold">
                              <AlertCircle className="w-3 h-3 text-red-600" />
                              <span>Failed</span>
                            </span>
                          )}

                          {/* Spoken Voice replay button */}
                          {log.response.spokenText && (
                            <button
                              onClick={() => voiceEngine.speak(log.response.spokenText!)}
                              className="p-1 hover:bg-black/5 rounded text-stone-600 hover:text-stone-900 transition-colors"
                              title="Replay spoken answer"
                            >
                              <Volume2 className="w-3 h-3 text-[#2D5A43]" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Interpreted Message Text */}
                      <p className="text-xs font-medium text-[#22211E] leading-relaxed pl-1 border-l-2 border-[#2D5A43]/50">
                        {log.response.message}
                      </p>

                      {/* Tools & Actions Executed */}
                      {log.response.executedTools && log.response.executedTools.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {log.response.executedTools.map((tool, tIdx) => (
                            <span 
                              key={tIdx} 
                              className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-emerald-100/70 text-emerald-900 border border-emerald-200"
                            >
                              ✓ {tool.name.replace(/_/g, ' ')}
                            </span>
                          ))}
                        </div>
                      )}

                    </div>

                  </div>
                );
              })
            )}

            {/* Footer Clear / Quick Action */}
            {displayLogs.length > 0 && (
              <div className="pt-2 flex items-center justify-between text-[11px] text-stone-500">
                <button
                  onClick={clearCommandLogs}
                  className="text-stone-400 hover:text-red-600 transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear Log</span>
                </button>

                <button
                  onClick={() => setIsVoiceModalOpen(true)}
                  className="text-[#2D5A43] hover:underline font-bold flex items-center gap-1 cursor-pointer"
                >
                  <span>Speak Next Command</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}

          </div>
        )}

      </div>
    </aside>
  );
};
